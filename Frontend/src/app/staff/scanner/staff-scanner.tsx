"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { SiteNavigation } from "@/components/site-navigation";
import {
  ApiError,
  checkInTicket,
  getCurrentUser,
  type AuthUser,
  type CheckInResult,
} from "@/lib/api";
import styles from "./staff-scanner.module.css";

interface BarcodeResult {
  rawValue: string;
}

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<BarcodeResult[]>;
}

type BarcodeDetectorConstructor = new (options: { formats: string[] }) => BarcodeDetectorLike;

type ScanOutcome = {
  status: "VALID" | "ALREADY_USED" | "INVALID" | "ERROR";
  message: string;
  checkIn?: CheckInResult;
};

function formatCheckInDate(value: string | null) {
  if (!value) return "Waktu check-in tidak tersedia";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Waktu check-in tidak tersedia";
  return `${new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date)} WIB`;
}

export default function StaffScanner() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessState, setAccessState] = useState<"loading" | "ready" | "forbidden" | "error">("loading");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [ticketCode, setTicketCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<ScanOutcome | null>(null);
  const busyRef = useRef(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const submitTicketCode = useCallback(async (value: string) => {
    const normalizedCode = value.trim();
    if (busyRef.current || !normalizedCode) return;
    busyRef.current = true;
    setBusy(true);
    setOutcome(null);
    setCameraError("");
    try {
      const { checkIn } = await checkInTicket(normalizedCode);
      setOutcome({
        status: checkIn.status,
        message: checkIn.status === "VALID"
          ? "Tiket valid. Check-in berhasil dicatat."
          : checkIn.status === "ALREADY_USED"
            ? "Tiket ini sudah pernah digunakan."
            : "Tiket tidak valid atau sudah tidak aktif.",
        checkIn,
      });
      setTicketCode("");
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace(`/auth/login?next=${encodeURIComponent("/staff/scanner")}`);
        return;
      }
      if (error instanceof ApiError && error.status === 403) {
        setOutcome({
          status: "INVALID",
          message: error.code === "EVENT_ASSIGNMENT_REQUIRED"
            ? "Tiket ini bukan untuk acara yang ditugaskan kepada petugas ini."
            : "Akun ini tidak memiliki akses check-in.",
        });
      } else if (error instanceof ApiError && [400, 404, 409].includes(error.status)) {
        setOutcome({ status: "INVALID", message: "Kode tiket tidak ditemukan atau tidak valid." });
      } else {
        setOutcome({
          status: "ERROR",
          message: "Check-in belum dapat diproses. Periksa koneksi lalu coba lagi.",
        });
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then(({ user: currentUser }) => {
        if (!active) return;
        if (currentUser.role !== "STAFF" && currentUser.role !== "ADMIN") {
          setAccessState("forbidden");
          return;
        }
        setUser(currentUser);
        setAccessState("ready");
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) {
          router.replace(`/auth/login?next=${encodeURIComponent("/staff/scanner")}`);
          return;
        }
        setAccessState("error");
      });

    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!cameraActive) return;
    let active = true;
    let stream: MediaStream | null = null;
    let timer: number | null = null;
    const video = videoRef.current;

    async function startCamera() {
      const Detector = (window as Window & {
        BarcodeDetector?: BarcodeDetectorConstructor;
      }).BarcodeDetector;
      if (!Detector) {
        setCameraError("Browser ini belum mendukung pemindaian QR kamera. Masukkan kode tiket secara manual.");
        setCameraActive(false);
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Kamera tidak tersedia. Masukkan kode tiket secara manual.");
        setCameraActive(false);
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" } },
        });
        if (!active || !video) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        video.srcObject = stream;
        await video.play();
        const detector = new Detector({ formats: ["qr_code"] });

        async function scanFrame() {
          if (!active || !video) return;
          try {
            const results = await detector.detect(video);
            const code = results.find((result) => result.rawValue.trim())?.rawValue;
            if (code) {
              active = false;
              setTicketCode(code.trim());
              setCameraActive(false);
              void submitTicketCode(code);
              return;
            }
          } catch {
            setCameraError("QR belum terbaca. Atur posisi kamera atau gunakan input manual.");
          }
          if (active) timer = window.setTimeout(() => void scanFrame(), 350);
        }

        void scanFrame();
      } catch {
        setCameraError("Kamera tidak dapat dibuka. Izinkan akses kamera atau masukkan kode secara manual.");
        setCameraActive(false);
      }
    }

    void startCamera();
    return () => {
      active = false;
      if (timer !== null) window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      if (video) video.srcObject = null;
    };
  }, [cameraActive, submitTicketCode]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitTicketCode(ticketCode);
  }

  function clearOutcome() {
    setOutcome(null);
    setTicketCode("");
  }

  return (
    <>
      <SiteNavigation section="dashboard" />
      <main className={styles.main}>
        <div className={styles.breadcrumbs}>
          <Link href="/">Beranda</Link><span>/</span><span>Scanner check-in</span>
        </div>
        <header className={styles.heading}>
          <span className={styles.eyebrow}>STAGEPASS · EVENT CREW</span>
          <h1>Scanner check-in</h1>
          <p>Scan QR atau masukkan kode tiket. Validasi dan pencatatan dilakukan oleh server.</p>
        </header>

        {accessState === "loading" && <p className={styles.notice} role="status">Memeriksa akses petugas…</p>}
        {accessState === "error" && (
          <p className={styles.error} role="alert">Akun tidak dapat diverifikasi. Muat ulang halaman untuk mencoba kembali.</p>
        )}
        {accessState === "forbidden" && (
          <section className={styles.panel} role="alert">
            <div className={styles.resultIcon}>×</div>
            <h2>Akses petugas diperlukan</h2>
            <p>Scanner hanya tersedia untuk akun STAFF atau ADMIN.</p>
            <Link href="/dashboard">Kembali</Link>
          </section>
        )}
        {accessState === "ready" && user && (
          <section className={styles.panel}>
            <div className={styles.staffBadge}>
              <span>Petugas aktif</span>
              <strong>{user.name} · {user.role}</strong>
            </div>
            <div className={styles.cameraPanel}>
              {cameraActive
                ? <video className={styles.video} ref={videoRef} muted playsInline aria-label="Kamera scanner QR" />
                : <div className={styles.cameraPlaceholder}>
                    <span aria-hidden="true">▦</span>
                    <strong>Kamera scanner</strong>
                    <p>Gunakan kamera belakang dan arahkan ke QR tiket.</p>
                  </div>}
              <button
                className={styles.secondaryButton}
                disabled={busy}
                onClick={() => {
                  setCameraError("");
                  setCameraActive((active) => !active);
                }}
                type="button"
              >
                {cameraActive ? "Matikan kamera" : "Nyalakan kamera"}
              </button>
              {cameraError && <p className={styles.cameraError} role="status">{cameraError}</p>}
            </div>

            <div className={styles.divider}><span>atau masukkan kode manual</span></div>
            <form className={styles.codeForm} onSubmit={handleSubmit}>
              <label htmlFor="ticket-code">Kode tiket</label>
              <input
                autoCapitalize="characters"
                autoComplete="off"
                id="ticket-code"
                inputMode="text"
                maxLength={40}
                onChange={(event) => setTicketCode(event.target.value)}
                placeholder="SP-8BB39055C4AB46"
                spellCheck={false}
                value={ticketCode}
              />
              <button className={styles.primaryButton} disabled={busy || !ticketCode.trim()} type="submit">
                {busy ? "Memeriksa tiket…" : "Validasi & check-in"}
              </button>
            </form>

            {outcome && (
              <section
                aria-live="polite"
                className={`${styles.result} ${styles[`result${outcome.status}`]}`}
                role="status"
              >
                <div className={styles.resultHeading}>
                  <span className={styles.resultIcon} aria-hidden="true">
                    {outcome.status === "VALID" ? "✓" : outcome.status === "ALREADY_USED" ? "↻" : "×"}
                  </span>
                  <div>
                    <strong>
                      {outcome.status === "VALID"
                        ? "VALID"
                        : outcome.status === "ALREADY_USED"
                          ? "SUDAH DIPAKAI"
                          : outcome.status === "ERROR" ? "GAGAL MEMERIKSA" : "TIDAK VALID"}
                    </strong>
                    <p>{outcome.message}</p>
                  </div>
                </div>
                {outcome.checkIn && (
                  <dl className={styles.resultDetails}>
                    <div><dt>Acara</dt><dd>{outcome.checkIn.eventName}</dd></div>
                    <div><dt>Kategori</dt><dd>{outcome.checkIn.category}</dd></div>
                    <div><dt>Pemilik</dt><dd>{outcome.checkIn.ownerName}</dd></div>
                    <div>
                      <dt>Kursi</dt>
                      <dd>
                        {outcome.checkIn.seat?.label
                          ?? (outcome.checkIn.seatingType === "NUMBERED"
                            ? "Nomor kursi tidak tersedia"
                            : "Berdiri")}
                      </dd>
                    </div>
                    {outcome.checkIn.status === "ALREADY_USED" && (
                      <div><dt>Check-in</dt><dd>{formatCheckInDate(outcome.checkIn.checkedInAt)}</dd></div>
                    )}
                  </dl>
                )}
              </section>
            )}
            <button className={styles.clearButton} onClick={clearOutcome} type="button">
              Bersihkan hasil
            </button>
          </section>
        )}
      </main>
    </>
  );
}
