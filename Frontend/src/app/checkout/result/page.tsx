import { Suspense } from "react";
import CheckoutFlow from "../checkout-flow";

async function CheckoutResultContent({ searchParams }: {
  searchParams: Promise<{ orderId?: string | string[] }>;
}) {
  const params = await searchParams;
  return (
    <CheckoutFlow
      mode="result"
      orderId={Array.isArray(params.orderId) ? params.orderId[0] ?? "" : params.orderId ?? ""}
    />
  );
}

export default function CheckoutResultPage({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<p>Memuat tiket…</p>}>
      <CheckoutResultContent searchParams={searchParams} />
    </Suspense>
  );
}
