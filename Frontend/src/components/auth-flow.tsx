"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { SiteNavigation } from "@/components/site-navigation";
import Link from "next/link";
import { ApiError, getCurrentUser, login, registerCustomer } from "@/lib/api";
import { useRouter } from "next/navigation";
import styles from "./auth-flow.module.css";

export type AuthMode = "login" | "register" | "forgot-password";

function postAuthDestination() {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next) {
    return "/dashboard";
  }

  try {
    const destination = new URL(next, window.location.origin);
    if (
      destination.origin === window.location.origin &&
      (destination.pathname === "/checkout" || destination.pathname.startsWith("/checkout/"))
    ) {
      return `${destination.pathname}${destination.search}${destination.hash}`;
    }
  } catch {
    return "/dashboard";
  }
  return "/dashboard";
}

const authCopy: Record<AuthMode, { eyebrow: string; title: string; copy: string; button: string }> = {
  login: {
    eyebrow: "SELAMAT DATANG KEMBALI",
    title: "Lanjutkan cerita musikmu.",
    copy: "Masuk untuk melihat tiket, menyimpan acara, dan menerima kabar terbaru dari panggung favoritmu.",
    button: "Masuk ke akun",
  },
  register: {
    eyebrow: "BUAT AKUN STAGEPASS",
    title: "Lebih dekat ke panggung.",
    copy: "Simpan acara favorit dan kelola tiketmu dalam satu tempat yang aman.",
    button: "Buat akun",
  },
  "forgot-password": {
    eyebrow: "BANTUAN AKUN",
    title: "Atur ulang kata sandi.",
    copy: "Pemulihan kata sandi belum tersedia. Silakan hubungi tim StagePass untuk bantuan.",
    button: "Kirim petunjuk",
  },
};

