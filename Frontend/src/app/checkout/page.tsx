import { Suspense } from "react";
import CheckoutFlow from "./checkout-flow";

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

async function CheckoutContent({ searchParams }: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  return (
    <CheckoutFlow
      eventSlug={first(params.event)}
      itemsParam={first(params.items)}
      mode="checkout"
    />
  );
}

export default function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<p>Memuat checkout…</p>}>
      <CheckoutContent searchParams={searchParams} />
    </Suspense>
  );
}
