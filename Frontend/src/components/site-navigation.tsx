 "use client";

import { Icon } from "@/components/icon";
import { GlobalSearch } from "@/components/global-search";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./site-navigation.module.css";

const primaryLinks = [
  { label: "Beranda", href: "/" },
  { label: "Jelajahi", href: "/explore" },
  { label: "Festival & Arena", href: "/explore?category=Festival#events" },
  { label: "Tiket Saya", href: "/dashboard#tickets" },
];

const mobileLinks = [
  { label: "Beranda", href: "/", icon: "home" as const },
  { label: "Jelajahi", href: "/explore", icon: "compass" as const },
  { label: "Tiket", href: "/dashboard#tickets", icon: "ticket" as const },
  { label: "Aktivitas", href: "/dashboard#activity", icon: "activity" as const },
  { label: "Profil", href: "/dashboard", icon: "user" as const },
];

function BrandMark() {
  return (
    <span className={styles.brandMark} aria-hidden="true">
      <Icon name="ticket" />
    </span>
  );
}

export function SiteNavigation({
  section = "home",
}: {
  section?: "home" | "explore" | "dashboard" | "auth";
}) {
  const pathname = usePathname();

  function isCurrentLink(href: string) {
    const path = href.split("?")[0].split("#")[0];
    if (path === "/") return pathname === "/";
    if (path === "/explore") return pathname === "/explore" && section === "explore";
    if (path === "/dashboard") return pathname === "/dashboard";
    if (path === "/auth/login") return pathname.startsWith("/auth");
    return false;
  }

  return (
    <>
      <header className={styles.header} id="top">
        <div className={styles.desktopBar}>
          <Link aria-label="StagePass beranda" className={styles.desktopBrand} href="/">
            <BrandMark />
            <span>StagePass<span className={styles.brandDot}>•</span></span>
          </Link>

          <nav aria-label="Navigasi utama" className={styles.desktopLinks}>
            {primaryLinks.map((link) => (
              <Link
                aria-current={isCurrentLink(link.href) ? "page" : undefined}
                className={isCurrentLink(link.href) ? styles.currentLink : undefined}
                href={link.href}
                key={link.label}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className={styles.desktopActions}>
            <GlobalSearch />
            <button aria-label="Notifikasi" className={styles.iconButton} type="button">
              <Icon name="bell" />
            </button>
            <Link aria-label="Profil" className={styles.avatar} href="/auth/login">
              <Icon name="user" />
            </Link>
          </div>
        </div>

        <div className={styles.mobileBar}>
          <Link aria-label="StagePass beranda" className={styles.mobileBrand} href="/">
            <BrandMark />
            <span>STAGEPASS</span>
          </Link>
          <div className={styles.mobileActions}>
            <GlobalSearch mobile />
            <button aria-label="Notifikasi" className={styles.mobileIcon} type="button">
              <Icon name="bell" />
            </button>
            <Link aria-label="Profil" className={styles.mobileProfile} href="/auth/login">
              <Icon name="user" />
            </Link>
          </div>
        </div>
      </header>

      <nav aria-label="Navigasi mobile" className={styles.mobileNav}>
        {mobileLinks.map((link) => (
          <Link
            aria-current={isCurrentLink(link.href) ? "page" : undefined}
            className={isCurrentLink(link.href) ? styles.mobileNavCurrent : undefined}
            href={link.href}
            key={link.label}
          >
            <Icon name={link.icon} />
            <span>{link.label}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
