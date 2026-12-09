"use client";

import Link from "next/link";
import { EventArtworkPhoto } from "@/components/event-card";
import { TicketQr } from "@/components/ticket-qr";
import { QRCodeSVG } from "qrcode.react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { SiteNavigation } from "@/components/site-navigation";
import {
  ApiError,
  createOrder,
  createPayment,
  getCurrentUser,
  getEvent,
  getOrder,
  getPaymentStatus,
  simulatePayment,
  type ApiEventDetail,
  type ApiOrder,
  type AuthUser,
  type SimulatedPaymentMethod,
} from "@/lib/api";
import { getEventArtworkTheme } from "@/lib/events";
import styles from "./checkout.module.css";

type CheckoutMode = "checkout" | "payment" | "result";
type Selection = { ticketCategoryId: number; quantity: number };
type ViewState = "loading" | "ready" | "invalid" | "error";
const checkoutSteps = ["Pilih tiket", "Checkout", "Bayar", "Selesai"];
const localPaymentGroups = [
  {
    title: "Transfer Bank / Virtual Account",
    options: [
      { value: "BANK_TRANSFER_BCA", label: "BCA", detail: "Virtual Account" },
      { value: "BANK_TRANSFER_MANDIRI", label: "Mandiri", detail: "Virtual Account" },
      { value: "BANK_TRANSFER_BNI", label: "BNI", detail: "Virtual Account" },
      { value: "BANK_TRANSFER_BRI", label: "BRI", detail: "Virtual Account" },
    ],
  },
  {
    title: "E-Wallet",
    options: [
      { value: "EWALLET_GOPAY", label: "GoPay", detail: "Pembayaran melalui aplikasi" },
      { value: "EWALLET_OVO", label: "OVO", detail: "Pembayaran melalui aplikasi" },
      { value: "EWALLET_DANA", label: "DANA", detail: "Pembayaran melalui aplikasi" },
      { value: "EWALLET_SHOPEEPAY", label: "ShopeePay", detail: "Pembayaran melalui aplikasi" },
    ],
  },
  {
    title: "QRIS",
    options: [{ value: "QRIS", label: "QRIS", detail: "Pindai kode QR" }],
  },
  {
    title: "Kartu Kredit/Debit",
    options: [{ value: "CARD", label: "Kartu Kredit/Debit", detail: "Pembayaran dengan kartu" }],
  },
] as const satisfies readonly {
  title: string;
  options: readonly {
    value: SimulatedPaymentMethod;
    label: string;
    detail: string;
  }[];
}[];
type LocalPaymentMethod = SimulatedPaymentMethod;

function isVirtualAccountMethod(method: LocalPaymentMethod) {
  return method.startsWith("BANK_TRANSFER_");
}

function createLocalVirtualAccount(method: LocalPaymentMethod) {
  const prefixes: Partial<Record<LocalPaymentMethod, string>> = {
    BANK_TRANSFER_BCA: "3901",
    BANK_TRANSFER_MANDIRI: "7001",
    BANK_TRANSFER_BNI: "8801",
    BANK_TRANSFER_BRI: "2621",
  };
  const randomValues = new Uint32Array(2);
  window.crypto.getRandomValues(randomValues);
  const suffix = [...randomValues]
    .map((value) => String(value % 1000000).padStart(6, "0"))
    .join("");
  return `${prefixes[method]}${suffix}`.replace(/(\d{4})(?=\d)/g, "$1 ");
}

function useCountUp(target: number) {
  const [value, setValue] = useState(0);
  const valueRef = useRef(0);

  useEffect(() => {
    const safeTarget = Number.isFinite(target) ? target : 0;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frame = window.requestAnimationFrame(() => {
        valueRef.current = safeTarget;
        setValue(safeTarget);
      });
      return () => window.cancelAnimationFrame(frame);
    }

    const startValue = valueRef.current;
    const startedAt = performance.now();
    const duration = 550;
    let frame = 0;

    function animate(now: number) {
      const progress = Math.min((now - startedAt) / duration, 1);
      const eased = 1 - (1 - progress) ** 3;
      const nextValue = Math.round(startValue + (safeTarget - startValue) * eased);
      valueRef.current = nextValue;
      setValue(nextValue);
      if (progress < 1) frame = window.requestAnimationFrame(animate);
    }

    frame = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frame);
  }, [target]);

  return value;
}

