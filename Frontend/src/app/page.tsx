"use client";

import { useEffect, useMemo, useState } from "react";
import { EventArtworkPhoto, EventCard, FeaturedEvent } from "@/components/event-card";
import { FilterSelect, type FilterOption } from "@/components/filter-controls";
import { Icon } from "@/components/icon";
import { ApiError, getEvents, type ApiEvent } from "@/lib/api";
import { events as localEvents, getBundledEvents } from "@/lib/events";
import { SiteNavigation } from "@/components/site-navigation";
import type { Concert } from "@/types/events";
import Link from "next/link";
import styles from "./page.module.css";

type CatalogState = "loading" | "ready" | "error";

const genres = [
  { name: "Indie Pop", search: "Indie", icon: "radio", category: "Indie" },
  { name: "Rock Arena", search: "Rock", icon: "activity", category: "Rock" },
  { name: "R&B / Soul", search: "Soul", icon: "radio", category: "R&B / Soul" },
  { name: "Elektronik", search: "Elektronik", icon: "chart", category: "Elektronik" },
  { name: "Jazz Fusion", search: "Jazz", icon: "music", category: "Jazz" },
  { name: "Folk Akustik", search: "Folk", icon: "music", category: "Folk" },
] as const;

function localEvent(slug: string) {
  return localEvents.find((event) => event.slug === slug);
}

function toConcert(event: ApiEvent, includeLocalDetails: boolean): Concert & { slug: string } {
  const local = localEvent(event.slug);
  const date = new Date(event.starts_at);
  const hasInventory = event.available_tickets !== undefined && event.available_tickets !== null;
  const availableTickets = hasInventory ? Number(event.available_tickets) : null;

  return {
    slug: event.slug,
    title: event.title,
    date: Number.isNaN(date.getTime())
      ? "Tanggal belum diumumkan"
      : new Intl.DateTimeFormat("id-ID", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "Asia/Jakarta",
        }).format(date),
    venue: event.venue,
    city: event.city,
    artists: includeLocalDetails ? local?.artists ?? "Informasi penampil menyusul" : "Informasi penampil menyusul",
    startingPrice: event.starting_price == null ? null : Number(event.starting_price),
    category: event.category,
    label: event.starting_price == null
      ? "Info tiket menyusul"
      : availableTickets === null
        ? "Ketersediaan cek API"
        : availableTickets > 0 ? "Tiket tersedia" : "Tiket habis",
    artwork: local?.artwork ?? "sunset",
  };
}

function monthLabel(value: string) {
  const [year, month] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, 1));
}

function SearchControls({ cities, months }: { cities: string[]; months: string[] }) {
  const [city, setCity] = useState("");
  const [month, setMonth] = useState("");
  const cityOptions: FilterOption[] = [
    { value: "", label: "Semua Kota (Indonesia)" },
    ...cities.map((cityOption) => ({ value: cityOption, label: cityOption })),
  ];
  const monthOptions: FilterOption[] = [
    { value: "", label: "Semua tanggal" },
    ...months.map((monthOption) => ({ value: monthOption, label: monthLabel(monthOption) })),
  ];

  return (
    <form action="/explore" aria-label="Cari konser" className={styles.desktopSearch} method="get">
      <label className={styles.searchInput}>
        <Icon name="search" />
        <span className={styles.visuallyHidden}>Pencarian konser</span>
        <input name="q" placeholder="Cari musisi, konser, atau festival..." type="search" />
      </label>
      <FilterSelect
        icon="pin"
        label="Lokasi arena"
        name="city"
        onChange={setCity}
        options={cityOptions}
        value={city}
      />
      <FilterSelect
        icon="calendar"
        label="Jadwal kalender"
        name="month"
        onChange={setMonth}
        options={monthOptions}
        value={month}
      />
      <button className={styles.searchSubmit} type="submit">
        Jelajahi <Icon name="arrow-right" />
      </button>
    </form>
  );
}

