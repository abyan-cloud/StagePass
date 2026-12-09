import { Icon } from "@/components/icon";
import Image from "next/image";
import type { Concert } from "@/types/events";
import Link from "next/link";
import { getEventArtworkImage } from "@/lib/events";
import styles from "./event-card.module.css";

export function EventArtworkPhoto({
  category,
  title,
  alt,
  className,
  sizes = "(max-width: 820px) 100vw, 33vw",
  priority = false,
}: {
  category: string;
  title?: string;
  alt: string;
  className: string;
  sizes?: string;
  priority?: boolean;
}) {
  return (
    <Image
      alt={alt}
      className={className}
      fill
      priority={priority}
      sizes={sizes}
      src={getEventArtworkImage(category, title)}
    />
  );
}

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
  bookingAvailable = true,
}: {
  concert: Concert;
  href: string;
  bookingAvailable?: boolean;
}) {
  const ticketHref = `${href}#tickets`;
  const availabilityNeedsApi = concert.label === "Ketersediaan cek API";
  return (
    <article className={styles.card}>
      <Link aria-label={`Poster ${concert.title}`} className={styles.posterLink} href={href} scroll>
        <div
          aria-hidden="true"
          className={`${styles.artwork} ${styles[concert.artwork]}`}
        >
          <EventArtworkPhoto
            alt={`Foto ilustrasi ${concert.category.toLocaleLowerCase("id-ID")}`}
            category={concert.category}
            className={styles.artworkPhoto}
            sizes="(max-width: 820px) 100vw, 33vw"
            title={concert.title}
          />
          {(!availabilityNeedsApi || bookingAvailable) && (
            <span className={styles.eventLabel}>{concert.label}</span>
          )}
          <span className={styles.artCategory}>{concert.category}</span>
          <span className={styles.illustrationLabel}>Foto ilustrasi</span>
        </div>
      </Link>
      <div className={styles.content}>
        <h3><Link href={href} scroll>{concert.title}</Link></h3>
        <Link aria-label={`Penampil ${concert.artists} untuk ${concert.title}`} className={styles.artists} href={href} scroll>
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
        <Link aria-label={`Venue ${concert.title}`} className={styles.venue} href={href} scroll>
          <Icon name="pin" />
          <span>{concert.venue}, {concert.city}</span>
        </Link>
        <div className={styles.cardFooter}>
          <p>
            <span>Harga tiket</span>
            <strong>{concert.startingPrice === null ? "Belum tersedia" : formatPrice(concert.startingPrice)}</strong>
          </p>
          <Link
            aria-label={`${bookingAvailable ? "Pesan tiket" : "Lihat detail"} ${concert.title}`}
            href={bookingAvailable ? ticketHref : href}
            scroll
          >
            {bookingAvailable ? "Pesan Tiket" : "Lihat detail"}
            <Icon name="ticket" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export function FeaturedEvent({
  concert,
  mobile = false,
  href,
  ticketHref,
  bookingAvailable = true,
}: {
  concert: Concert;
  mobile?: boolean;
  href: string;
  ticketHref: string;
  bookingAvailable?: boolean;
}) {
  return (
    <article
      className={`${styles.featured} ${mobile ? styles.featuredMobile : styles.featuredDesktop}`}
    >
      <Link aria-label={`Poster ${concert.title}`} className={styles.featurePosterLink} href={href} scroll>
        <div className={styles.featurePoster}>
          <EventArtworkPhoto
            alt={`Foto ilustrasi ${concert.category.toLocaleLowerCase("id-ID")}`}
            category={concert.category}
            className={styles.featurePhoto}
            priority={!mobile}
            sizes="(max-width: 820px) 100vw, 44vw"
            title={concert.title}
          />
          <div className={styles.posterTopline}>
            <span>{concert.category}</span>
            <span>KALENDER PERTUNJUKAN</span>
          </div>
          <span className={styles.posterEyebrow}>AGENDA MUSIK</span>
          <h3>{concert.title}</h3>
          <div className={styles.posterTags}>
            <span>{concert.artists}</span>
            <span>{concert.city}</span>
          </div>
          {mobile && <span className={styles.posterDate}>{concert.date}</span>}
          <div aria-hidden="true" className={styles.posterOrbit}>
            <i />
            <i />
            <i />
          </div>
          <span className={styles.posterGlint} />
          <span className={styles.illustrationLabel}>Foto ilustrasi</span>
        </div>
      </Link>
      <div className={styles.featureDetails}>
        <div className={styles.featureMeta}>
          <p>
            <span>{mobile ? `${concert.venue}, ${concert.city}` : concert.venue}</span>
            {!mobile && <strong>{concert.date}</strong>}
          </p>
          {!mobile && <span className={styles.barcode} aria-hidden="true" />}
        </div>
        <div className={styles.featureBottom}>
          <p>
            <span>Mulai dari</span>
            <strong>
              {concert.startingPrice === null ? "Harga belum tersedia" : formatPrice(concert.startingPrice)}
            </strong>
          </p>
          <Link href={mobile && bookingAvailable ? ticketHref : href} scroll>
            {mobile && bookingAvailable ? "Pesan tiket" : "Detail event"}
            <Icon name="arrow-right" />
          </Link>
        </div>
      </div>
    </article>
  );
}
