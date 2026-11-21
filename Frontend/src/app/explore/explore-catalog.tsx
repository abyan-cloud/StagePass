"use client";

import { useEffect, useMemo, useState } from "react";
import { EventCard, type Concert } from "@/components/event-card";
import { Icon } from "@/components/icon";
import { SiteNavigation } from "@/components/site-navigation";
import { getEvents, type ApiEvent } from "@/lib/api";
import { events as localEvents, formatRupiah } from "@/lib/events";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./page.module.css";

const categories = ["Semua", "Konser", "Festival", "Jazz", "Indie / Folk"];

type CatalogConcert = Concert & { slug: string; startsAt: number; availableTickets: number };

function localEvent(slug: string) {
  return localEvents.find((event) => event.slug === slug);
}

function eventDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function toConcert(event: ApiEvent): CatalogConcert {
  const local = localEvent(event.slug);
  const availableTickets = Number(event.available_tickets ?? 0);
  const startingPrice = event.starting_price === null || event.starting_price === undefined
    ? null
    : Number(event.starting_price);

  return {
    slug: event.slug,
    title: event.title,
    date: eventDate(event.starts_at),
    venue: event.venue,
    city: event.city,
    artists: local?.artists ?? "Informasi penampil menyusul",
    startingPrice,
    category: event.category,
    label: availableTickets > 0 ? "Tiket tersedia" : "Tiket habis",
    artwork: local?.artwork ?? "sunset",
    startsAt: new Date(event.starts_at).getTime(),
    availableTickets,
  };
}