function MobileSearch({ cities, categories }: { cities: string[]; categories: string[] }) {
  return (
    <form action="/explore" aria-label="Temukan konser" className={styles.mobileSearch} method="get">
      <label className={styles.mobileSearchBox}>
        <Icon name="search" />
        <span className={styles.visuallyHidden}>Cari musisi, konser, atau venue</span>
        <input name="q" placeholder="Cari musisi, konser, atau festival..." type="search" />
        <button aria-label="Cari konser" type="submit">
          <Icon name="search" />
        </button>
      </label>
      <nav aria-label="Kategori populer" className={styles.quickFilters}>
        <a className={styles.filterActive} href="/explore">Semua</a>
        {cities.slice(0, 2).map((city) => (
          <a href={`/explore?city=${encodeURIComponent(city)}`} key={city}>{city}</a>
        ))}
        {categories.slice(0, 1).map((category) => (
          <a href={`/explore?category=${encodeURIComponent(category)}`} key={category}>{category}</a>
        ))}
      </nav>
    </form>
  );
}

export default function Home() {
  const [apiEvents, setApiEvents] = useState<ApiEvent[]>([]);
  const [catalogState, setCatalogState] = useState<CatalogState>("loading");
  const [catalogError, setCatalogError] = useState("");
  const [retryAttempt, setRetryAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getEvents({ limit: 100 })
      .then(({ events: currentEvents }) => {
        if (active) {
          setApiEvents(currentEvents);
          setCatalogState("ready");
        }
      })
      .catch((error: unknown) => {
        if (active) {
          const status = error instanceof ApiError ? ` (HTTP ${error.status})` : "";
          const fallbackEvents = getBundledEvents().filter(
            (event) => new Date(event.ends_at).getTime() >= Date.now(),
          );
          setApiEvents(fallbackEvents);
          setCatalogError(
            `Katalog API${status} belum tersedia. Data acara lokal ditampilkan sementara; pemesanan online memerlukan API aktif.`,
          );
          setCatalogState("error");
        }
      });

    return () => {
      active = false;
    };
  }, [retryAttempt]);

  const catalog = useMemo(
    () => apiEvents
      .slice()
      .sort((left, right) => new Date(left.starts_at).getTime() - new Date(right.starts_at).getTime())
      .map((event) => toConcert(event, catalogState === "error")),
    [apiEvents, catalogState],
  );
  const featuredEvent = catalog[0];
  const concerts = catalog.slice(0, 3);
  const cities = [...new Set(apiEvents.map((event) => event.city))].sort();
  const categories = [...new Set(apiEvents.map((event) => event.category))].sort();
  const months = [...new Set(apiEvents.map((event) => event.starts_at.slice(0, 7)))].sort();

  return (
    <>
      <SiteNavigation />
      <main className={styles.main}>
        <section
          aria-labelledby="hero-title"
          className={styles.hero}
        >
          <div className={styles.heroCopy}>
            <p className={styles.desktopEyebrow}>
              <span /> AGENDA KONSER &amp; FESTIVAL
            </p>
            <p className={styles.mobileEyebrow}>
              <span /> AGENDA MUSIK
            </p>
            <h1 id="hero-title">
              <span className={styles.desktopTitle}>
                Temukan Momen
                <br />
                <em>Musik</em> Berikutnya.
              </span>
              <span className={styles.mobileTitle}>
                Temukan Momen <em>Musik</em>
                <br />
                Berikutnya.
              </span>
            </h1>
            <p className={styles.heroDescription}>
              <span className={styles.desktopDescription}>
                Temukan pertunjukan musik di kota pilihanmu. Lihat jadwal,
                lokasi, penampil, dan harga tiket dalam satu tempat.
              </span>
              <span className={styles.mobileDescription}>
                Jelajahi konser dan festival, lalu pilih panggung berikutnya.
              </span>
            </p>
            <div className={styles.heroTrust}>
              <span><Icon name="sparkle" /> Mitra penyelenggara</span>
              <i aria-hidden="true" />
              <span><Icon name="shield" /> Pembayaran aman</span>
            </div>
          </div>
          <div className={styles.desktopFeature}>
            {featuredEvent ? (
              <FeaturedEvent
                concert={featuredEvent}
                bookingAvailable={catalogState === "ready"}
                href={`/events/${featuredEvent.slug}`}
                ticketHref={`/events/${featuredEvent.slug}#tickets`}
              />
            ) : catalogState === "loading" ? (
              <p role="status">Memuat acara...</p>
            ) : (
              <div className={styles.noFeatured}>
                <p className={styles.sectionEyebrow}>AGENDA STAGEPASS</p>
                <h2>Temukan panggung berikutnya.</h2>
                <p>Belum ada acara mendatang pada katalog yang tersedia.</p>
                <a href="/explore">Jelajahi acara <Icon name="arrow-right" /></a>
              </div>
            )}
          </div>
        </section>

        <div aria-hidden="true" className={styles.searchAnchor} id="search" />
        <SearchControls cities={cities} months={months} />
        <MobileSearch cities={cities} categories={categories} />

        {catalogState === "error" && (
          <div className={styles.catalogNotice} role="alert">
            <p>{catalogError}</p>
            <button
              onClick={() => {
                setCatalogState("loading");
                setCatalogError("");
                setRetryAttempt((attempt) => attempt + 1);
              }}
              type="button"
            >
              Coba lagi
            </button>
          </div>
        )}

        {featuredEvent && (
          <section aria-labelledby="featured-title" className={styles.mobileFeatured}>
            <div className={styles.mobileSectionHeading}>
              <h2 id="featured-title"><span /> Sorotan Acara</h2>
              <span>{featuredEvent.category}</span>
            </div>
            <FeaturedEvent
              concert={featuredEvent}
              bookingAvailable={catalogState === "ready"}
              href={`/events/${featuredEvent.slug}`}
              mobile
              ticketHref={`/events/${featuredEvent.slug}#tickets`}
            />
          </section>
        )}

        <section aria-labelledby="events-title" className={styles.weekly} id="events">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.sectionEyebrow}>LINE-UP UNGGULAN</p>
              <h2 id="events-title">
                <span className={styles.desktopEventTitle}>Konser Pilihan Pekan Ini</span>
                <span className={styles.mobileEventTitle}>Konser Pilihan Pekan Ini</span>
              </h2>
            </div>
            <a href="/explore">
              <span className={styles.desktopLinkText}>Lihat semua acara</span>
              <span className={styles.mobileLinkText}>Lihat Semua</span>
              <Icon name="arrow-right" />
            </a>
          </div>
          {catalogState === "loading" ? (
            <p role="status">Memuat acara...</p>
          ) : concerts.length > 0 ? (
            <div className={styles.eventGrid}>
              {concerts.map((concert) => (
                <EventCard
                  bookingAvailable={catalogState === "ready"}
                  concert={concert}
                  href={`/events/${concert.slug}`}
                  key={concert.slug}
                />
              ))}
            </div>
          ) : (
            <p className={styles.emptyMessage}>
              {catalogState === "error"
                ? "Data lokal acara mendatang belum tersedia. Coba muat ulang katalog."
                : "Belum ada acara mendatang yang tercatat. Kembali lagi untuk jadwal terbaru."}
            </p>
          )}
        </section>

        <section aria-labelledby="categories-title" className={styles.categories} id="categories">
          <div className={styles.categoryHeading}>
            <div>
              <p className={styles.sectionEyebrow}>ARSIP GENRE</p>
              <h2 id="categories-title">Eksplorasi Kurasi Musik</h2>
            </div>
            <p>Jelajahi kategori dan temukan acara yang tercatat pada katalog StagePass.</p>
          </div>
          <div className={styles.genreGrid}>
            {genres.map((genre) => (
              <a
                className={styles.genreCard}
                href={`/explore?q=${encodeURIComponent(genre.search)}`}
                key={genre.name}
              >
                <span className={styles.genreThumbnail}>
                  <EventArtworkPhoto
                    alt={`Foto ilustrasi genre ${genre.name}`}
                    category={genre.category}
                    className={styles.genrePhoto}
                    sizes="80px"
                    title={genre.name}
                  />
                  <Icon name={genre.icon} />
                </span>
                <span className={styles.genreCopy}>
                  <strong>{genre.name}</strong>
                  <small>Lihat acara</small>
                </span>
              </a>
            ))}
          </div>
        </section>

        <section aria-labelledby="presale-title" className={styles.presale} id="presale">
          <div className={styles.presaleVisual}>
            <EventArtworkPhoto
              alt="Foto ilustrasi suasana panggung musik"
              category="Festival Musik"
              className={styles.presalePhoto}
              sizes="(max-width: 900px) 100vw, 50vw"
            />
            <span className={styles.presalePhotoLabel}>Foto ilustrasi</span>
          </div>
          <div className={styles.presaleCopy}>
            <p className={styles.presaleBadge}><Icon name="ticket" /> STAGEPASS PRESALE CLUB</p>
            <h2 id="presale-title">
              <span className={styles.desktopPresaleTitle}>
                StagePass Presale Club.
                <br />
                <em>Jadwal tiket, langsung dari katalog.</em>
              </span>
              <span className={styles.mobilePresaleTitle}>StagePass Presale Club.</span>
            </h2>
            <p className={styles.presaleDescription}>
              Temukan acara dan periksa informasi penjualan tiket pada halaman detailnya.
              Harga serta ketersediaan mengikuti data yang diterima StagePass.
            </p>
            <p className={styles.couponCode}>
              <span>Informasi acara</span> <strong>TERCATAT DI KATALOG</strong>
            </p>
          </div>
          <div className={styles.countdownCard}>
            <p>INFORMASI TIKET</p>
            <p className={styles.presaleAvailability}>
              Tidak ada hitung mundur atau diskon aktif yang ditampilkan tanpa data promosi.
            </p>
          </div>
        </section>

        <section aria-label="Fitur StagePass" className={styles.promoExtras}>
          <article>
            <p><Icon name="search" /> PENCARIAN KATALOG</p>
            <h2>Cari Jadwal Lebih Efisien</h2>
            <span>
              Cari acara, artis, genre, venue, kota, lalu persempit hasil berdasarkan tanggal dan harga.
            </span>
            <a href="#search">
              <span>Buka pencarian acara</span>
              <strong>Cari jadwal</strong>
            </a>
          </article>
        </section>

        <section aria-labelledby="curated-title" className={styles.curated}>
          <div className={styles.mobileSectionHeading}>
            <h2 id="curated-title"><Icon name="radio" /> Kurasi StagePass</h2>
            <span>Arsip acara</span>
          </div>
          <article className={styles.archiveFeature}>
            <span className={styles.archiveArtwork}>
              <EventArtworkPhoto
                alt="Foto ilustrasi pertunjukan jazz"
                category="Jazz"
                className={styles.archivePhoto}
                sizes="128px"
              />
              <span>Foto ilustrasi</span>
            </span>
            <div className={styles.playlistCopy}>
              <strong>Jakarta Jazz Nights</strong>
              <span>28 November 2026 · Telah berlangsung</span>
            </div>
            <Link href="/events/jakarta-jazz-nights-2026">Lihat arsip <Icon name="arrow-right" /></Link>
          </article>
        </section>

      </main>

      <footer className={styles.footer} id="footer">
        <div className={styles.footerMain}>
          <div className={styles.footerBrand}>
            <a href="#top"><span><Icon name="ticket" /></span> STAGEPASS</a>
            <p>Temukan agenda konser, festival, dan pertunjukan musik yang tercatat di katalog StagePass.</p>
          </div>
          <nav aria-label="Eksplorasi" className={styles.footerLinks}>
            <h2>Eksplorasi</h2>
            <a href="/explore">Jelajahi konser</a>
            <a href="/explore?category=Festival#events">Festival &amp; Arena</a>
            <a href="/dashboard#tickets">Tiket Saya</a>
          </nav>
          <div className={styles.footerInformation}>
            <h2>Informasi</h2>
            <p>Halaman bantuan, kebijakan, dan kontak resmi belum tersedia.</p>
          </div>
        </div>
        <div className={styles.footerBottom}>
          <p>© StagePass. Informasi acara mengikuti sumber data yang tersedia.</p>
        </div>
      </footer>
    </>
  );
}
