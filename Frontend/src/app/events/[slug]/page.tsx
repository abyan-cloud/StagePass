import { Icon } from "@/components/icon";
import { SiteNavigation } from "@/components/site-navigation";
import { TicketSelector } from "./ticket-selector";
import { events } from "@/lib/events";
import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "./page.module.css";

export const instant = false;

export function generateStaticParams() {
  return events.map((event) => ({ slug: event.slug }));
}

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = events.find((item) => item.slug === slug);

  if (!event) {
    notFound();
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
            <div className={styles.posterTopline}>
              <span>{event.kind.toUpperCase()} · STAGEPASS PICK</span>
              <span>SP / 2026—27</span>
            </div>
            <div className={styles.orbit}><i /><i /><i /></div>
            <div className={styles.posterCopy}>
              <p>{event.dateLong} · {event.city.toUpperCase()}</p>
              <h1 id="event-title">{event.title}</h1>
              <span>{event.artists}</span>
            </div>
            <span className={styles.posterGlint} />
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
              <p className={styles.scheduleNote}>Jadwal dapat berubah. Informasi terbaru akan diumumkan oleh promotor.</p>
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

          <TicketSelector eventTitle={event.title} slug={event.slug} />
        </div>
      </main>
    </>
  );
}
