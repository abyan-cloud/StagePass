"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import { SiteNavigation } from "@/components/site-navigation";
import { ApiError, getCurrentUser, logout, type AuthUser } from "@/lib/api";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./page.module.css";

type DashboardState = "loading" | "ready" | "error" | "forbidden";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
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
            <section aria-labelledby="activity-title" className={styles.ticketSection}>
              <div className={styles.sectionHeading}>
                <div><p className={styles.eyebrow}>AKTIVITAS AKUN</p><h2 id="activity-title">Tiket dan pesanan</h2></div>
              </div>
              <div className={styles.emptyState}>
                <Icon name="ticket" />
                <p>Informasi tiket dan pesanan belum tersedia di dashboard.</p>
              </div>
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