function textForSearch(event: ApiEvent) {
  const artists = localEvent(event.slug)?.artists ?? "";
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
}: {
  initialQuery: string;
  initialCity: string;
  initialCategory: string;
  initialMonth: string;
  initialStartDate: string;
  initialEndDate: string;
}) {
  const router = useRouter();
  const initialDates = monthDates(initialMonth);
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(
    categories.includes(initialCategory) ? initialCategory : "Semua",
  );
  const [city, setCity] = useState(initialCity || "Semua kota");
  const [startDate, setStartDate] = useState(initialStartDate || initialDates.start);
  const [endDate, setEndDate] = useState(initialEndDate || initialDates.end);
  const [minimumPrice, setMinimumPrice] = useState("");
  const [maximumPrice, setMaximumPrice] = useState("");
  const [availability, setAvailability] = useState("Semua status");
  const [sort, setSort] = useState("date");
  const [events, setEvents] = useState<ApiEvent[]>([]);
  const [searchResultsState, setSearchResultsState] = useState<{
    query: string;
    events: ApiEvent[];
  } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getEvents({ limit: 100 })
      .then(({ events: currentEvents }) => {
        if (active) {
          setEvents(currentEvents);
          setState("ready");
        }
      })
      .catch(() => {
        if (active) {
          setError("Daftar acara belum dapat dimuat. Pastikan API StagePass tersedia.");
          setState("error");
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const search = query.trim();
    if (search.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setSearching(true);
      setError("");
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
          setError("Pencarian acara gagal. Coba lagi sebentar.");
          setSearchResultsState({ query: search, events: [] });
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
  }, [query]);

  const searchResults = searchResultsState?.query === query.trim()
    ? searchResultsState.events
    : null;
  const isSearching = searching &&
    query.trim().length >= 2 &&
    searchResultsState?.query !== query.trim();
  const visibleEvents = useMemo(() => {
    const search = query.trim().toLocaleLowerCase("id-ID");
    let source = events;
    if (search.length >= 2) {
      const bySlug = new Map<string, ApiEvent>();
      for (const event of searchResults ?? []) {
        bySlug.set(event.slug, event);
      }
      for (const event of events) {
        if (localEvent(event.slug)?.artists.toLocaleLowerCase("id-ID").includes(search)) {
          bySlug.set(event.slug, event);
        }
      }
      source = [...bySlug.values()].filter((event) => textForSearch(event).includes(search));
    }

    const filtered = source.map(toConcert).filter((event) => {
      const normalizedCategory = event.category.toLocaleLowerCase("id-ID");
      const matchesCategory =
        category === "Semua" ||
        (category === "Konser" && localEvent(event.slug)?.kind !== "Festival") ||
        (category === "Festival" && (localEvent(event.slug)?.kind === "Festival" || normalizedCategory.includes("festival"))) ||
        normalizedCategory.includes(category.toLocaleLowerCase("id-ID"));
      const matchesCity = city === "Semua kota" || event.city === city;
      const start = startDate ? new Date(`${startDate}T00:00:00`).getTime() : Number.NEGATIVE_INFINITY;
      const end = endDate ? new Date(`${endDate}T23:59:59`).getTime() : Number.POSITIVE_INFINITY;
      const matchesDate = event.startsAt >= start && event.startsAt <= end;
      const matchesMinimum = minimumPrice === "" || (event.startingPrice !== null && event.startingPrice >= Number(minimumPrice));
      const matchesMaximum = maximumPrice === "" || (event.startingPrice !== null && event.startingPrice <= Number(maximumPrice));
      const matchesAvailability =
        availability === "Semua status" ||
        (availability === "Tersedia" && event.availableTickets > 0) ||
        (availability === "Habis" && event.availableTickets === 0);
      return matchesCategory && matchesCity && matchesDate && matchesMinimum && matchesMaximum && matchesAvailability;
    });

    return filtered.sort((left, right) => {
      if (sort === "price-asc") return (left.startingPrice ?? Number.MAX_SAFE_INTEGER) - (right.startingPrice ?? Number.MAX_SAFE_INTEGER);
      if (sort === "price-desc") return (right.startingPrice ?? 0) - (left.startingPrice ?? 0);
      if (sort === "title") return left.title.localeCompare(right.title, "id-ID");
      return left.startsAt - right.startsAt;
    });
  }, [availability, category, city, endDate, events, maximumPrice, minimumPrice, query, searchResults, sort, startDate]);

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
              Temukan konser dan festival pilihan di Indonesia. Semua tiket
              terverifikasi, dengan harga jelas sejak awal.
            </p>
          </div>
          <div className={styles.introNote}>
            <span><Icon name="shield" /></span>
            <p><strong>Tenang, tiket resmi.</strong>Setiap acara dikurasi bersama promotor.</p>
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
            if (category !== "Semua") params.set("category", category);
            if (startDate) params.set("from", startDate);
            if (endDate) params.set("to", endDate);
            router.push(`/explore?${params.toString()}`);
          }}
        >
          <div className={styles.searchBox}>
            <Icon name="search" />
            <input
              aria-label="Cari acara, artis, atau venue"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari acara, artis, genre, venue, atau kota..."
              type="search"
              value={query}
            />
            {query && <button aria-label="Hapus kata kunci" onClick={() => setQuery("")} type="button">×</button>}
            <button aria-label="Cari acara" type="submit"><Icon name="search" /></button>
          </div>
          <label className={styles.citySelect}>
            <Icon name="pin" />
            <span className={styles.visuallyHidden}>Pilih kota</span>
            <select onChange={(event) => setCity(event.target.value)} value={city}>
              <option>Semua kota</option>
              {[...new Set(events.map((event) => event.city))].sort().map((cityOption) => (
                <option key={cityOption}>{cityOption}</option>
              ))}
            </select>
            <Icon name="chevron-down" />
          </label>
          <div className={styles.advancedFilters}>
            <label>Tanggal mulai<input aria-label="Tanggal mulai" onChange={(event) => setStartDate(event.target.value)} type="date" value={startDate} /></label>
            <label>Tanggal akhir<input aria-label="Tanggal akhir" onChange={(event) => setEndDate(event.target.value)} type="date" value={endDate} /></label>
            <label>Harga minimum<input aria-label="Harga minimum" min="0" onChange={(event) => setMinimumPrice(event.target.value)} placeholder="Rp" type="number" value={minimumPrice} /></label>
            <label>Harga maksimum<input aria-label="Harga maksimum" min="0" onChange={(event) => setMaximumPrice(event.target.value)} placeholder="Rp" type="number" value={maximumPrice} /></label>
            <label>Status tiket
              <select onChange={(event) => setAvailability(event.target.value)} value={availability}>
                <option>Semua status</option><option>Tersedia</option><option>Habis</option>
              </select>
            </label>
            <label>Urutkan
              <select onChange={(event) => setSort(event.target.value)} value={sort}>
                <option value="date">Tanggal terdekat</option>
                <option value="price-asc">Harga terendah</option>
                <option value="price-desc">Harga tertinggi</option>
                <option value="title">Nama acara</option>
              </select>
            </label>
          </div>
        </form>

        <nav aria-label="Filter kategori acara" className={styles.categoryFilters}>
          {categories.map((item) => (
            <button
              aria-pressed={category === item}
              className={category === item ? styles.selectedFilter : undefined}
              key={item}
              onClick={() => setCategory(item)}
              type="button"
            >
              {item === "Festival" && <Icon name="sparkle" />}
              {item}
            </button>
          ))}
          <span className={styles.resultCount}>{visibleEvents.length} acara</span>
        </nav>

        {featuredEvent && (
          <section aria-label="Acara sorotan" className={styles.spotlight}>
            <Link aria-label={`Poster ${featuredEvent.title}`} className={styles.spotlightPosterLink} href={`/events/${featuredEvent.slug}`} scroll>
              <div className={styles.spotlightArtwork}>
                <span className={styles.spotlightBadge}><Icon name="sparkle" /> PILIHAN EDITOR</span>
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
              <Link href={`/events/${featuredEvent.slug}#tickets`} scroll>
                Pesan Tiket <Icon name="arrow-right" />
              </Link>
            </div>
          </section>
        )}

        <section aria-labelledby="events-title" className={styles.eventSection} id="events">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.sectionEyebrow}>PILIHAN STAGEPASS</p>
              <h2 id="events-title">Temukan acara untukmu</h2>
            </div>
            <span>{visibleEvents.length} jadwal tersedia</span>
          </div>
          {state === "loading" || isSearching ? (
            <p className={styles.searchStatus} role="status">Memuat acara...</p>
          ) : state === "error" ? (
            <div className={styles.emptyState}><h3>Daftar acara tidak tersedia</h3><p>{error}</p></div>
          ) : visibleEvents.length > 0 ? (
            <div className={styles.eventGrid}>
              {visibleEvents.map((event) => (
                <EventCard concert={event} href={`/events/${event.slug}`} key={event.slug} />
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
                  setCity("Semua kota");
                  setCategory("Semua");
                  setStartDate("");
                  setEndDate("");
                  setMinimumPrice("");
                  setMaximumPrice("");
                  setAvailability("Semua status");
                  setSort("date");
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
