"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { ApiError, ApiTicketCategory, getEvent } from "@/lib/api";
import { formatRupiah } from "@/lib/events";
import { useRouter } from "next/navigation";
import styles from "./page.module.css";

type Quantities = Record<string, number>;

function isOnSale(category: ApiTicketCategory) {
  const now = Date.now();
  const startsAt = category.sales_start_at ? new Date(category.sales_start_at).getTime() : 0;
  const endsAt = category.sales_end_at ? new Date(category.sales_end_at).getTime() : Number.POSITIVE_INFINITY;
  return startsAt <= now && endsAt >= now;
}

export function TicketSelector({
  slug,
  eventTitle,
  bookingAvailable = true,
}: {
  slug: string;
  eventTitle: string;
  bookingAvailable?: boolean;
}) {
  const router = useRouter();
  const [categories, setCategories] = useState<ApiTicketCategory[]>([]);
  const [quantities, setQuantities] = useState<Quantities>({});
  const quantitiesRef = useRef<Quantities>({});
  const [maxOrderQuantity, setMaxOrderQuantity] = useState(0);
  const [paymentUnavailable, setPaymentUnavailable] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "empty" | "error">(
    bookingAvailable ? "loading" : "error",
  );
  const [message, setMessage] = useState(
    bookingAvailable ? "" : "Pemesanan online memerlukan koneksi API yang aktif.",
  );

  useEffect(() => {
    if (!bookingAvailable) {
      return;
    }
    let active = true;
    getEvent(slug)
      .then(({ event }) => {
        if (!active) {
          return;
        }
        setCategories(event.ticketCategories ?? []);
        const orderLimit = Number(event.max_order_quantity);
        if (!Number.isSafeInteger(orderLimit) || orderLimit <= 0) {
          setMessage("Batas pembelian tiket belum dapat dimuat. Coba muat ulang halaman.");
          setState("error");
          return;
        }
        setMaxOrderQuantity(orderLimit);
        setPaymentUnavailable(event.payment_available !== true);
        setState(event.ticketCategories?.length ? "ready" : "empty");
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }
        setMessage(
          error instanceof ApiError && error.status === 404
            ? "Kategori tiket acara ini belum tersedia."
            : "Kategori tiket belum dapat dimuat. Coba muat ulang halaman.",
        );
        setState("error");
      });

    return () => {
      active = false;
    };
  }, [bookingAvailable, slug]);

  const selected = useMemo(
    () => categories
      .map((category) => ({ category, quantity: quantities[String(category.id)] ?? 0 }))
      .filter((item) => item.quantity > 0),
    [categories, quantities],
  );
  const totalQuantity = selected.reduce((sum, item) => sum + item.quantity, 0);
  const totalPrice = selected.reduce((sum, item) => sum + Number(item.category.price) * item.quantity, 0);
  const excessQuantity = Math.max(0, totalQuantity - maxOrderQuantity);
  const totalLimitMessage = excessQuantity > 0
    ? `Kamu memilih ${totalQuantity} tiket. Maksimal ${maxOrderQuantity} tiket per pesanan. Kurangi ${excessQuantity} tiket untuk melanjutkan.`
    : "";

  function changeQuantity(category: ApiTicketCategory, nextQuantity: number) {
    const categoryId = String(category.id);
    const available = Number(category.available_quantity);
    const categoryMaximum = Number(category.max_per_order);
    const limit = Math.min(categoryMaximum, available, maxOrderQuantity);
    const currentQuantities = quantitiesRef.current;
    const currentQuantity = currentQuantities[categoryId] ?? 0;
    const currentTotal = Object.values(currentQuantities).reduce((sum, quantity) => sum + quantity, 0);
    if (nextQuantity < 0 || (nextQuantity > currentQuantity && nextQuantity > limit)) {
      return;
    }
    if (
      nextQuantity > currentQuantity &&
      currentTotal - currentQuantity + nextQuantity > maxOrderQuantity
    ) {
      setMessage(`Maksimal ${maxOrderQuantity} tiket per pesanan, termasuk gabungan semua kategori.`);
      return;
    }
    setMessage("");
    const nextQuantities = { ...currentQuantities, [categoryId]: nextQuantity };
    quantitiesRef.current = nextQuantities;
    setQuantities(nextQuantities);
  }

  function continueToCheckout() {
    if (selected.length === 0 || selected.some(({ quantity }) => !Number.isInteger(quantity) || quantity < 1)) {
      setMessage("Pilih sedikitnya satu tiket dengan jumlah yang valid.");
      return;
    }
    if (totalQuantity > maxOrderQuantity) {
      setMessage(totalLimitMessage);
      return;
    }

    const params = new URLSearchParams({
      event: slug,
      items: JSON.stringify(selected.map(({ category, quantity }) => ({
        ticketCategoryId: Number(category.id),
        quantity,
      }))),
    });
    router.push(`/checkout?${params.toString()}`);
  }

  return (
    <section aria-labelledby="ticket-selection-title" className={styles.ticketPanel} id="tickets">
      <div className={styles.ticketPanelHeading}>
        <div><p className={styles.eyebrow}>AMANKAN TEMPATMU</p><h2 id="ticket-selection-title">Pilih tiket</h2></div>
        <span><Icon name="shield" /></span>
      </div>
      <p className={styles.ticketNote}>
        {state === "ready"
          ? `Pilih tiket untuk ${eventTitle}. Maksimal ${maxOrderQuantity} tiket per pesanan, termasuk semua kategori.`
          : `Pilih tiket untuk ${eventTitle}.`}
      </p>

      {state === "ready" && paymentUnavailable && (
        <p className={styles.ticketMessage} role="status">
          Status Sandbox: belum dikonfigurasi. Pembayaran sementara belum tersedia.
        </p>
      )}
      {state === "loading" && <p className={styles.ticketMessage} role="status">Memuat kategori tiket...</p>}
      {state === "error" && <p className={styles.ticketMessage} role="alert">{message}</p>}
      {state === "empty" && <p className={styles.ticketMessage} role="status">Belum ada kategori tiket aktif untuk acara ini.</p>}

      {state === "ready" && (
        <div className={styles.ticketTiers}>
          {categories.map((category) => {
            const available = Number(category.available_quantity);
            const categoryMaximum = Number(category.max_per_order);
            const limit = Math.min(categoryMaximum, available, maxOrderQuantity);
            const onSale = isOnSale(category);
            const quantity = quantities[String(category.id)] ?? 0;
            const soldOut = available <= 0 || !onSale;
            return (
              <article className={styles.ticketTier} key={category.id}>
                <div className={styles.tierTitle}>
                  <div>
                    <h3>{category.name}</h3>
                    <span>{category.description || "Akses acara"} · Stok {available}</span>
                  </div>
                  <span className={`${styles.availability} ${soldOut ? styles.soldOut : ""}`}>
                    {available <= 0 ? "Habis" : !onSale ? "Tidak dijual" : "Tersedia"}
                  </span>
                </div>
                <div className={styles.tierBottom}>
                  <strong>{formatRupiah(Number(category.price))}</strong>
                  <div className={styles.quantityControl}>
                    <button
                      aria-label={`Kurangi ${category.name}`}
                      disabled={soldOut || quantity === 0}
                      onClick={() => changeQuantity(category, quantity - 1)}
                      type="button"
                    >−</button>
                    <output aria-label={`Jumlah ${category.name}`}>{quantity}</output>
                    <button
                      aria-label={`Tambah ${category.name}`}
                      disabled={soldOut || quantity >= limit || totalQuantity >= maxOrderQuantity}
                      onClick={() => changeQuantity(category, quantity + 1)}
                      type="button"
                    >+</button>
                  </div>
                </div>
                <p className={styles.limitNote}>
                  {categoryMaximum < maxOrderQuantity
                    ? `Batas kategori: ${Math.min(categoryMaximum, available)} tiket`
                    : `Batas keseluruhan: ${maxOrderQuantity} tiket`}
                </p>
              </article>
            );
          })}
        </div>
      )}

      {selected.length > 0 && (
        <div className={styles.selectedSummary} aria-live="polite">
          <strong>Ringkasan pilihan</strong>
          {selected.map(({ category, quantity }) => (
            <div className={styles.summaryLine} key={category.id}>
              <span>{category.name} × {quantity}</span>
              <span>{formatRupiah(Number(category.price) * quantity)}</span>
            </div>
          ))}
          <div className={styles.summaryTotal}>
            <span>{totalQuantity} / {maxOrderQuantity} tiket maksimum</span>
            <strong>{formatRupiah(totalPrice)}</strong>
          </div>
        </div>
      )}

      {(totalLimitMessage || message) && state === "ready" && (
        <p className={styles.ticketMessage} role="alert">{totalLimitMessage || message}</p>
      )}
      <button
        className={styles.checkoutButton}
        disabled={
          state !== "ready" ||
          selected.length === 0 ||
          totalQuantity > maxOrderQuantity
        }
        onClick={continueToCheckout}
        type="button"
      >
        Lanjutkan ke Checkout <Icon name="arrow-right" />
      </button>
      <div className={styles.secureNote}><Icon name="shield" /><span>Reservasi stok dilakukan saat checkout, bukan saat memilih tiket.</span></div>
    </section>
  );
}