export function AuthFlow({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitting = useRef(false);
  const copy = authCopy[mode];
  const isRegister = mode === "register";
  const isForgotPassword = mode === "forgot-password";

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then(() => {
        if (active) {
          router.replace(postAuthDestination());
        }
      })
      .catch((error: unknown) => {
        if (
          active &&
          (!(error instanceof ApiError) || error.status !== 401)
        ) {
          setNotice("Tidak dapat memeriksa sesi akun. Pastikan layanan StagePass tersedia.");
        }
      });

    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || isForgotPassword) {
      return;
    }

    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const errors: Record<string, string> = {};

    if (isRegister && (name.length < 1 || name.length > 120 || /[\u0000-\u001f\u007f]/.test(name))) {
      errors.name = "Nama wajib diisi dan maksimal 120 karakter.";
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = "Masukkan alamat email yang valid.";
    }
    const passwordBytes = new TextEncoder().encode(password).length;
    if (passwordBytes < 8 || passwordBytes > 72) {
      errors.password = "Kata sandi harus berukuran 8–72 byte UTF-8.";
    }
    if (isRegister && password !== String(formData.get("confirmPassword") ?? "")) {
      errors.confirmPassword = "Konfirmasi kata sandi tidak cocok.";
    }
    if (isRegister && formData.get("terms") !== "on") {
      errors.terms = "Persetujuan syarat dan kebijakan wajib dicentang.";
    }

    setFieldErrors(errors);
    setNotice("");
    setSuccessMessage("");
    if (Object.keys(errors).length > 0) {
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);
    try {
      if (isRegister) {
        await registerCustomer({ name, email, password });
      } else {
        await login({ email, password });
      }
      if (isRegister) {
        setSuccessMessage("Akun berhasil dibuat. Mengalihkan...");
        await new Promise((resolve) => window.setTimeout(resolve, 700));
      }
      router.replace(postAuthDestination());
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && isRegister) {
        setNotice("Email ini sudah terdaftar. Silakan masuk dengan akunmu.");
      } else if (error instanceof ApiError && error.status === 401) {
        setNotice("Email atau kata sandi tidak sesuai.");
      } else if (error instanceof ApiError) {
        setNotice(error.message);
      } else {
        setNotice("Tidak dapat menghubungi layanan StagePass. Periksa koneksi lalu coba lagi.");
      }
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <SiteNavigation section="auth" />
      <main className={styles.main}>
        <section aria-label={copy.eyebrow} className={styles.authLayout}>
          <div className={styles.formPanel}>
            <Link className={styles.backLink} href="/">
              <Icon name="arrow-right" /> Kembali ke beranda
            </Link>
            <div className={styles.formHeading}>
              <p className={styles.eyebrow}><span /> {copy.eyebrow}</p>
              <h1>{copy.title}</h1>
              <p>{copy.copy}</p>
            </div>

            <form aria-busy={isSubmitting} className={styles.form} noValidate onSubmit={handleSubmit}>
              {isRegister && (
                <label>
                  Nama lengkap
                  <input
                    aria-describedby={fieldErrors.name ? "name-error" : undefined}
                    aria-invalid={Boolean(fieldErrors.name)}
                    autoComplete="name"
                    maxLength={120}
                    name="name"
                    placeholder="Nama sesuai identitas"
                  />
                  {fieldErrors.name && <span className={styles.fieldError} id="name-error">{fieldErrors.name}</span>}
                </label>
              )}
              <label>
                Email
                <input
                  aria-describedby={fieldErrors.email ? "email-error" : undefined}
                  aria-invalid={Boolean(fieldErrors.email)}
                  autoComplete="email"
                  maxLength={254}
                  name="email"
                  placeholder="nama@email.com"
                  type="email"
                />
                {fieldErrors.email && <span className={styles.fieldError} id="email-error">{fieldErrors.email}</span>}
              </label>
              {!isForgotPassword && (
                <label>
                  Kata sandi
                  <input
                    aria-describedby={fieldErrors.password ? "password-error" : undefined}
                    aria-invalid={Boolean(fieldErrors.password)}
                    autoComplete={isRegister ? "new-password" : "current-password"}
                    minLength={8}
                    name="password"
                    placeholder="Minimal 8 karakter"
                    type="password"
                  />
                  {fieldErrors.password && <span className={styles.fieldError} id="password-error">{fieldErrors.password}</span>}
                </label>
              )}
              {isRegister && (
                <label>
                  Konfirmasi kata sandi
                  <input
                    aria-describedby={fieldErrors.confirmPassword ? "confirm-password-error" : undefined}
                    aria-invalid={Boolean(fieldErrors.confirmPassword)}
                    autoComplete="new-password"
                    name="confirmPassword"
                    placeholder="Ulangi kata sandi"
                    type="password"
                  />
                  {fieldErrors.confirmPassword && <span className={styles.fieldError} id="confirm-password-error">{fieldErrors.confirmPassword}</span>}
                </label>
              )}
              {isRegister && (
                <div>
                  <label className={styles.terms}>
                    <input aria-invalid={Boolean(fieldErrors.terms)} name="terms" type="checkbox" />
                    <span>Saya menyetujui <Link href="/#footer">Syarat Layanan</Link> dan Kebijakan Privasi StagePass.</span>
                  </label>
                  {fieldErrors.terms && <span className={styles.fieldError} id="terms-error">{fieldErrors.terms}</span>}
                </div>
              )}
              {mode === "login" && (
                <div className={styles.formOptions}>
                  <label><input aria-label="Ingat saya" name="remember" type="checkbox" /> Ingat saya</label>
                  <Link href="/auth/forgot-password">Lupa kata sandi?</Link>
                </div>
              )}
              {notice && <p className={styles.notice} role="alert">{notice}</p>}
              {successMessage && <p className={styles.notice} role="status">{successMessage}</p>}
              {isForgotPassword && <p className={styles.notice} role="status">Layanan pemulihan kata sandi belum tersedia.</p>}
              <button className={styles.submitButton} disabled={isSubmitting || isForgotPassword} type="submit">
                {isSubmitting ? "Memproses..." : copy.button}<Icon name="arrow-right" />
              </button>
            </form>

            <p className={styles.switchMode}>
              {isForgotPassword ? (
                <>Ingat kata sandi? <Link href="/auth/login">Kembali masuk</Link></>
              ) : isRegister ? (
                <>Sudah punya akun? <Link href="/auth/login">Masuk di sini</Link></>
              ) : (
                <>Belum punya akun? <Link href="/auth/register">Daftar gratis</Link></>
              )}
            </p>
            <div className={styles.secureNote}><Icon name="shield" /> Akun dan tiketmu layak terlindungi.</div>
          </div>

          <aside aria-label="Keuntungan akun StagePass" className={styles.visualPanel}>
            <div className={styles.visualOrbits}><i /><i /><i /></div>
            <div className={styles.visualTopline}><span>STAGEPASS MEMBER</span><Icon name="ticket" /></div>
            <div className={styles.visualCopy}>
              <p>SEMUA PANGGUNG, SATU AKUN</p>
              <h2>Musik lebih dekat. Momen lebih berarti.</h2>
              <span>Temukan acara, simpan tiket, dan nikmati setiap pertunjukan bersama StagePass.</span>
            </div>
            <div className={styles.visualPerks}>
              <span><Icon name="ticket" /> Tiket digital dalam satu tempat</span>
              <span><Icon name="bell" /> Info presale pilihanmu</span>
              <span><Icon name="shield" /> Pembelian terverifikasi</span>
            </div>
          </aside>
        </section>
      </main>
    </>
  );
}
