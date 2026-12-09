"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import { EventArtworkPhoto } from "@/components/event-card";
import { TicketQr } from "@/components/ticket-qr";
import { SiteNavigation } from "@/components/site-navigation";
import { ApiError, getCurrentUser, getOrderHistory, logout, type ApiOrder, type AuthUser } from "@/lib/api";
import { formatRupiah, getEventArtworkTheme } from "@/lib/events";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./page.module.css";

type DashboardState = "loading" | "ready" | "error" | "forbidden";

function displayOrderReference(id: number | string) {
  return `SP-${String(id).padStart(6, "0")}`;
}

function formatEventDate(value?: string, includeTime = false) {
  if (!value) {
    return "Jadwal belum tersedia";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Jadwal belum tersedia";
  }
  const options: Intl.DateTimeFormatOptions = includeTime
    ? { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }
    : { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" };
  const formatted = new Intl.DateTimeFormat("id-ID", options).format(date);
  return includeTime ? `${formatted} WIB` : formatted;
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [orders, setOrders] = useState<ApiOrder[]>([]);
  const [ordersState, setOrdersState] = useState<"loading" | "ready" | "error">("loading");
  const [ordersMessage, setOrdersMessage] = useState("");
  const [state, setState] = useState<DashboardState>("loading");
  const [message, setMessage] = useState("");
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then(({ user: currentUser }) => {
        if (!active) {
          return;
        }
        if (currentUser.role !== "CUSTOMER") {
          setUser(currentUser);
          setState("forbidden");
          return;
        }
        setUser(currentUser);
        setState("ready");
        void getOrderHistory()
          .then(({ orders: currentOrders }) => {
            if (active) {
              setOrders(currentOrders);
              setOrdersState("ready");
            }
          })
          .catch(() => {
            if (active) {
              setOrdersMessage("Tidak dapat memuat riwayat pesanan. Periksa koneksi lalu coba lagi.");
              setOrdersState("error");
            }
          });
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }
        if (error instanceof ApiError && error.status === 401) {
          router.replace("/auth/login");
          return;
        }
        setMessage("Tidak dapat memuat akun. Periksa koneksi lalu coba lagi.");
        setState("error");
      });

    return () => {
      active = false;
    };
  }, [attempt, router]);

  async function handleLogout() {
    if (isLoggingOut) {
      return;
    }
    setIsLoggingOut(true);
    setMessage("");
    try {
      await logout();
      router.replace("/auth/login");
    } catch {
      setMessage("Keluar gagal. Periksa koneksi lalu coba lagi.");
      setIsLoggingOut(false);
    }
  }

  return (
    <>
      <SiteNavigation section="dashboard" />
      {state === "loading" && (
        <main className={styles.main}>
          <p className={styles.dashboardStatus} role="status">Memeriksa sesi akun...</p>
        </main>
      )}
      {state === "error" && (
        <main className={styles.main}>
          <p className={styles.dashboardError} role="alert">{message}</p>
          <button
            className={styles.profileButton}
            onClick={() => {
              setMessage("");
              setState("loading");
              setOrdersState("loading");
              setOrdersMessage("");
              setAttempt((value) => value + 1);
            }}
            type="button"
          >
            Coba lagi
          </button>
        </main>
      )}
      {state === "forbidden" && (
        <main className={styles.main}>
          <p className={styles.dashboardError} role="alert">
            Dashboard ini hanya tersedia untuk akun customer.
          </p>
          <button className={styles.profileButton} disabled={isLoggingOut} onClick={handleLogout} type="button">
            {isLoggingOut ? "Keluar..." : "Keluar"}
          </button>
        </main>
      )}
      {state === "ready" && user && (
        <main className={styles.main}>
          <div className={styles.breadcrumbs}><Link href="/">Beranda</Link><span>/</span><span>Dashboard</span></div>

          <section aria-labelledby="welcome-title" className={styles.welcome}>
            <div>
              <p className={styles.eyebrow}>RUANG PERSONAL STAGEPASS</p>
              <h1 id="welcome-title">Senang melihatmu, <em>{user.name}.</em></h1>
              <p>Informasi akunmu tersimpan aman di StagePass.</p>
            </div>
            <Link className={styles.exploreButton} href="/explore">Cari acara baru <Icon name="arrow-right" /></Link>
          </section>

          <div className={styles.dashboardGrid}>
            <section aria-labelledby="tickets" className={styles.ticketSection} id="activity">
              <div className={styles.sectionHeading}>
                <div><p className={styles.eyebrow}>AKTIVITAS AKUN</p><h2 id="tickets">Tiket dan pesanan</h2></div>
              </div>
              {ordersState === "loading" && <p className={styles.dashboardStatus} role="status">Memuat riwayat pesanan...</p>}
              {ordersState === "error" && (
                <div className={styles.emptyState} role="alert">
                  <p>{ordersMessage}</p>
                  <button
                    className={styles.profileButton}
                    onClick={() => {
                      setOrdersState("loading");
                      setOrdersMessage("");
                      setAttempt((value) => value + 1);
                    }}
                    type="button"
                  >
                    Coba lagi
                  </button>
                </div>
              )}
              {ordersState === "ready" && orders.length === 0 && (
                <div className={styles.emptyState}>
                  <Icon name="ticket" />
                  <p>Belum ada pesanan atau tiket pada akun ini.</p>
                </div>
              )}
              {ordersState === "ready" && orders.length > 0 && (
                <div className={styles.ticketList}>
                  {orders.map((order) => {
                    const eventTitles = [...new Set(order.items.map((item) => item.eventTitle))];
                    const primaryItem = order.items[0];
                    const isPaid = order.status.toUpperCase() === "PAID";
                    const detailsHref = `/checkout/${isPaid ? "result" : "payment"}?orderId=${encodeURIComponent(String(order.id))}`;
                    const eventCategories = [...new Set(order.items.map((item) => item.category))];
                    const firstTicket = order.tickets[0];
                    const firstTicketCode = firstTicket?.ticketCode;
                    const ticketTheme = getEventArtworkTheme(primaryItem?.eventCategory ?? "");

                    return (
                      <article className={styles.ticketCard} key={order.id}>
                        <div className={`${styles.ticketArt} ${styles[ticketTheme]}`}>
                          <EventArtworkPhoto
                            alt={`Foto ilustrasi ${primaryItem?.eventCategory ?? "acara musik"}`}
                            category={primaryItem?.eventCategory ?? ""}
                            className={styles.ticketPhoto}
                            sizes="(max-width: 820px) 100vw, 40vw"
                            title={primaryItem?.eventTitle ?? ""}
                          />
                          <div className={styles.artMasthead}>
                            <strong>STAGEPASS</strong>
                            <span>FOTO ILUSTRASI</span>
                          </div>
                          <div className={styles.artTitle}>
                            <span>{primaryItem?.eventCategory ?? "EVENT TICKET"}</span>
                            <strong>{primaryItem?.eventTitle ?? "Pesanan StagePass"}</strong>
                          </div>
                          <div className={styles.artFooter}>
                            <span>{formatEventDate(primaryItem?.startsAt)}</span>
                            <span>{primaryItem?.city ?? "INDONESIA"}</span>
                          </div>
                        </div>
                        <div className={styles.ticketInfo}>
                          <div className={styles.ticketInfoHeader}>
                            <span>YOUR DIGITAL PASS</span>
                            <strong className={`${styles.orderStatus} ${styles[order.status.toLowerCase()]}`}>
                              {order.status}
                            </strong>
                          </div>
                          <h3>{eventTitles.join(" · ") || "Pesanan StagePass"}</h3>
                          {eventTitles.length > 1 && (
                            <p className={styles.additionalEvents}>
                              {eventTitles.length - 1} acara lain dalam pesanan ini
                            </p>
                          )}
                          <div className={styles.ticketFacts}>
                            <div>
                              <span>TANGGAL &amp; WAKTU</span>
                              <strong>{formatEventDate(primaryItem?.startsAt, true)}</strong>
                            </div>
                            <div>
                              <span>VENUE</span>
                              <strong>
                                {[primaryItem?.venue, primaryItem?.city].filter(Boolean).join(", ") || "Lokasi belum tersedia"}
                              </strong>
                            </div>
                            <div>
                              <span>KATEGORI TIKET</span>
                              <strong>{eventCategories.join(", ") || "Belum tersedia"}</strong>
                            </div>
                            <div>
                              <span>NOMOR KURSI</span>
                              <strong>
                                {firstTicket?.seatLabel
                                  ? `${firstTicket.seatBlock} · Baris ${firstTicket.seatRow} · No. ${firstTicket.seatNumber}`
                                  : firstTicket?.seatingType === "NUMBERED"
                                    ? "Kursi dilepas setelah refund disetujui"
                                    : "Berdiri"}
                              </strong>
                            </div>
                            <div>
                              <span>PEMILIK</span>
                              <strong>{user.name}</strong>
                            </div>
                          </div>
                          {isPaid && firstTicket && ["ACTIVE", "CHECKED_IN"].includes(firstTicket.status) && (
                            <TicketQr compact ticketCode={firstTicket.ticketCode} />
                          )}
                          <div className={styles.ticketCode}>
                            <div>
                              <span>KODE TIKET</span>
                              <strong>{firstTicketCode ?? "Terbit setelah pembayaran"}</strong>
                            </div>
                            {order.tickets.length > 1 && <small>+{order.tickets.length - 1} tiket</small>}
                          </div>
                          <div className={styles.ticketActions}>
                            <div className={styles.orderReference}>
                              <span>ORDER REFERENCE</span>
                              <code>{displayOrderReference(order.id)}</code>
                            </div>
                            <Link href={detailsHref}>
                              {isPaid ? "Buka tiket" : "Buka pesanan"} <Icon name="arrow-right" />
                            </Link>
                          </div>
                          <p className={styles.ticketTotal}>Total pesanan · {formatRupiah(Number(order.total))}</p>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            <aside className={styles.profileColumn}>
              <section aria-labelledby="profile-title" className={styles.profileCard}>
                <div className={styles.profileTop}>
                  <span aria-hidden="true" className={styles.avatar}>{user.name.trim().charAt(0).toUpperCase()}</span>
                  <span className={styles.memberBadge}><Icon name="sparkle" /> CUSTOMER</span>
                </div>
                <p className={styles.eyebrow}>PROFIL PENGGUNA</p>
                <h2 id="profile-title">{user.name}</h2>
                <p className={styles.email}>{user.email}</p>
                <div className={styles.profileDivider} />
                <div className={styles.profileDetail}><span>Jenis akun</span><strong>Customer</strong></div>
                <button
                  className={styles.profileButton}
                  disabled={isLoggingOut}
                  onClick={handleLogout}
                  type="button"
                >
                  {isLoggingOut ? "Keluar..." : "Keluar dari akun"} <Icon name="arrow-right" />
                </button>
                {message && <p className={styles.dashboardError} role="alert">{message}</p>}
              </section>
            </aside>
          </div>
        </main>
      )}
    </>
  );
}
