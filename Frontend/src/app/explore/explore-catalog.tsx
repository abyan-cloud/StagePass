"use client";

import { useEffect, useMemo, useState } from "react";
import { EventCard } from "@/components/event-card";
import { DateRangePicker, FilterSelect, type FilterOption } from "@/components/filter-controls";
import { Icon } from "@/components/icon";
import { SiteNavigation } from "@/components/site-navigation";
import { ApiError, getEvents, type ApiEvent } from "@/lib/api";
import { events as localEvents, formatRupiah, getBundledEvents } from "@/lib/events";
import type { Concert } from "@/types/events";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./page.module.css";

const baseCategories = ["Semua", "Konser", "Festival", "Jazz", "Indie / Folk"];
const sortFilterOptions: FilterOption[] = [
  { value: "date", label: "Tanggal terdekat" },
  { value: "price-asc", label: "Harga terendah" },
  { value: "price-desc", label: "Harga tertinggi" },
  { value: "title", label: "Nama acara" },
];
const sortOptions = sortFilterOptions.map((option) => option.value);
const availabilityOptions = ["Semua status", "Tersedia", "Habis"];

type CatalogConcert = Concert & { slug: string; startsAt: number; availableTickets: number | null };

function localEvent(slug: string) {
  return localEvents.find((event) => event.slug === slug);
}

function eventDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function toConcert(event: ApiEvent, includeLocalDetails: boolean): CatalogConcert {
  const local = localEvent(event.slug);
  const availableTickets = event.available_tickets == null
    ? null
    : Number(event.available_tickets);
  const startingPrice = event.starting_price === null || event.starting_price === undefined
    ? null
    : Number(event.starting_price);

  return {
    slug: event.slug,
    title: event.title,
    date: eventDate(event.starts_at),
    venue: event.venue,
    city: event.city,
    artists: includeLocalDetails ? local?.artists ?? "Informasi penampil menyusul" : "Informasi penampil menyusul",
    startingPrice,
    category: event.category,
    label: event.starting_price == null
      ? "Info tiket menyusul"
      : availableTickets === null
        ? "Ketersediaan cek API"
        : availableTickets > 0 ? "Tiket tersedia" : "Tiket habis",
    artwork: local?.artwork ?? "sunset",
    startsAt: new Date(event.starts_at).getTime(),
    availableTickets,
  };
}

function textForSearch(event: ApiEvent, includeLocalDetails: boolean) {
  const artists = includeLocalDetails ? localEvent(event.slug)?.artists ?? "" : "";
  return `${event.title} ${event.description} ${event.category} ${event.venue} ${event.city} ${artists}`.toLocaleLowerCase("id-ID");
}

function monthDates(month: string) {
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return { start: "", end: "" };
  }
  const [year, monthNumber] = month.split("-").map(Number);
  const finalDay = new Date(year, monthNumber, 0).getDate();
  return { start: `${month}-01`, end: `${month}-${String(finalDay).padStart(2, "0")}` };
}

