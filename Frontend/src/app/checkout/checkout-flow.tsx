"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { SiteNavigation } from "@/components/site-navigation";
import {
  ApiError,
  createOrder,
  getCurrentUser,
  getEvent,
  getOrder,
  simulatePayment,
  type ApiEvent,
  type ApiOrder,
  type AuthUser,
} from "@/lib/api";
import styles from "./checkout.module.css";

type CheckoutMode = "checkout" | "payment" | "result";
type Selection = { ticketCategoryId: number; quantity: number };
type ViewState = "loading" | "ready" | "invalid" | "error";

function parseSelection(raw: string): Selection[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > 5) {
      return [];
    }

    const selections = parsed.map((item): Selection | null => {
      if (typeof item !== "object" || item === null) return null;
      const { ticketCategoryId, quantity } = item as Record<string, unknown>;
      if (
        typeof ticketCategoryId !== "number" ||
        !Number.isSafeInteger(ticketCategoryId) ||
        ticketCategoryId < 1 ||
        typeof quantity !== "number" ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 10
      ) {
        return null;
      }
      return { ticketCategoryId, quantity };
    });

    if (selections.some((item) => item === null)) return [];
    const result = selections as Selection[];
    return new Set(result.map((item) => item.ticketCategoryId)).size === result.length
      ? result
      : [];
  } catch {
    return [];
  }
}

function money(value: number | string, currency = "IDR") {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function getErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Sesi berakhir. Silakan masuk kembali.";
    if (error.status === 403) return "Akun ini tidak memiliki akses ke pesanan.";
    if (error.status === 409) return "Stok atau status pesanan berubah. Muat ulang dan periksa kembali.";
    return error.message;
  }
  return "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.";
}

function expired(order: ApiOrder) {
  return order.status.toUpperCase() === "EXPIRED" ||
    (order.expiresAt !== null && Date.parse(order.expiresAt) <= Date.now());
}

