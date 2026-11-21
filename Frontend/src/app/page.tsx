import { EventCard, FeaturedEvent } from "@/components/event-card";
import { Icon } from "@/components/icon";
import { events } from "@/lib/events";
import { SiteNavigation } from "@/components/site-navigation";
import styles from "./page.module.css";

const concerts = events.slice(0, 3);

const genres = [
  { icon: "radio", name: "Indie Pop", count: "28 Konser" },
  { icon: "activity", name: "Rock Arena", count: "19 Konser" },
  { icon: "radio", name: "R&B / Soul", count: "14 Konser" },
  { icon: "chart", name: "Elektronik", count: "22 Festival" },
  { icon: "music", name: "Jazz Fusion", count: "9 Panggung" },
  { icon: "music", name: "Folk Akustik", count: "16 Acara" },
] as const;

const benefits = [
  { icon: "shield", title: "100% Tiket Resmi", copy: "Bebas Calo & Palsu", tone: "benefit1" },
  { icon: "shield", title: "Garansi Refund", copy: "Jaminan Batal Konser", tone: "benefit2" },
  { icon: "headphones", title: "CS 24/7 WA", copy: "Respons Kilat & Ramah", tone: "benefit3" },
] as const;

function SearchControls() {
  return (
    <form action="/explore" aria-label="Cari konser" className={styles.desktopSearch} method="get">
      <label className={styles.searchInput}>
        <Icon name="search" />
        <span className={styles.visuallyHidden}>Pencarian konser</span>
        <input name="q" placeholder="Cari musisi, konser, atau festival..." type="search" />
      </label>
      <label className={styles.selectControl}>
        <Icon name="pin" />
        <span>
          <small>Lokasi arena</small>
          <select aria-label="Lokasi arena" defaultValue="" name="city">
            <option value="">Semua Kota (Indonesia)</option>
            <option value="Jakarta">Jakarta</option>
            <option value="Bandung">Bandung</option>
          </select>
        </span>
        <Icon name="chevron-down" />
      </label>
      <label className={styles.selectControl}>
        <Icon name="calendar" />
        <span>
          <small>Jadwal kalender</small>
          <select aria-label="Jadwal kalender" defaultValue="" name="month">
            <option value="">Semua tanggal</option>
            <option value="2026-11">November 2026</option>
            <option value="2026-12">Desember 2026</option>
          </select>
        </span>
        <Icon name="chevron-down" />
      </label>
      <button className={styles.searchSubmit} type="submit">
        Jelajahi <Icon name="arrow-right" />
      </button>
    </form>
  );
}

function MobileSearch() {
  return (
    <form action="/explore" aria-label="Temukan konser" className={styles.mobileSearch} method="get">
      <label className={styles.mobileSearchBox}>
        <Icon name="search" />
        <span className={styles.visuallyHidden}>Cari musisi, konser, atau venue</span>
        <input name="q" placeholder="Cari musisi, konser, atau venue" type="search" />
        <kbd>⌘K</kbd>
        <button aria-label="Cari konser" type="submit">
          <Icon name="filter" />
        </button>
      </label>
      <nav aria-label="Kategori populer" className={styles.quickFilters}>
        <a className={styles.filterActive} href="/explore">Semua</a>
        <a href="/explore?city=Jakarta">Jakarta</a>
        <a href="/explore?city=Bandung">Bandung</a>
        <a href="/explore?category=Indie%20%2F%20Folk">Indie Pop</a>
      </nav>
    </form>
  );
}