export function ExploreCatalog({
  initialQuery,
  initialCity,
  initialCategory,
  initialMonth,
  initialStartDate,
  initialEndDate,
  initialMinimumPrice,
  initialMaximumPrice,
  initialAvailability,
  initialSort,
}: {
  initialQuery: string;
  initialCity: string;
  initialCategory: string;
  initialMonth: string;
  initialStartDate: string;
  initialEndDate: string;
  initialMinimumPrice: string;
  initialMaximumPrice: string;
  initialAvailability: string;
  initialSort: string;
}) {
  const router = useRouter();
  const initialDates = monthDates(initialMonth);
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory || "Semua");
  const [city, setCity] = useState(initialCity || "Semua kota");
  const [startDate, setStartDate] = useState(initialStartDate || initialDates.start);
  const [endDate, setEndDate] = useState(initialEndDate || initialDates.end);
  const [minimumPrice, setMinimumPrice] = useState(initialMinimumPrice);
  const [maximumPrice, setMaximumPrice] = useState(initialMaximumPrice);
  const [availability, setAvailability] = useState(
    availabilityOptions.includes(initialAvailability) ? initialAvailability : "Semua status",
  );
  const [sort, setSort] = useState(sortOptions.includes(initialSort) ? initialSort : "date");
  const [events, setEvents] = useState<ApiEvent[]>([]);
  const [searchResultsState, setSearchResultsState] = useState<{
    query: string;
    events: ApiEvent[];
  } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [retryAttempt, setRetryAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getEvents({ limit: 100 })
      .then(({ events: currentEvents }) => {
        if (active) {
          setEvents(currentEvents);
          setState("ready");
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          const status = caught instanceof ApiError ? ` (HTTP ${caught.status})` : "";
          const localEvents = getBundledEvents().filter(
            (event) => new Date(event.ends_at).getTime() >= Date.now(),
          );
          setEvents(localEvents);
          setError(
            `Katalog API${status} belum tersedia. Data lokal ditampilkan sementara; status tiket dan pemesanan memerlukan API aktif.`,
          );
          setState("error");
        }
      });

    return () => {
      active = false;
    };
  }, [retryAttempt]);

  useEffect(() => {
    const search = query.trim();
    if (state !== "ready" || search.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setSearching(true);
      setSearchError("");
      try {
        const { events: matchingEvents } = await getEvents(
          { search, limit: 100 },
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setSearchResultsState({ query: search, events: matchingEvents });
        }
      } catch {
        if (!controller.signal.aborted) {
          setSearchError("Pencarian API gagal; hasil yang telah dimuat tetap dapat difilter.");
          setSearchResultsState({
            query: search,
            events: events.filter((event) =>
              textForSearch(event, false).includes(search.toLocaleLowerCase("id-ID")),
            ),
          });
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 280);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [events, query, state]);

  const searchResults = searchResultsState?.query === query.trim()
    ? searchResultsState.events
    : null;
  const isSearching = searching &&
    query.trim().length >= 2 &&
    searchResultsState?.query !== query.trim();
  const categories = useMemo(() => {
    const eventCategories = [...new Set(events.map((event) => event.category))]
      .filter((eventCategory) =>
        !baseCategories.includes(eventCategory) &&
        !eventCategory.toLocaleLowerCase("id-ID").includes("festival"),
      )
      .sort((left, right) => left.localeCompare(right, "id-ID"));
    return [...baseCategories, ...eventCategories];
  }, [events]);
  const cities = [...new Set(events.map((event) => event.city))].sort();
  const cityOptions: FilterOption[] = [
    { value: "Semua kota", label: "Semua kota" },
    ...cities.map((cityOption) => ({ value: cityOption, label: cityOption })),
  ];
  const availabilityFilterOptions = availabilityOptions.map((option) => ({
    value: option,
    label: option,
  }));
  const activeCategory = categories.includes(category) ? category : "Semua";

  const visibleEvents = useMemo(() => {
    const search = query.trim().toLocaleLowerCase("id-ID");
    let source = events;
    if (search) {
      if (searchResults !== null) {
        const bySlug = new Map<string, ApiEvent>();
        for (const event of searchResults) {
          bySlug.set(event.slug, event);
        }
        if (state === "error") {
          for (const event of events) {
            if (localEvent(event.slug)?.artists.toLocaleLowerCase("id-ID").includes(search)) {
              bySlug.set(event.slug, event);
            }
          }
        }
        source = [...bySlug.values()];
      }
      source = source.filter((event) => textForSearch(event, state === "error").includes(search));
    }

    const filtered = source.map((event) => toConcert(event, state === "error")).filter((event) => {
      const normalizedCategory = event.category.toLocaleLowerCase("id-ID");
      const eventKind = state === "error" ? localEvent(event.slug)?.kind : undefined;
      const matchesCategory =
        activeCategory === "Semua" ||
        (activeCategory === "Konser" && (eventKind ? eventKind === "Konser" : !normalizedCategory.includes("festival"))) ||
        (activeCategory === "Festival" && (eventKind === "Festival" || normalizedCategory.includes("festival"))) ||
        normalizedCategory.includes(activeCategory.toLocaleLowerCase("id-ID"));
      const matchesCity = city === "Semua kota" || event.city === city;
      const start = startDate ? new Date(`${startDate}T00:00:00`).getTime() : Number.NEGATIVE_INFINITY;
      const end = endDate ? new Date(`${endDate}T23:59:59`).getTime() : Number.POSITIVE_INFINITY;
      const matchesDate = event.startsAt >= start && event.startsAt <= end;
      const matchesMinimum = minimumPrice === "" || (event.startingPrice !== null && event.startingPrice >= Number(minimumPrice));
      const matchesMaximum = maximumPrice === "" || (event.startingPrice !== null && event.startingPrice <= Number(maximumPrice));
      const matchesAvailability =
        availability === "Semua status" ||
        (availability === "Tersedia" && event.startingPrice !== null && event.availableTickets !== null && event.availableTickets > 0) ||
        (availability === "Habis" && event.startingPrice !== null && event.availableTickets !== null && event.availableTickets === 0);
      return matchesCategory && matchesCity && matchesDate && matchesMinimum && matchesMaximum && matchesAvailability;
    });

    return filtered.sort((left, right) => {
      if (sort === "price-asc") return (left.startingPrice ?? Number.MAX_SAFE_INTEGER) - (right.startingPrice ?? Number.MAX_SAFE_INTEGER);
      if (sort === "price-desc") return (right.startingPrice ?? 0) - (left.startingPrice ?? 0);
      if (sort === "title") return left.title.localeCompare(right.title, "id-ID");
      return left.startsAt - right.startsAt;
    });
  }, [activeCategory, availability, city, endDate, events, maximumPrice, minimumPrice, query, searchResults, sort, startDate, state]);

  const featuredEvent = visibleEvents[0] ?? null;

  return (
    <>
      <SiteNavigation section="explore" />
      <main className={styles.main}>
        <div className={styles.breadcrumbs}>
          <Link href="/">Beranda</Link>
          <span>/</span>
          <span aria-current="page">Jelajahi konser</span>
        </div>

        <section aria-labelledby="explore-title" className={styles.intro}>
          <div className={styles.introCopy}>
            <p className={styles.eyebrow}><span /> KALENDER PERTUNJUKAN</p>
            <h1 id="explore-title">Panggung berikutnya <em>menantimu.</em></h1>
            <p>
              Jelajahi konser dan festival. Harga, lokasi, dan ketersediaan tiket
              mengikuti informasi yang tercatat pada setiap acara.
            </p>
          </div>
          <div aria-live="polite" className={styles.introNote}>
            <span><Icon name="calendar" /></span>
            <p>
              <strong>
                {state === "loading" ? "Memuat katalog" :
                  state === "error" ? "Katalog tidak tersedia" : `${events.length} acara`}
              </strong>
              {state === "ready" ? `di ${cities.length} kota` :
                state === "loading" ? "Mengambil jadwal acara." : "Menampilkan salinan lokal sementara."}
            </p>
          </div>
        </section>

        <form
          action="/explore"
          aria-label="Cari dan filter acara"
          className={styles.filters}
          method="get"
          onSubmit={(event) => {
            event.preventDefault();
            const params = new URLSearchParams();
            if (query.trim()) params.set("q", query.trim());
            if (city !== "Semua kota") params.set("city", city);
            if (activeCategory !== "Semua") params.set("category", activeCategory);
            if (startDate) params.set("from", startDate);
            if (endDate) params.set("to", endDate);
            if (minimumPrice) params.set("minPrice", minimumPrice);
            if (maximumPrice) params.set("maxPrice", maximumPrice);
            if (availability !== "Semua status") params.set("status", availability);
            if (sort !== "date") params.set("sort", sort);
            router.push(`/explore?${params.toString()}`);
          }}
        >
          <div className={styles.searchBox}>
            <Icon name="search" />
            <input
              aria-label="Cari acara, artis, atau venue"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari musisi, konser, atau festival..."
              type="search"
              value={query}
            />
            {query && (
              <button
                aria-label="Hapus kata kunci"
                className={styles.searchClear}
                onClick={() => setQuery("")}
                type="button"
              >
                ×
              </button>
            )}
          </div>
          <FilterSelect
            align="start"
            icon="pin"
            label="Lokasi arena"
            onChange={setCity}
            options={cityOptions}
            value={city}
          />
          <DateRangePicker
            endDate={endDate}
            onEndDateChange={setEndDate}
            onStartDateChange={setStartDate}
            startDate={startDate}
          />
          <button className={styles.searchSubmit} type="submit">
            Jelajahi <Icon name="arrow-right" />
          </button>
          <div className={styles.advancedFilters}>
            <label>Harga minimum<input aria-label="Harga minimum" min="0" onChange={(event) => setMinimumPrice(event.target.value)} placeholder="Rp" type="number" value={minimumPrice} /></label>
            <label>Harga maksimum<input aria-label="Harga maksimum" min="0" onChange={(event) => setMaximumPrice(event.target.value)} placeholder="Rp" type="number" value={maximumPrice} /></label>
            <FilterSelect
              density="compact"
              label="Status tiket"
              onChange={setAvailability}
              options={availabilityFilterOptions}
              value={availability}
            />
            <FilterSelect
              align="end"
              density="compact"
              label="Urutkan"
              onChange={setSort}
              options={sortFilterOptions}
              value={sort}
            />
          </div>
        </form>

        <nav aria-label="Filter kategori acara" className={styles.categoryFilters}>
          {categories.map((item) => (
            <button
              aria-pressed={activeCategory === item}
              className={activeCategory === item ? styles.selectedFilter : undefined}
              key={item}
              onClick={() => setCategory(item)}
              type="button"
            >
              {item === "Festival" && <Icon name="sparkle" />}
              {item}
            </button>
          ))}
          {state !== "loading" && !isSearching && (
            <span className={styles.resultCount}>
              {visibleEvents.length} acara{state === "error" ? " · data lokal" : ""}
            </span>
          )}
        </nav>

        {featuredEvent && (
          <section aria-label="Acara sorotan" className={styles.spotlight}>
            <Link aria-label={`Poster ${featuredEvent.title}`} className={styles.spotlightPosterLink} href={`/events/${featuredEvent.slug}`} scroll>
              <div className={styles.spotlightArtwork}>
                <span className={styles.spotlightBadge}>AGENDA STAGEPASS</span>
                <div className={styles.spotlightOrbit}><i /><i /><i /></div>
                <div className={styles.spotlightTitle}>
                  <span>{featuredEvent.date.toUpperCase()} · {featuredEvent.city.toUpperCase()}</span>
                  <h2>{featuredEvent.title}</h2>
                  <p>{featuredEvent.artists}</p>
                </div>
              </div>
            </Link>
            <div className={styles.spotlightDetails}>
              <div>
                <span>{featuredEvent.venue}, {featuredEvent.city}</span>
                <strong>{featuredEvent.startingPrice === null ? "Harga belum tersedia" : `Mulai ${formatRupiah(featuredEvent.startingPrice)}`}</strong>
              </div>
              <Link
                href={state === "ready" ? `/events/${featuredEvent.slug}#tickets` : `/events/${featuredEvent.slug}`}
                scroll
              >
                {state === "ready" ? "Pesan Tiket" : "Lihat detail"} <Icon name="arrow-right" />
              </Link>
            </div>
          </section>
        )}

        {state === "error" && (
          <div className={styles.catalogNotice} role="alert">
            <p>{error}</p>
            <button
              onClick={() => {
                setState("loading");
                setError("");
                setRetryAttempt((attempt) => attempt + 1);
              }}
              type="button"
            >
              Coba lagi
            </button>
          </div>
        )}
        {searchError && state === "ready" && (
          <p className={styles.searchNotice} role="status">{searchError}</p>
        )}

        <section aria-labelledby="events-title" className={styles.eventSection} id="events">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.sectionEyebrow}>KALENDER PERTUNJUKAN</p>
              <h2 id="events-title">Temukan acara untukmu</h2>
            </div>
            <span>
              {state === "loading" ? "Memuat jadwal..." :
                state === "error" ? `${visibleEvents.length} acara · salinan lokal` :
                  isSearching ? "Mencari acara..." : `${visibleEvents.length} jadwal tersedia`}
            </span>
          </div>
          {state === "loading" || isSearching ? (
            <p className={styles.searchStatus} role="status">Memuat acara...</p>
          ) : state === "error" && events.length === 0 ? (
            <div className={styles.emptyState}><h3>Daftar acara tidak tersedia</h3><p>{error}</p></div>
          ) : visibleEvents.length > 0 ? (
            <div className={styles.eventGrid}>
              {visibleEvents.map((event) => (
                <EventCard
                  bookingAvailable={state === "ready"}
                  concert={event}
                  href={`/events/${event.slug}`}
                  key={event.slug}
                />
              ))}
            </div>
          ) : (
            <div className={styles.emptyState}>
              <span><Icon name="search" /></span>
              <h3>Belum ada acara yang cocok</h3>
              <p>{error || "Coba kata kunci atau filter yang berbeda."}</p>
              <button
                onClick={() => {
                  setQuery("");
                  setSearchResultsState(null);
                  setSearchError("");
                  setCity("Semua kota");
                  setCategory("Semua");
                  setStartDate("");
                  setEndDate("");
                  setMinimumPrice("");
                  setMaximumPrice("");
                  setAvailability("Semua status");
                  setSort("date");
                  router.replace("/explore");
                }}
                type="button"
              >
                Hapus filter
              </button>
            </div>
          )}
        </section>
      </main>
    </>
  );
}
