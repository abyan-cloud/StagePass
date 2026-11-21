import { Icon } from "@/components/icon";
import Link from "next/link";
import styles from "./event-card.module.css";

export type Concert = {
  title: string;
  date: string;
  venue: string;
  city: string;
  artists: string;
  startingPrice: number | null;
  category: string;
  label: string;
  artwork: "sunset" | "midnight" | "summer";
};

function formatPrice(price: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(price);
}

export function EventCard({
  concert,
  href,
}: {
  concert: Concert;
  href: string;
}) {
  const ticketHref = `${href}#tickets`;
  return (
    <article className={styles.card}>
      <Link aria-label={`Poster ${concert.title}`} className={styles.posterLink} href={href} scroll>
        <div
          aria-hidden="true"
          className={`${styles.artwork} ${styles[concert.artwork]}`}
        >
          <span className={styles.eventLabel}>{concert.label}</span>
          <span className={styles.artCategory}>{concert.category}</span>
          <div className={styles.artCopy}>
            <span>EDISI PILIHAN</span>
            <strong>{concert.title}</strong>
          </div>
        </div>
      </Link>
      <div className={styles.content}>
        <Link aria-label={`Penampil ${concert.artists} untuk ${concert.title}`} className={styles.desktopArtists} href={href} scroll>
          <span>Penampil utama</span>
          <strong>{concert.artists}</strong>
        </Link>
        <Link aria-label={`Informasi acara ${concert.title}`} className={styles.desktopTime} href={href} scroll>
          <span>
            <Icon name="calendar" />
            {concert.date}
          </span>
          <span>
            <Icon name="pin" />
            {concert.venue} <i aria-hidden="true">·</i> {concert.city}
          </span>
        </Link>
        <Link aria-label={`Tanggal ${concert.title}`} className={styles.dateLine} href={href} scroll>
          <span>{concert.date}</span>
          <span className={styles.mobileCategory}>• {concert.category}</span>
        </Link>
        <h3><Link href={href} scroll>{concert.title}</Link></h3>
        <Link aria-label={`Penampil ${concert.artists} untuk ${concert.title}`} className={styles.mobileArtists} href={href} scroll>
          {concert.artists}
        </Link>
        <Link aria-label={`Venue ${concert.title}`} className={styles.venue} href={href} scroll>
          <Icon name="pin" />
          <span>{concert.venue}, {concert.city}</span>
        </Link>
        <div className={styles.cardFooter}>
          <p>
            <span>Harga tiket</span>
            <strong>{concert.startingPrice === null ? "Belum tersedia" : formatPrice(concert.startingPrice)}</strong>
          </p>
          <Link aria-label={`Pesan tiket ${concert.title}`} href={ticketHref} scroll>
            Pesan Tiket
            <Icon name="ticket" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export function FeaturedEvent({
  mobile = false,
  href,
  ticketHref,
}: {
  mobile?: boolean;
  href: string;
  ticketHref: string;
}) {
  return (
    <article
      className={`${styles.featured} ${mobile ? styles.featuredMobile : styles.featuredDesktop}`}
    >
      <Link aria-label="Poster Aurora Sound Festival 2026" className={styles.featurePosterLink} href={href} scroll>
        <div className={styles.featurePoster}>
          <div className={styles.posterTopline}>
            <span>{mobile ? "VIP & REGULER" : "EARLY BIRD TIER 01"}</span>
            <span>{mobile ? "PENJUALAN PUBLIK" : "PAS #STG-2026"}</span>
          </div>
          <span className={styles.posterEyebrow}>FESTIVAL TAHUNAN</span>
          <h3>{mobile ? "AURORA SOUND FEST" : <>AURORA SOUND<br />FESTIVAL 2026</>}</h3>
          {!mobile && (
            <div className={styles.posterTags}>
              <span>3 HARI</span>
              <span>40+ MUSISI</span>
              <span>GBK SENAYAN, JAKARTA</span>
            </div>
          )}
          {mobile && <span className={styles.posterDate}>18 — 20 DESEMBER 2026</span>}
          <div aria-hidden="true" className={styles.posterOrbit}>
            <i />
            <i />
            <i />
          </div>
          <span className={styles.posterGlint} />
        </div>
      </Link>
      <div className={styles.featureDetails}>
        <div className={styles.featureMeta}>
          <p>
            <span>{mobile ? "Stadion Madya GBK, Jakarta" : "Jadwal rilis tiket"}</span>
            {!mobile && <strong>18 - 20 Desember 2026</strong>}
          </p>
          {mobile && (
            <p className={styles.rating}>
              <Icon name="star" />
              <strong>4.9</strong> <span>(3.2k)</span>
            </p>
          )}
          {!mobile && <span className={styles.barcode} aria-hidden="true" />}
        </div>
        <div className={styles.featureBottom}>
          <p>
            <span>{mobile ? "Mulai dari" : "Mulai dari"}</span>
            <strong>
              {formatPrice(425000)}
              {mobile && <small> / Hari</small>}
            </strong>
          </p>
          <Link href={mobile ? ticketHref : href} scroll>
            {mobile ? "Pesan tiket" : "Detail event"}
            <Icon name="arrow-right" />
          </Link>
        </div>
      </div>
    </article>
  );
}
