import { Icon } from "@/components/icon";
import { EventArtworkPhoto } from "@/components/event-card";
import { SiteNavigation } from "@/components/site-navigation";
import { TicketSelector } from "./ticket-selector";
import { events } from "@/lib/events";
import { ApiError, getEvent, type ApiEventDetail } from "@/lib/api";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import styles from "./page.module.css";

export const instant = false;

function formatApiEventDate(value: string, options: Intl.DateTimeFormatOptions) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Tanggal belum diumumkan"
    : new Intl.DateTimeFormat("id-ID", { ...options, timeZone: "Asia/Jakarta" }).format(date);
}

function ApiBackedEventDetail({ event }: { event: ApiEventDetail }) {
  const date = formatApiEventDate(event.starts_at, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const time = formatApiEventDate(event.starts_at, {
    hour: "2-digit",
    minute: "2-digit",
  });
  const address = event.address || `${event.venue}, ${event.city}`;

  return (
    <>
      <SiteNavigation section="explore" />
      <main className={styles.main}>
        <nav aria-label="Breadcrumb" className={styles.breadcrumbs}>
          <Link href="/">Beranda</Link>
          <span>/</span>
          <Link href="/explore">Jelajahi</Link>
          <span>/</span>
          <span aria-current="page">{event.title}</span>
        </nav>

        <section aria-labelledby="event-title" className={styles.eventHero}>
          <div className={styles.poster}>
            <EventArtworkPhoto
              alt={`Foto ilustrasi ${event.category.toLocaleLowerCase("id-ID")}`}
              category={event.category}
              className={styles.posterPhoto}
              priority
              sizes="(max-width: 820px) 100vw, 80vw"
              title={event.title}
            />
            <div className={styles.posterTopline}>
              <span>{event.category.toUpperCase()}</span>
              <span>AGENDA MUSIK</span>
            </div>
            <div className={styles.posterCopy}>
              <p>{date} · {event.city.toUpperCase()}</p>
              <h1 id="event-title">{event.title}</h1>
              <span>{event.venue}</span>
            </div>
            <span className={styles.photoLabel}>Foto ilustrasi</span>
          </div>
          <div className={styles.heroMeta}>
            <div className={styles.metaItem}>
              <span><Icon name="calendar" /></span>
              <p><small>TANGGAL &amp; WAKTU</small><strong>{date}</strong><b>{time} WIB</b></p>
            </div>
            <div className={styles.metaItem}>
              <span><Icon name="pin" /></span>
              <p><small>LOKASI</small><strong>{event.venue}</strong><b>{event.city}</b></p>
            </div>
            <a className={styles.mapLink} href="#venue">
              Lihat lokasi <Icon name="arrow-right" />
            </a>
          </div>
        </section>

        <div className={styles.contentLayout}>
          <div className={styles.eventContent}>
            <section aria-labelledby="about-title" className={styles.contentSection}>
              <p className={styles.eyebrow}>TENTANG ACARA</p>
              <h2 id="about-title">{event.title}</h2>
              <p className={styles.description}>{event.description || "Deskripsi acara belum tersedia."}</p>
            </section>

            <section aria-labelledby="schedule-title" className={styles.contentSection}>
              <div className={styles.sectionHeading}>
                <div>
                  <p className={styles.eyebrow}>JADWAL ACARA</p>
                  <h2 id="schedule-title">Informasi pertunjukan</h2>
                </div>
                <span>{formatApiEventDate(event.starts_at, { day: "numeric", month: "short" })}</span>
              </div>
              <p className={styles.scheduleNote}>Jadwal penampil belum tersedia pada data acara ini.</p>
            </section>

            <section aria-labelledby="venue-title" className={styles.contentSection} id="venue">
              <p className={styles.eyebrow}>MENUJU VENUE</p>
              <h2 id="venue-title">{event.venue}</h2>
              <div className={styles.venueCard}>
                <span><Icon name="pin" /></span>
                <p><strong>{address}</strong><small>{event.city}, Indonesia</small></p>
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${event.venue}, ${address}`)}`} rel="noreferrer" target="_blank">
                  Buka peta <Icon name="arrow-right" />
                </a>
              </div>
            </section>
          </div>

          <TicketSelector key={event.slug} eventTitle={event.title} slug={event.slug} />
        </div>
      </main>
    </>
  );
}

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  await connection();
  let apiEvent: ApiEventDetail | null = null;
  try {
    ({ event: apiEvent } = await getEvent(slug));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      notFound();
    }
  }

  if (apiEvent) {
    return <ApiBackedEventDetail event={apiEvent} />;
  }

  const event = events.find((item) => item.slug === slug);
  if (!event) {
    return (
      <>
        <SiteNavigation section="explore" />
        <main className={styles.main}>
          <section aria-labelledby="event-unavailable-title" className={styles.contentSection}>
            <h2 id="event-unavailable-title">Rincian acara belum tersedia</h2>
            <p>Katalog StagePass belum dapat memuat informasi acara ini.</p>
            <Link className={styles.mapLink} href="/explore">Kembali ke Jelajahi</Link>
          </section>
        </main>
      </>
    );
  }

  return (
    <>
      <SiteNavigation section="explore" />
      <main className={styles.main}>
        <nav aria-label="Breadcrumb" className={styles.breadcrumbs}>
          <Link href="/">Beranda</Link>
          <span>/</span>
          <Link href="/explore">Jelajahi</Link>
          <span>/</span>
          <span aria-current="page">{event.title}</span>
        </nav>

        <section aria-labelledby="event-title" className={styles.eventHero}>
          <div className={styles.poster}>
            <EventArtworkPhoto
              alt={`Foto ilustrasi ${event.category.toLocaleLowerCase("id-ID")}`}
              category={event.category}
              className={styles.posterPhoto}
              priority
              sizes="(max-width: 820px) 100vw, 80vw"
              title={event.title}
            />
            <div className={styles.posterTopline}>
              <span>{event.kind.toUpperCase()} · AGENDA MUSIK</span>
              <span>{event.city.toUpperCase()}</span>
            </div>
            <div className={styles.orbit}><i /><i /><i /></div>
            <div className={styles.posterCopy}>
              <p>{event.dateLong} · {event.city.toUpperCase()}</p>
              <h1 id="event-title">{event.title}</h1>
              <span>{event.artists}</span>
            </div>
            <span className={styles.posterGlint} />
            <span className={styles.photoLabel}>Foto ilustrasi</span>
          </div>
          <div className={styles.heroMeta}>
            <div className={styles.metaItem}>
              <span><Icon name="calendar" /></span>
              <p><small>TANGGAL &amp; WAKTU</small><strong>{event.dateLong}</strong><b>{event.time}</b></p>
            </div>
            <div className={styles.metaItem}>
              <span><Icon name="pin" /></span>
              <p><small>LOKASI</small><strong>{event.venue}</strong><b>{event.city}</b></p>
            </div>
            <a className={styles.mapLink} href="#venue">
              Lihat lokasi <Icon name="arrow-right" />
            </a>
          </div>
        </section>

        <div className={styles.contentLayout}>
          <div className={styles.eventContent}>
            <p className={styles.scheduleNote} role="status">
              API sedang tidak tersedia. Detail ini berasal dari data lokal sementara; tiket dan pemesanan online tidak tersedia.
            </p>
            <section aria-labelledby="about-title" className={styles.contentSection}>
              <p className={styles.eyebrow}>TENTANG ACARA</p>
              <h2 id="about-title">Satu panggung, banyak cerita.</h2>
              <p className={styles.description}>{event.description}</p>
              <div className={styles.lineup}>
                {event.lineup.map((artist) => (
                  <span key={artist}><Icon name="music" />{artist}</span>
                ))}
              </div>
            </section>

            <section aria-labelledby="schedule-title" className={styles.contentSection}>
              <div className={styles.sectionHeading}>
                <div>
                  <p className={styles.eyebrow}>JADWAL ACARA</p>
                  <h2 id="schedule-title">Rencana hari acara</h2>
                </div>
                <span>{event.date}</span>
              </div>
              <ol className={styles.schedule}>
                {event.schedule.map((item) => (
                  <li key={`${item.time}-${item.title}`}>
                    <time>{item.time}</time>
                    <span className={styles.timelineDot} />
                    <div><strong>{item.title}</strong><span>{item.detail}</span></div>
                  </li>
                ))}
              </ol>
              <p className={styles.scheduleNote}>Jadwal pertunjukan dapat berubah.</p>
            </section>

            <section aria-labelledby="venue-title" className={styles.contentSection} id="venue">
              <p className={styles.eyebrow}>MENUJU VENUE</p>
              <h2 id="venue-title">{event.venue}</h2>
              <div className={styles.venueCard}>
                <span><Icon name="pin" /></span>
                <p><strong>{event.address}</strong><small>{event.city}, Indonesia</small></p>
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${event.venue}, ${event.address}`)}`} rel="noreferrer" target="_blank">
                  Buka peta <Icon name="arrow-right" />
                </a>
              </div>
            </section>
          </div>

          <TicketSelector bookingAvailable={false} eventTitle={event.title} slug={event.slug} />
        </div>
      </main>
    </>
  );
}