export default function CheckoutFlow({
  mode,
  eventSlug = "",
  itemsParam = "",
  orderId = "",
}: {
  mode: CheckoutMode;
  eventSlug?: string;
  itemsParam?: string;
  orderId?: string;
}) {
  const router = useRouter();
  const selections = useMemo(() => parseSelection(itemsParam), [itemsParam]);
  const validCheckout = mode !== "checkout" || (
    /^[a-z0-9][a-z0-9-]*$/i.test(eventSlug) && selections.length > 0
  );
  const validOrder = mode === "checkout" || /^[1-9]\d{0,19}$/.test(orderId);
  const [viewState, setViewState] = useState<ViewState>(
    validCheckout && validOrder ? "loading" : "invalid",
  );
  const [message, setMessage] = useState(
    validCheckout && validOrder ? "" : "Informasi tiket atau pesanan tidak valid.",
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [event, setEvent] = useState<ApiEvent | null>(null);
  const [order, setOrder] = useState<ApiOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    if (!validCheckout || !validOrder) return;
    let active = true;
    const returnPath = mode === "checkout"
      ? `/checkout?event=${encodeURIComponent(eventSlug)}&items=${encodeURIComponent(itemsParam)}`
      : `/checkout/${mode}?orderId=${encodeURIComponent(orderId)}`;

    async function loadCheckoutData() {
      try {
        const { user: currentUser } = await getCurrentUser();
        if (!active) return;
        if (currentUser.role !== "CUSTOMER") {
          setViewState("error");
          setMessage("Checkout hanya tersedia untuk akun pelanggan.");
          return null;
        }
        setUser(currentUser);
        if (mode === "checkout") {
          const { event: currentEvent } = await getEvent(eventSlug);
          if (active) setEvent(currentEvent);
        } else {
          const { order: currentOrder } = await getOrder(orderId);
          if (active) setOrder(currentOrder);
        }
        if (active) setViewState("ready");
      } catch (error: unknown) {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) {
          router.replace(`/auth/login?next=${encodeURIComponent(returnPath)}`);
          return;
        }
        setMessage(getErrorMessage(error));
        setViewState("error");
      }
    }

    void loadCheckoutData();

    return () => {
      active = false;
    };
  }, [eventSlug, itemsParam, mode, orderId, router, validCheckout, validOrder]);

  const chosenTickets = useMemo(() => {
    const categories = event?.ticketCategories ?? [];
    return selections.map((selection) => {
      const category = categories.find(
        (ticket) => Number(ticket.id) === selection.ticketCategoryId,
      );
      return category ? { ...category, quantity: selection.quantity } : null;
    });
  }, [event, selections]);

  const selectionProblem = chosenTickets.some((ticket) => {
    if (!ticket) return true;
    const available = Number(ticket.available_quantity);
    const maximum = Number(ticket.max_per_order);
    return ticket.quantity > available || ticket.quantity > maximum;
  });

  async function handleCreateOrder() {
    if (busyRef.current || !event || selectionProblem) return;
    busyRef.current = true;
    setBusy(true);
    setMessage("");
    try {
      const { order: newOrder } = await createOrder(selections);
      router.push(`/checkout/payment?orderId=${encodeURIComponent(String(newOrder.orderId))}`);
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function handleSimulatedPayment() {
    if (busyRef.current || !order || expired(order) || order.status.toUpperCase() !== "PENDING") return;
    busyRef.current = true;
    setBusy(true);
    setMessage("");
    try {
      await simulatePayment(orderId);
      router.push(`/checkout/result?orderId=${encodeURIComponent(orderId)}`);
    } catch (error) {
      setMessage(getErrorMessage(error));
      try {
        const { order: refreshedOrder } = await getOrder(orderId);
        setOrder(refreshedOrder);
      } catch {
        setViewState("error");
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const totalQuantity = selections.reduce((sum, item) => sum + item.quantity, 0);
  const selectionTotal = chosenTickets.reduce(
    (sum, ticket) => sum + (ticket ? Number(ticket.price) * ticket.quantity : 0),
    0,
  );

  return (
    <main className={styles.page}>
      <SiteNavigation section="explore" />
      <div className={styles.container}>
        <Link className={styles.backLink} href={event ? `/events/${event.slug}` : "/explore"}>
          ← Kembali
        </Link>
        <header className={styles.heading}>
          <span className={styles.eyebrow}>STAGEPASS · TIKET RESMI</span>
          <h1>{mode === "checkout" ? "Ringkasan pesanan" : mode === "payment" ? "Pembayaran" : "Detail tiket"}</h1>
          <p>
            {mode === "checkout"
              ? "Periksa pilihan tiketmu sebelum membuat reservasi."
              : "Informasi pesanan dan status tiket dari akunmu."}
          </p>
        </header>

        {viewState === "loading" && <div className={styles.notice}>Memuat data pesanan…</div>}
        {viewState === "invalid" && <div className={styles.error}>{message}</div>}
        {viewState === "error" && (
          <div className={styles.error} role="alert">
            {message}
            {user && order && <p>Pesanan: {order.orderNumber}</p>}
          </div>
        )}

        {viewState === "ready" && mode === "checkout" && event && (
          <section className={styles.panel}>
            <div className={styles.eventHeading}>
              <div>
                <span className={styles.eyebrow}>{event.category}</span>
                <h2>{event.title}</h2>
                <p>{event.venue} · {event.city}</p>
              </div>
            </div>
            <div className={styles.ticketList}>
              {chosenTickets.map((ticket, index) => (
                <div className={styles.ticketRow} key={selections[index].ticketCategoryId}>
                  <div>
                    <h3>{ticket?.name ?? "Kategori tiket tidak tersedia"}</h3>
                    <p>{ticket?.description || "Informasi kategori tidak tersedia."}</p>
                    {ticket && (
                      <small>
                        Tersedia {ticket.available_quantity} · Maks. {ticket.max_per_order} tiket per pesanan
                      </small>
                    )}
                  </div>
                  <div className={styles.price}>
                    <strong>{ticket ? money(ticket.price) : "—"}</strong>
                    <span>× {selections[index].quantity}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className={styles.totalRow}>
              <span>{totalQuantity} tiket · Total</span>
              <strong>{money(selectionTotal)}</strong>
            </div>
            {selectionProblem && (
              <p className={styles.error} role="alert">
                Kategori, stok, atau batas pembelian berubah. Kembali ke detail event untuk memilih ulang.
              </p>
            )}
            {message && <p className={styles.error} role="alert">{message}</p>}
            <p className={styles.disclaimer}>
              Stok dan harga akan divalidasi kembali oleh server saat pesanan dibuat.
            </p>
            <button
              className={styles.primaryButton}
              disabled={busy || selectionProblem}
              onClick={handleCreateOrder}
              type="button"
            >
              {busy ? "Membuat reservasi…" : "Buat reservasi"}
            </button>
            <span className={styles.customerNote}>Melanjutkan sebagai {user?.name}</span>
          </section>
        )}

        {viewState === "ready" && (mode === "payment" || mode === "result") && order && (
          <section className={styles.panel}>
            <div className={styles.orderHeader}>
              <div>
                <span className={styles.eyebrow}>NOMOR PESANAN</span>
                <h2>{order.orderNumber}</h2>
              </div>
              <span className={styles.status}>{expired(order) ? "EXPIRED" : order.status}</span>
            </div>
            <div className={styles.ticketList}>
              {order.items.map((item, index) => (
                <div className={styles.ticketRow} key={`${item.ticketCategoryId}-${index}`}>
                  <div>
                    <h3>{item.category}</h3>
                    <p>{item.eventTitle}</p>
                  </div>
                  <div className={styles.price}>
                    <strong>{money(item.lineTotal, order.currency)}</strong>
                    <span>{item.quantity} × {money(item.unitPrice, order.currency)}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className={styles.totalRow}>
              <span>Total pesanan</span>
              <strong>{money(order.total, order.currency)}</strong>
            </div>
            {mode === "payment" && order.status.toUpperCase() === "PENDING" && expired(order) && (
              <p className={styles.error}>
                Masa reservasi telah berakhir. Pilih tiket kembali untuk membuat reservasi baru.
              </p>
            )}
            {mode === "payment" && order.status.toUpperCase() === "PENDING" && !expired(order) && (
              <>
                <p className={styles.disclaimer}>
                  Pembayaran ini adalah simulasi lokal dan tidak memproses uang sungguhan.
                </p>
                {message && <p className={styles.error} role="alert">{message}</p>}
                <button className={styles.primaryButton} disabled={busy} onClick={handleSimulatedPayment} type="button">
                  {busy ? "Memproses…" : "Simulasikan pembayaran"}
                </button>
              </>
            )}
            {order.status.toUpperCase() === "PAID" && (
              <div className={styles.ticketCodes}>
                <h3>Tiket digital</h3>
                {order.tickets.length > 0 ? order.tickets.map((ticket) => (
                  <div className={styles.ticketCode} key={ticket.ticketCode}>
                    <span>{ticket.eventTitle}</span>
                    <strong>{ticket.ticketCode}</strong>
                  </div>
                )) : <p>Tiket digital belum tersedia.</p>}
              </div>
            )}
            {order.status.toUpperCase() !== "PAID" && mode === "result" && (
              <p className={styles.notice}>Status pesanan saat ini: {order.status}.</p>
            )}
            {mode === "payment" && order.status.toUpperCase() === "PAID" && (
              <Link className={styles.primaryLink} href={`/checkout/result?orderId=${encodeURIComponent(orderId)}`}>
                Lihat tiket digital
              </Link>
            )}
            {mode === "result" && order.status.toUpperCase() === "PAID" && (
              <p className={styles.disclaimer}>Simpan kode tiket ini untuk ditunjukkan saat memasuki acara.</p>
            )}
            {mode === "payment" && expired(order) && (
              <Link className={styles.primaryLink} href={order.items[0]?.eventSlug ? `/events/${order.items[0].eventSlug}#tickets` : "/explore"}>
                Pilih tiket kembali
              </Link>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