export default function Home() {
  return (
    <>
      <SiteNavigation />
      <main className={styles.main}>
        <section aria-labelledby="hero-title" className={styles.hero}>
          <div className={styles.heroCopy}>
            <p className={styles.desktopEyebrow}>
              <span /> MUSIM FESTIVAL 2025 • GARANSI AKSES RESMI 100%
            </p>
            <p className={styles.mobileEyebrow}>
              <span /> FESTIVAL MUSIK 2025 • TIKET RESMI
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
                Platform kurasi tiket konser terverifikasi, festival arena
                kolosal, dan konser akustik intim di seluruh Indonesia tanpa
                biaya tersembunyi atau spekulasi calo.
              </span>
              <span className={styles.mobileDescription}>
                Akses eksklusif tiket konser &amp; festival independen tanpa antre
                perantara.
              </span>
            </p>
            <div className={styles.stats}>
              <div><strong>120+</strong><span>Konser aktif</span></div>
              <div><strong>450K+</strong><span>Tiket terjual</span></div>
              <div><strong>100%</strong><span>Asli &amp; terlindungi</span></div>
            </div>
            <div className={styles.heroTrust}>
              <span><Icon name="shield" /> Mitra Promotor Resmi</span>
              <i />
              <span><Icon name="ticket" /> QR Code Instan &amp; Dinamis</span>
            </div>
          </div>
          <div className={styles.desktopFeature}>
            <FeaturedEvent href={`/events/${events[0].slug}`} ticketHref={`/events/${events[0].slug}#tickets`} />
          </div>
        </section>

        <div aria-hidden="true" className={styles.searchAnchor} id="search" />
        <SearchControls />
        <MobileSearch />

        <section aria-labelledby="featured-title" className={styles.mobileFeatured}>
          <div className={styles.mobileSectionHeading}>
            <h2 id="featured-title"><span /> Sorotan Utama</h2>
            <span>Edisi eksklusif</span>
          </div>
          <FeaturedEvent mobile href={`/events/${events[0].slug}`} ticketHref={`/events/${events[0].slug}#tickets`} />
        </section>

        <section aria-labelledby="events-title" className={styles.weekly} id="events">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.sectionEyebrow}>Line-up unggulan</p>
              <h2 id="events-title">
                <span className={styles.desktopEventTitle}>Konser Pilihan Pekan Ini</span>
                <span className={styles.mobileEventTitle}>Pilihan Pekan Ini</span>
              </h2>
            </div>
            <a href="#categories">
              <span className={styles.desktopLinkText}>Lihat Semua Konser (48 Jadwal)</span>
              <span className={styles.mobileLinkText}>Lihat Semua</span>
              <Icon name="arrow-right" />
            </a>
          </div>
          <div className={styles.eventGrid}>
            {concerts.map((concert) => (
              <EventCard concert={concert} href={`/events/${concert.slug}`} key={concert.slug} />
            ))}
          </div>
        </section>

        <section aria-labelledby="categories-title" className={styles.categories} id="categories">
          <div className={styles.categoryHeading}>
            <div>
              <p className={styles.sectionEyebrow}>Arsip genre</p>
              <h2 id="categories-title">Eksplorasi Kurasi Musik</h2>
            </div>
            <p>Pilih ritme panggung favorit Anda untuk memfilter ketersediaan tiket konser dan festival terdekat.</p>
          </div>
          <div className={styles.genreGrid}>
            {genres.map((genre) => (
              <a className={styles.genreCard} href="#events" key={genre.name}>
                <span><Icon name={genre.icon} /></span>
                <strong>{genre.name}</strong>
                <small>{genre.count}</small>
              </a>
            ))}
          </div>
        </section>

        <section aria-labelledby="presale-title" className={styles.presale} id="presale">
          <div className={styles.presaleCopy}>
            <p className={styles.presaleBadge}><Icon name="ticket" /> Flash access presale</p>
            <h2 id="presale-title">
              <span className={styles.desktopPresaleTitle}>
                StagePass Presale Club.
                <br />
                <em>Hemat Hingga 30%.</em>
              </span>
              <span className={styles.mobilePresaleTitle}>Diskon s.d 30% Presale</span>
            </h2>
            <p className={styles.presaleDescription}>
              Gunakan kode voucher eksklusif mitra perbankan terverifikasi untuk
              mengamankan kuota tiket baris depan tanpa biaya administrasi
              tersembunyi.
            </p>
            <p className={styles.couponCode}>
              <span>Kode kupon:</span> <strong>STAGEPASS30</strong>
            </p>
          </div>
          <div className={styles.countdownCard}>
            <p>Sisa waktu promo presale</p>
            <div className={styles.countdown}>
              <span><strong>08</strong><small>Jam</small></span>
              <span><strong>42</strong><small>Menit</small></span>
              <span><strong>17</strong><small>Detik</small></span>
            </div>
            <a href="#events">Klaim Promo Tiket</a>
          </div>
          <a className={styles.mobileCoupon} href="#events">
            <span><Icon name="ticket" /> <span>Kupon pengguna<strong>STAGEPASS30</strong></span></span>
            <strong>Klaim kupon</strong>
          </a>
        </section>

        <section className={styles.promoExtras} aria-label="Fitur StagePass">
          <article>
            <p><Icon name="radio" /> Akses cepat navigator</p>
            <h2>Cari Jadwal Lebih Efisien</h2>
            <span>Tekan pintasan <kbd>⌘K</kbd> kapan saja untuk mencari venue, grup musik, atau meninjau barcode tiket secara instan.</span>
            <a href="#search"><span>Buka bilah perintah pencarian...</span><strong>Buka (⌘K)</strong></a>
          </article>
          <article>
            <p><Icon name="mail" /> StagePass secret lineup</p>
            <h2>Warta Rilis Rahasia</h2>
            <span>Jadilah yang pertama mengetahui konfirmasi musisi internasional dan kuota tiket early bird sebelum dibuka ke publik.</span>
            <div className={styles.emailForm}>
              <label className={styles.visuallyHidden} htmlFor="newsletter-email">Alamat email Anda</label>
              <input id="newsletter-email" placeholder="Alamat email Anda..." type="email" />
              <button type="button">Daftar VIP</button>
            </div>
          </article>
        </section>

        <section aria-labelledby="curated-title" className={styles.curated}>
          <div className={styles.mobileSectionHeading}>
            <h2 id="curated-title"><Icon name="radio" /> Kurasi StagePass</h2>
            <span>Edisi Juni</span>
          </div>
          <a className={styles.playlist} href="#events">
            <span className={styles.vinyl} aria-hidden="true"><i /></span>
            <span className={styles.playlistCopy}>
              <strong>Road to GBK<br />Festival 2025</strong>
              <span>Daftar putar 24 trek resmi penampil terpilih</span>
            </span>
            <span className={styles.playButton}><Icon name="play" /></span>
          </a>
        </section>

        <section aria-label="Jaminan StagePass" className={styles.benefits}>
          {benefits.map((benefit) => (
            <article key={benefit.title}>
              <span className={`${styles.benefitIcon} ${styles[benefit.tone]}`}>
                <Icon name={benefit.icon} />
              </span>
              <strong>{benefit.title}</strong>
              <span>{benefit.copy}</span>
            </article>
          ))}
        </section>
      </main>

      <footer className={styles.footer} id="footer">
        <div className={styles.footerMain}>
          <div className={styles.footerBrand}>
            <a href="#top"><span><Icon name="ticket" /></span> STAGEPASS</a>
            <p>Kurasi tiket konser, festival musik independen, dan pertunjukan langsung terkemuka. Tiket fisik dan pas digital bergaransi 100% resmi.</p>
            <strong>Metode pembayaran resmi</strong>
            <div className={styles.paymentMethods}>
              <span>BCA</span><span>Mandiri</span><span>QRIS</span><span>GoPay</span><span>Visa / MC</span>
            </div>
          </div>
          <div className={styles.footerLinks}>
            <h2>Eksplorasi</h2>
            <a href="#events">Jelajahi konser</a>
            <a href="#categories">Festival &amp; Arena</a>
            <a href="#events">Tiket Saya</a>
            <a href="#footer">Bantuan &amp; FAQ</a>
            <a href="#footer">Syarat &amp; Privasi</a>
          </div>
          <div className={styles.footerSignup}>
            <h2>Dapatkan Info Konser Eksklusif</h2>
            <p>Akses pra-penjualan VIP, perilisan line-up musik dan kuota tiket selatan langsung unggulan Anda.</p>
            <div className={styles.footerEmail}>
              <label className={styles.visuallyHidden} htmlFor="footer-email">Masukkan surel Anda</label>
              <input id="footer-email" placeholder="Masukkan surel Anda" type="email" />
              <button type="button">Daftar</button>
            </div>
            <span><Icon name="shield" /> Tiket resmi 100% terjamin &amp; dilindungi enkripsi.</span>
          </div>
        </div>
        <div className={styles.footerBottom}>
          <p>© 2025 StagePass Live Indonesia. Seluruh hak cipta dilindungi.</p>
          <div><a href="#footer">Kebijakan Privasi</a><a href="#footer">Syarat Layanan</a><a href="#footer">Hubungi Kami</a></div>
        </div>
        <div className={styles.mobileFooter}>
          <a href="#top"><span><Icon name="ticket" /></span> STAGEPASS INDONESIA</a>
          <p>Platform kurasi &amp; tiket pertunjukan musik langsung resmi berlisensi. Hak Cipta 2025.</p>
        </div>
      </footer>
    </>
  );
}
