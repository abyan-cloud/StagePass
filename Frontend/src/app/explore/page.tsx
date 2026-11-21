import { Suspense } from "react";
import { ExploreCatalog } from "./explore-catalog";

async function ExploreContent({ searchParams }: {
  searchParams: Promise<{ q?: string; city?: string; category?: string; month?: string; from?: string; to?: string }>;
}) {
  const params = await searchParams;
  return (
    <ExploreCatalog
      initialCategory={params.category ?? ""}
      initialCity={params.city ?? ""}
      initialEndDate={params.to ?? ""}
      initialMonth={params.month ?? ""}
      initialQuery={params.q ?? ""}
      initialStartDate={params.from ?? ""}
    />
  );
}

export default function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; city?: string; category?: string; month?: string; from?: string; to?: string }>;
}) {
  return (
    <Suspense fallback={<main>Memuat acara…</main>}>
      <ExploreContent searchParams={searchParams} />
    </Suspense>
  );
}
