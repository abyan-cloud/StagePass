import { Suspense } from "react";
import CheckoutFlow from "../checkout-flow";

async function PaymentContent({ searchParams }: {
  searchParams: Promise<{ orderId?: string | string[] }>;
}) {
  const params = await searchParams;
  return (
    <CheckoutFlow
      mode="payment"
      orderId={Array.isArray(params.orderId) ? params.orderId[0] ?? "" : params.orderId ?? ""}
    />
  );
}

export default function PaymentPage({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<p>Memuat pembayaran…</p>}>
      <PaymentContent searchParams={searchParams} />
    </Suspense>
  );
}