function formatCountdown(seconds: number) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remainingSeconds = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainingSeconds}`;
}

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

function displayOrderReference(id: number | string) {
  return `SP-${String(id).padStart(6, "0")}`;
}

function formatTicketDate(value?: string, includeTime = false) {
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

function getErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === "ORDER_LIMIT_EXCEEDED" || error.code === "CATEGORY_ORDER_LIMIT_EXCEEDED") {
      return error.message;
    }
    if (error.code === "PAYMENT_GATEWAY_NOT_CONFIGURED") {
      return "Pembayaran sementara belum tersedia. Silakan coba kembali nanti.";
    }
    if (error.code === "PAYMENT_INITIALIZATION_FAILED") {
      return "Pembayaran belum berhasil disiapkan. Coba lagi menggunakan pesanan yang sama.";
    }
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

function statusClass(order: ApiOrder) {
  const status = expired(order) ? "EXPIRED" : order.status.toUpperCase();
  if (status === "PAID") return styles.statusPaid;
  if (status === "EXPIRED" || status === "CANCELLED") return styles.statusInactive;
  return styles.statusPending;
}

function statusLabel(order: ApiOrder) {
  const status = expired(order) ? "EXPIRED" : order.status.toUpperCase();
  if (status === "PENDING") return "MENUNGGU PEMBAYARAN";
  if (status === "PAID") return "LUNAS";
  if (status === "EXPIRED") return "KADALUWARSA";
  if (status === "CANCELLED") return "DIBATALKAN";
  if (status === "REFUNDED") return "DIKEMBALIKAN";
  return order.status;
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
  const parsedSelections = useMemo(() => parseSelection(itemsParam), [itemsParam]);
  const [selectionState, setSelectionState] = useState(() => ({
    source: itemsParam,
    items: parseSelection(itemsParam),
  }));
  const selectionStateRef = useRef(selectionState);
  const selections = selectionState.source === itemsParam
    ? selectionState.items
    : parsedSelections;
  const validCheckout = mode !== "checkout" || (
    /^[a-z0-9][a-z0-9-]*$/i.test(eventSlug) && parsedSelections.length > 0
  );
  const validOrder = mode === "checkout" || /^[1-9]\d{0,19}$/.test(orderId);
  const [viewState, setViewState] = useState<ViewState>(
    validCheckout && validOrder ? "loading" : "invalid",
  );
  const [message, setMessage] = useState(
    validCheckout && validOrder ? "" : "Informasi tiket atau pesanan tidak valid.",
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [event, setEvent] = useState<ApiEventDetail | null>(null);
  const [order, setOrder] = useState<ApiOrder | null>(null);
  const [paymentRedirectUrl, setPaymentRedirectUrl] = useState("");
  const [paymentMethods, setPaymentMethods] = useState<string[]>([]);
  const [paymentUnavailable, setPaymentUnavailable] = useState(false);
  const [simulatePaymentAvailable, setSimulatePaymentAvailable] = useState(false);
  const [selectedLocalPaymentMethod, setSelectedLocalPaymentMethod] =
    useState<LocalPaymentMethod | null>(null);
  const [localVirtualAccount, setLocalVirtualAccount] = useState("");
  const [paymentReconciliationRequired, setPaymentReconciliationRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [clockNow, setClockNow] = useState(0);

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
          if (!Number.isSafeInteger(currentEvent.max_order_quantity) || currentEvent.max_order_quantity < 1) {
            setViewState("error");
            setMessage("Batas pembelian tiket belum dapat dimuat. Coba muat ulang halaman.");
            return;
          }
          if (active) {
            setEvent(currentEvent);
            setPaymentUnavailable(currentEvent.payment_available !== true);
          }
        } else {
          const { order: currentOrder } = await getOrder(orderId);
          if (active) setOrder(currentOrder);
          if (active && currentOrder.status.toUpperCase() !== "PAID") {
            const paymentStatus = await getPaymentStatus(orderId);
            if (active) {
              setPaymentRedirectUrl(paymentStatus.payment?.redirectUrl ?? "");
              setPaymentUnavailable(!paymentStatus.available);
              setSimulatePaymentAvailable(paymentStatus.simulateAvailable === true);
              setPaymentReconciliationRequired(
                paymentStatus.payment?.reconciliationRequired === true,
              );
            }
          }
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

  useEffect(() => {
    if (!order?.expiresAt) return;
    const frame = window.requestAnimationFrame(() => {
      setClockNow(Date.now());
    });
    const interval = window.setInterval(() => {
      setClockNow(Date.now());
    }, 1000);

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearInterval(interval);
    };
  }, [order?.expiresAt]);

  const chosenTickets = useMemo(() => {
    const categories = event?.ticketCategories ?? [];
    return selections.map((selection) => {
      const category = categories.find(
        (ticket) => Number(ticket.id) === selection.ticketCategoryId,
      );
      return category ? { ...category, quantity: selection.quantity } : null;
    });
  }, [event, selections]);

  const maxOrderQuantity = event?.max_order_quantity ?? 0;
  const totalQuantity = selections.reduce((sum, item) => sum + item.quantity, 0);
  const quantityLimitExceeded = totalQuantity > maxOrderQuantity;
  const invalidCategorySelection = chosenTickets.some((ticket) => ticket === null);
  const stockExceeded = chosenTickets.some(
    (ticket) => ticket !== null && ticket.quantity > Number(ticket.available_quantity),
  );
  const categoryLimitExceeded = chosenTickets.some(
    (ticket) => ticket !== null && ticket.quantity > Number(ticket.max_per_order),
  );
  const selectionProblem =
    invalidCategorySelection ||
    stockExceeded ||
    categoryLimitExceeded ||
    quantityLimitExceeded;

  function changeCheckoutQuantity(ticketCategoryId: number, nextQuantity: number) {
    const currentState = selectionStateRef.current;
    const currentSelections = currentState.source === itemsParam
      ? currentState.items
      : parsedSelections;
    const currentTotal = currentSelections.reduce((sum, item) => sum + item.quantity, 0);
    const currentItem = currentSelections.find((item) => item.ticketCategoryId === ticketCategoryId);
    if (!currentItem || nextQuantity < 0 || !Number.isInteger(nextQuantity)) return;

    const category = event?.ticketCategories?.find(
      (ticket) => Number(ticket.id) === ticketCategoryId,
    );
    if (nextQuantity > currentItem.quantity) {
      if (
        !category ||
        nextQuantity > Number(category.max_per_order) ||
        nextQuantity > Number(category.available_quantity)
      ) {
        setMessage("Jumlah tiket melebihi batas kategori atau stok yang tersedia.");
        return;
      }
      if (currentTotal - currentItem.quantity + nextQuantity > maxOrderQuantity) {
        setMessage(`Maksimal ${maxOrderQuantity} tiket per pesanan, termasuk gabungan semua kategori.`);
        return;
      }
    }

    const nextItems = nextQuantity === 0
      ? currentSelections.filter((item) => item.ticketCategoryId !== ticketCategoryId)
      : currentSelections.map((item) => item.ticketCategoryId === ticketCategoryId
        ? { ...item, quantity: nextQuantity }
        : item);
    const nextState = { source: itemsParam, items: nextItems };
    selectionStateRef.current = nextState;
    setSelectionState(nextState);
    setMessage("");
  }

  async function handleCreateOrder() {
    const currentState = selectionStateRef.current;
    const currentSelections = currentState.source === itemsParam
      ? currentState.items
      : parsedSelections;
    const currentTotal = currentSelections.reduce((sum, item) => sum + item.quantity, 0);
    const currentSelectionProblem = currentSelections.some((item) => {
      const category = event?.ticketCategories.find(
        (ticket) => Number(ticket.id) === item.ticketCategoryId,
      );
      return !category ||
        item.quantity > Number(category.max_per_order) ||
        item.quantity > Number(category.available_quantity);
    });
    if (
      busyRef.current ||
      !event ||
      currentSelections.length === 0 ||
      currentTotal > maxOrderQuantity ||
      currentSelectionProblem
    ) return;
    busyRef.current = true;
    setBusy(true);
    setMessage("");
    const storageKey = `stagepass.order-key:${eventSlug}:${JSON.stringify(
      [...currentSelections].sort((left, right) => left.ticketCategoryId - right.ticketCategoryId),
    )}`;
    try {
      let idempotencyKey: string | null;
      try {
        idempotencyKey = window.sessionStorage.getItem(storageKey);
        if (!idempotencyKey || !/^[A-Za-z0-9_-]{16,100}$/.test(idempotencyKey)) {
          idempotencyKey = window.crypto.randomUUID();
          window.sessionStorage.setItem(storageKey, idempotencyKey);
        }
      } catch {
        setMessage("Penyimpanan sesi browser tidak tersedia. Aktifkan penyimpanan sesi lalu coba lagi.");
        return;
      }
      const { order: newOrder } = await createOrder(currentSelections, idempotencyKey);
      window.sessionStorage.removeItem(storageKey);
      router.push(`/checkout/payment?orderId=${encodeURIComponent(String(newOrder.orderId))}`);
    } catch (error) {
      if (error instanceof ApiError && error.code === "PAYMENT_GATEWAY_NOT_CONFIGURED") {
        setPaymentUnavailable(true);
      }
      setMessage(getErrorMessage(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function handleCreatePayment() {
    if (busyRef.current || !order || expired(order) || order.status.toUpperCase() !== "PENDING") return;
    busyRef.current = true;
    setBusy(true);
    setMessage("");
    try {
      const result = await createPayment(orderId);
      setPaymentRedirectUrl(result.payment?.redirectUrl ?? "");
      setPaymentMethods(result.payment?.enabledMethods ?? []);
      if (result.payment?.redirectUrl) {
        window.location.assign(result.payment.redirectUrl);
      } else {
        setMessage("Instruksi pembayaran belum diterima dari penyedia.");
      }
    } catch (error) {
      if (error instanceof ApiError && error.code === "PAYMENT_GATEWAY_NOT_CONFIGURED") {
        setPaymentUnavailable(true);
      }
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

  async function handleSimulatePayment() {
    if (
      busyRef.current ||
      !order ||
      expired(order) ||
      order.status.toUpperCase() !== "PENDING" ||
      !simulatePaymentAvailable ||
      !selectedLocalPaymentMethod
    ) return;
    busyRef.current = true;
    setBusy(true);
    setMessage("");
    try {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 1300));
      const result = await simulatePayment(orderId, selectedLocalPaymentMethod);
      const { order: refreshedOrder } = await getOrder(orderId);
      setOrder(refreshedOrder);
      setPaymentReconciliationRequired(result.reconciliationRequired);
      if (refreshedOrder.status.toUpperCase() === "PAID" && !result.reconciliationRequired) {
        router.replace(`/checkout/result?orderId=${encodeURIComponent(orderId)}`);
      }
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function chooseLocalPaymentMethod(method: LocalPaymentMethod) {
    setSelectedLocalPaymentMethod(method);
    setLocalVirtualAccount(isVirtualAccountMethod(method) ? createLocalVirtualAccount(method) : "");
  }

  const selectedLocalMethod = localPaymentGroups
    .map((group) => group.options.find((option) => option.value === selectedLocalPaymentMethod))
    .find((option) => option !== undefined);

  const selectionTotal = chosenTickets.some((ticket) => ticket === null)
    ? null
    : chosenTickets.reduce(
      (sum, ticket) => sum + (ticket ? Number(ticket.price) * ticket.quantity : 0),
      0,
    );
  const animatedSelectionTotal = useCountUp(selectionTotal ?? 0);
  const animatedOrderTotal = useCountUp(order ? Number(order.total) : 0);
  const isPaid = order?.status.toUpperCase() === "PAID";
  const activeStep = mode === "checkout" ? 1 : isPaid ? 3 : 2;
  const countdownDurationValue = order?.expiresAt
    ? Math.ceil((Date.parse(order.expiresAt) - Date.parse(order.createdAt)) / 1000)
    : 0;
  const countdownDuration = Number.isFinite(countdownDurationValue)
    ? Math.max(0, countdownDurationValue)
    : 0;
  const countdownSeconds = order?.expiresAt && clockNow > 0
    ? Math.max(0, Math.ceil((Date.parse(order.expiresAt) - clockNow) / 1000))
    : null;
  const countdownProgress = countdownDuration > 0 && countdownSeconds !== null
    ? Math.max(0, Math.min(1, countdownSeconds / countdownDuration))
    : 0;
  const excessQuantity = Math.max(0, totalQuantity - maxOrderQuantity);
  const quantityLimitMessage = excessQuantity > 0
    ? `Kamu memilih ${totalQuantity} tiket. Maksimal ${maxOrderQuantity} tiket per pesanan. Kurangi ${excessQuantity} tiket untuk melanjutkan.`
    : "";

  return (
    <main className={styles.page}>
      <SiteNavigation section="explore" />
      <div className={styles.container}>
        <nav className={styles.stepper} aria-label="Progres pemesanan">
          <div
            className={styles.stepperTrack}
            aria-hidden="true"
            style={{ transform: `scaleX(${activeStep / (checkoutSteps.length - 1)})` }}
          />
          {checkoutSteps.map((step, index) => {
            const complete = index < activeStep;
            const current = index === activeStep || (isPaid && index === checkoutSteps.length - 1);
            return (
              <div
                className={`${styles.step} ${complete ? styles.stepComplete : ""} ${current ? styles.stepCurrent : ""}`}
                key={step}
                aria-current={current ? "step" : undefined}
              >
                <span className={styles.stepNumber} aria-hidden="true">
                  {complete ? "✓" : index + 1}
                </span>
                <span className={styles.stepLabel}>{step}</span>
              </div>
            );
          })}
        </nav>
        <Link className={styles.backLink} href={event ? `/events/${event.slug}` : "/explore"}>
          ← Kembali
        </Link>
        <header className={styles.heading}>
          <span className={styles.eyebrow}>STAGEPASS · PESANAN</span>
          <h1>{mode === "checkout" ? "Ringkasan pesanan" : mode === "payment" ? "Pembayaran" : "Detail tiket"}</h1>
          <p>
            {mode === "checkout"
              ? "Periksa pilihan tiketmu sebelum membuat reservasi."
              : "Informasi pesanan dan status tiket dari akunmu."}
          </p>
        </header>

        {viewState === "loading" && (
          <section className={styles.panel} aria-busy="true" aria-label="Memuat ringkasan pesanan">
            <div className={styles.skeletonHeader}>
              <span className={styles.skeletonBlock} />
              <span className={styles.skeletonLine} />
              <span className={styles.skeletonLineShort} />
            </div>
            {[0, 1, 2].map((item) => (
              <div className={styles.skeletonRow} key={item}>
                <span className={styles.skeletonBlock} />
                <span className={styles.skeletonPrice} />
              </div>
            ))}
            <div className={styles.skeletonTotal}>
              <span className={styles.skeletonLine} />
              <span className={styles.skeletonPrice} />
            </div>
            <span className={styles.srOnly}>Memuat data checkout…</span>
          </section>
        )}
        {viewState === "invalid" && <div className={styles.error}>{message}</div>}
        {viewState === "error" && (
          <div className={styles.error} role="alert">
            {message}
            {user && order && <p>Pesanan: {displayOrderReference(order.id)}</p>}
            <button
              className={styles.retryButton}
              onClick={() => window.location.reload()}
              type="button"
            >
              Coba muat ulang
            </button>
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
                <div
                  className={`${styles.ticketRow} ${styles.staggerIn}`}
                  key={selections[index].ticketCategoryId}
                  style={{ animationDelay: `${Math.min(index * 70, 350)}ms` }}
                >
                  <div>
                    <h3>{ticket?.name ?? "Kategori tiket tidak tersedia"}</h3>
                    <p>{ticket?.description || "Informasi kategori tidak tersedia."}</p>
                    {ticket && (
                      <small>
                        Stok {ticket.available_quantity}
                        {Number(ticket.max_per_order) < maxOrderQuantity
                          ? ` · Batas kategori ${ticket.max_per_order}`
                          : ""}
                      </small>
                    )}
                  </div>
                  <div className={styles.price}>
                    <strong>{ticket ? money(Number(ticket.price) * ticket.quantity) : "—"}</strong>
                    <span>{selections[index].quantity} × {ticket ? money(ticket.price) : "harga belum tersedia"}</span>
                    <div className={styles.checkoutQuantityControl}>
                      <button
                        aria-label={`Kurangi ${ticket?.name ?? "kategori tiket"}`}
                        disabled={busy}
                        onClick={() => changeCheckoutQuantity(
                          selections[index].ticketCategoryId,
                          selections[index].quantity - 1,
                        )}
                        type="button"
                      >−</button>
                      <output>{selections[index].quantity}</output>
                      <button
                        aria-label={`Tambah ${ticket?.name ?? "kategori tiket"}`}
                        disabled={
                          busy ||
                          !ticket ||
                          totalQuantity >= maxOrderQuantity ||
                          selections[index].quantity >= Number(ticket.max_per_order) ||
                          selections[index].quantity >= Number(ticket.available_quantity)
                        }
                        onClick={() => changeCheckoutQuantity(
                          selections[index].ticketCategoryId,
                          selections[index].quantity + 1,
                        )}
                        type="button"
                      >+</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className={styles.totalRow}>
              <span>{totalQuantity} / {maxOrderQuantity} tiket · Total pesanan</span>
              <strong className={styles.totalAmount}>
                {selectionTotal === null ? "—" : money(animatedSelectionTotal)}
              </strong>
            </div>
            {quantityLimitMessage && (
              <p className={styles.error} role="alert">{quantityLimitMessage}</p>
            )}
            {selections.length === 0 && (
              <p className={styles.error} role="alert">Pilih sedikitnya satu tiket untuk melanjutkan.</p>
            )}
            {stockExceeded && (
              <p className={styles.error} role="alert">
                Jumlah tiket melebihi stok yang tersedia. Kurangi jumlah tiket untuk melanjutkan.
              </p>
            )}
            {categoryLimitExceeded && (
              <p className={styles.error} role="alert">
                Jumlah tiket melebihi batas kategori. Kurangi jumlah tiket untuk melanjutkan.
              </p>
            )}
            {invalidCategorySelection && (
              <p className={styles.error} role="alert">
                Kategori tiket tidak tersedia. Kurangi jumlah kategori ini untuk melanjutkan.
              </p>
            )}
            {message && !paymentUnavailable && <p className={styles.error} role="alert">{message}</p>}
            {paymentUnavailable && (
              <p className={styles.paymentStatus} role="status">
                Status Sandbox: belum dikonfigurasi. Pembayaran sementara belum tersedia.
              </p>
            )}
            <p className={styles.disclaimer}>
              Stok dicadangkan setelah pesanan dibuat sampai batas waktu di halaman pembayaran. Jika pembayaran gagal disiapkan, coba lagi pada pesanan yang sama sebelum batas waktu. Harga dan jumlah juga divalidasi ulang oleh server.
            </p>
            <button
              className={styles.primaryButton}
              disabled={busy || selectionProblem || paymentUnavailable || selections.length === 0}
              onClick={handleCreateOrder}
              type="button"
            >
              {busy
                ? <><span className={styles.spinner} aria-hidden="true" />Membuat reservasi…</>
                : paymentUnavailable
                  ? "Pembayaran belum tersedia"
                  : "Buat reservasi"}
            </button>
            <span className={styles.customerNote}>Melanjutkan sebagai {user?.name}</span>
          </section>
        )}

        {viewState === "ready" && (mode === "payment" || mode === "result") && order && (
          <section className={styles.panel}>
            <div className={styles.orderHeader}>
              <div>
                <span className={styles.eyebrow}>REFERENSI PESANAN</span>
                <h2>{displayOrderReference(order.id)}</h2>
              </div>
              <span className={`${styles.status} ${statusClass(order)}`}>
                {statusLabel(order)}
              </span>
            </div>
            {isPaid && (
              <div className={styles.successBanner} role="status">
                <div className={styles.successIcon} aria-hidden="true">
                  <svg viewBox="0 0 48 48" focusable="false">
                    <circle cx="24" cy="24" r="21" />
                    <path d="m13 24 7 7 15-15" />
                  </svg>
                </div>
                <div>
                  <strong>Pembayaran berhasil!</strong>
                  <span>Tiket digitalmu sudah siap. Sampai jumpa di acara.</span>
                </div>
                <div className={styles.confetti} aria-hidden="true">
                  {Array.from({ length: 12 }, (_, index) => (
                    <i key={index} style={{ animationDelay: `${index * 25}ms` }} />
                  ))}
                </div>
              </div>
            )}
            <div className={styles.ticketList}>
              {order.items.map((item, index) => (
                <div
                  className={`${styles.ticketRow} ${styles.staggerIn}`}
                  key={`${item.ticketCategoryId}-${index}`}
                  style={{ animationDelay: `${Math.min(index * 70, 350)}ms` }}
                >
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
              <strong className={styles.totalAmount}>{money(animatedOrderTotal, order.currency)}</strong>
            </div>
            {order.status.toUpperCase() === "PENDING" && !expired(order) && (
              <div className={styles.pendingBanner} role="status">
                <span className={styles.stateIcon} aria-hidden="true">◷</span>
                <span>Pesanan menunggu pembayaran. Selesaikan sebelum reservasi berakhir.</span>
              </div>
            )}
            {expired(order) && order.status.toUpperCase() !== "PAID" && (
              <div className={styles.expiredBanner} role="status">
                <span className={styles.stateIcon} aria-hidden="true">!</span>
                <span>Masa reservasi berakhir. Pilih tiket kembali untuk memulai pesanan baru.</span>
              </div>
            )}
            {["FAILED", "CANCELLED"].includes(order.status.toUpperCase()) && (
              <div className={styles.failedBanner} role="status">
                <span className={styles.stateIcon} aria-hidden="true">×</span>
                <span>Pembayaran belum selesai. Tenang, kamu bisa memilih tiket dan mencoba lagi.</span>
              </div>
            )}
            {paymentReconciliationRequired && (
              <p className={styles.paymentStatus} role="alert">
                Pembayaran diterima, tetapi reservasi tiket sudah tidak tersedia. Jangan membayar ulang; hubungi dukungan StagePass untuk verifikasi manual.
              </p>
            )}
            {mode === "payment" && order.status.toUpperCase() === "PENDING" && expired(order) && (
              <p className={styles.error} role="status">
                Reservasi ini sudah kedaluwarsa. Jangan khawatir, tiket bisa dipilih kembali.
              </p>
            )}
            {mode === "payment" && order.status.toUpperCase() === "PENDING" && !expired(order) && (
              <>
                {order.expiresAt && countdownSeconds !== null && (
                  <div className={`${styles.countdown} ${countdownSeconds <= 120 ? styles.countdownUrgent : ""}`}>
                    <div className={styles.countdownCopy}>
                      <span>Batas waktu pembayaran</span>
                      <strong
                        className={styles.countdownValue}
                        role="timer"
                        aria-label={`${Math.floor(countdownSeconds / 60)} menit ${countdownSeconds % 60} detik tersisa`}
                      >
                        {formatCountdown(countdownSeconds)}
                      </strong>
                    </div>
                    <div
                      className={styles.countdownTrack}
                      role="progressbar"
                      aria-label="Sisa waktu reservasi"
                      aria-valuemin={0}
                      aria-valuemax={countdownDuration}
                      aria-valuenow={countdownSeconds}
                    >
                      <span style={{ transform: `scaleX(${countdownProgress})` }} />
                    </div>
                    <small>{formatTicketDate(order.expiresAt, true)}</small>
                  </div>
                )}
                {simulatePaymentAvailable ? (
                  <div className={styles.localPayment}>
                    <h3 className={styles.localPaymentHeading}>Pilih metode pembayaran</h3>
                    <div className={styles.localPaymentGroups}>
                      {localPaymentGroups.map((group) => (
                        <fieldset className={styles.localPaymentGroup} key={group.title}>
                          <legend>{group.title}</legend>
                          <div className={styles.localPaymentOptions}>
                            {group.options.map((option) => (
                              <label
                                className={`${styles.localPaymentOption} ${
                                  selectedLocalPaymentMethod === option.value
                                    ? styles.localPaymentOptionSelected
                                    : ""
                                }`}
                                key={option.value}
                              >
                                <input
                                  checked={selectedLocalPaymentMethod === option.value}
                                  name={`payment-method-${orderId}`}
                                  onChange={() => chooseLocalPaymentMethod(option.value)}
                                  type="radio"
                                  value={option.value}
                                />
                                <span>
                                  <strong>{option.label}</strong>
                                  <small>{option.detail}</small>
                                </span>
                              </label>
                            ))}
                          </div>
                        </fieldset>
                      ))}
                    </div>

                    {selectedLocalPaymentMethod && (
                      <div className={styles.localPaymentInstructions} aria-live="polite">
                        {isVirtualAccountMethod(selectedLocalPaymentMethod) && (
                          <>
                            <strong>Nomor Virtual Account {selectedLocalMethod?.label}</strong>
                            <code>{localVirtualAccount}</code>
                            <p>Selesaikan pembayaran melalui aplikasi atau ATM bank pilihanmu.</p>
                          </>
                        )}
                        {selectedLocalPaymentMethod.startsWith("EWALLET_") && (
                          <>
                            <strong>{selectedLocalMethod?.label}</strong>
                            <p>
                              Buka aplikasi {selectedLocalMethod?.label} untuk meninjau pembayaran
                              pesanan ini.
                            </p>
                          </>
                        )}
                        {selectedLocalPaymentMethod === "QRIS" && (
                          <>
                            <strong>Pindai kode QR</strong>
                            <QRCodeSVG
                              className={styles.localPaymentQr}
                              value={`STAGEPASS|${order.orderNumber}|${order.total}|QRIS`}
                              size={180}
                              level="M"
                              title="Kode QR pembayaran"
                            />
                            <p>Gunakan aplikasi pilihanmu untuk membaca kode pembayaran.</p>
                          </>
                        )}
                        {selectedLocalPaymentMethod === "CARD" && (
                          <>
                            <strong>Kartu Kredit/Debit</strong>
                            <p>
                              Tidak perlu memasukkan nomor kartu. Lanjutkan untuk menyelesaikan
                              pesanan.
                            </p>
                          </>
                        )}
                      </div>
                    )}

                    <p className={styles.localPaymentNote}>
                      Pembayaran lokal ini tidak memproses atau meneruskan dana.
                    </p>
                    {message && <p className={styles.error} role="alert">{message}</p>}
                    <button
                      className={styles.primaryButton}
                      disabled={busy || !selectedLocalPaymentMethod}
                      onClick={handleSimulatePayment}
                      type="button"
                    >
                      {busy
                        ? <><span className={styles.spinner} aria-hidden="true" />Memproses pembayaran...</>
                        : "Bayar sekarang"}
                    </button>
                  </div>
                ) : (
                  <>
                    <p className={styles.disclaimer}>
                      {paymentUnavailable
                        ? "Pembayaran sementara belum tersedia. Silakan coba kembali nanti."
                        : `Pembayaran Midtrans tersedia. Reservasi berlaku hingga ${order.expiresAt ? formatTicketDate(order.expiresAt, true) : "batas waktu pesanan"}.`}
                    </p>
                    {paymentUnavailable && (
                      <p className={styles.paymentStatus} role="status">
                        Status Sandbox: belum dikonfigurasi.
                      </p>
                    )}
                    {paymentMethods.length > 0 && (
                      <p className={styles.disclaimer}>
                        Metode tersedia: {paymentMethods.join(", ").replaceAll("_", " ")}.
                      </p>
                    )}
                    {message && <p className={styles.error} role="alert">{message}</p>}
                    <button className={styles.primaryButton} disabled={busy || paymentUnavailable} onClick={handleCreatePayment} type="button">
                      {busy
                        ? <><span className={styles.spinner} aria-hidden="true" />Menyiapkan pembayaran…</>
                        : paymentUnavailable
                          ? "Pembayaran belum tersedia"
                          : message
                            ? "Coba siapkan pembayaran lagi"
                            : "Lanjutkan ke pembayaran"}
                    </button>
                    {paymentRedirectUrl && (
                      <a className={styles.primaryLink} href={paymentRedirectUrl} rel="noreferrer">
                        Lanjutkan ke Midtrans
                      </a>
                    )}
                  </>
                )}
              </>
            )}
            {order.status.toUpperCase() === "PAID" && (
              <div className={styles.ticketCodes}>
                <h3>Tiket digital</h3>
                {order.tickets.length > 0 ? order.tickets.map((ticket) => {
                  const eventItems = order.items.filter((item) => item.eventSlug === ticket.eventSlug);
                  const ticketItem = ticket.ticketCategoryId !== undefined
                    ? eventItems.find((item) => String(item.ticketCategoryId) === String(ticket.ticketCategoryId))
                    : eventItems.length === 1 ? eventItems[0] : undefined;
                  const theme = getEventArtworkTheme(ticketItem?.eventCategory ?? "");

                  return (
                    <article className={styles.digitalTicket} key={ticket.ticketCode}>
                      <div className={`${styles.digitalTicketArt} ${styles[theme]}`}>
                        <EventArtworkPhoto
                          alt={`Foto ilustrasi ${ticketItem?.eventCategory ?? "acara musik"}`}
                          category={ticketItem?.eventCategory ?? ""}
                          className={styles.digitalTicketPhoto}
                          sizes="(max-width: 640px) 100vw, 45vw"
                          title={ticket.eventTitle}
                        />
                        <div className={styles.digitalTicketMasthead}>
                          <strong>STAGEPASS</strong>
                          <span>FOTO ILUSTRASI</span>
                        </div>
                        <div className={styles.digitalTicketTitle}>
                          <span>{ticketItem?.eventCategory ?? "LIVE EVENT"}</span>
                          <h4>{ticket.eventTitle}</h4>
                        </div>
                        <div className={styles.digitalTicketArtFooter}>
                          <span>{formatTicketDate(ticketItem?.startsAt)}</span>
                          <span>{ticketItem?.city ?? "INDONESIA"}</span>
                        </div>
                      </div>
                      <div className={styles.digitalTicketInfo}>
                        <div className={styles.digitalTicketCategory}>
                          <span>TICKET CATEGORY</span>
                          <strong>{ticket.category ?? ticketItem?.category ?? "Kategori belum tersedia"}</strong>
                        </div>
                        <dl className={styles.digitalTicketFacts}>
                          <div>
                            <dt>DATE &amp; TIME</dt>
                            <dd>{formatTicketDate(ticketItem?.startsAt, true)}</dd>
                          </div>
                          <div>
                            <dt>VENUE</dt>
                            <dd>
                              {[ticketItem?.venue, ticketItem?.city].filter(Boolean).join(", ") || "Lokasi belum tersedia"}
                            </dd>
                          </div>
                          <div>
                            <dt>ATTENDEE</dt>
                            <dd>{user?.name ?? "Nama pemilik belum tersedia"}</dd>
                          </div>
                        </dl>
                        <div className={styles.digitalTicketCategory}>
                          <span>NOMOR KURSI</span>
                          <strong>
                            {ticket.seatLabel
                              ? `${ticket.seatBlock} · Baris ${ticket.seatRow} · No. ${ticket.seatNumber}`
                              : ticket.seatingType === "NUMBERED"
                                ? "Kursi dilepas setelah refund disetujui"
                                : "Berdiri"}
                          </strong>
                        </div>
                        {["ACTIVE", "CHECKED_IN"].includes(ticket.status)
                          ? <TicketQr ticketCode={ticket.ticketCode} />
                          : <div className={styles.digitalTicketCode}>
                              <span>TIKET TIDAK AKTIF</span>
                              <strong>{ticket.status === "VOID" ? "Refund disetujui" : "Tiket tidak tersedia"}</strong>
                            </div>}
                        <div className={styles.digitalTicketOrder}>
                          <span>ORDER REFERENCE</span>
                          <code>{displayOrderReference(order.id)}</code>
                        </div>
                      </div>
                    </article>
                  );
                }) : <p>Tiket digital belum tersedia.</p>}
              </div>
            )}
            {order.status.toUpperCase() !== "PAID" && mode === "result" && (
              <Link
                className={styles.primaryLink}
                href={
                  order.status.toUpperCase() === "PENDING" && !expired(order)
                    ? `/checkout/payment?orderId=${encodeURIComponent(orderId)}`
                    : order.items[0]?.eventSlug
                      ? `/events/${order.items[0].eventSlug}#tickets`
                      : "/explore"
                }
              >
                {order.status.toUpperCase() === "PENDING" && !expired(order)
                  ? "Lanjutkan pembayaran"
                  : "Pilih tiket kembali"}
              </Link>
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
            {mode === "payment" && ["FAILED", "CANCELLED"].includes(order.status.toUpperCase()) && (
              <Link
                className={styles.primaryLink}
                href={order.items[0]?.eventSlug ? `/events/${order.items[0].eventSlug}#tickets` : "/explore"}
              >
                Coba pesan tiket lagi
              </Link>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
