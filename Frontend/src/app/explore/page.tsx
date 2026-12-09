import { Suspense } from "react";
import { ExploreCatalog } from "./explore-catalog";

async function ExploreContent({ searchParams }: {
  searchParams: Promise<{
    q?: string;
    city?: string;
    category?: string;
    month?: string;
    from?: string;
    to?: string;
    minPrice?: string;
    maxPrice?: string;
    status?: string;
    sort?: string;
  }>;
}) {
  const params = await searchParams;
  return (
    <ExploreCatalog
      initialCategory={params.category ?? ""}
      initialCity={params.city ?? ""}
      initialEndDate={params.to ?? ""}
      initialAvailability={params.status ?? ""}
      initialMaximumPrice={params.maxPrice ?? ""}
      initialMinimumPrice={params.minPrice ?? ""}
      initialMonth={params.month ?? ""}
      initialQuery={params.q ?? ""}
      initialSort={params.sort ?? ""}
      initialStartDate={params.from ?? ""}
    />
  );
}

export default function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    city?: string;
    category?: string;
    month?: string;
    from?: string;
    to?: string;
    minPrice?: string;
    maxPrice?: string;
    status?: string;
    sort?: string;
  }>;
}) {
  return (
    <Suspense fallback={<main>Memuat acara…</main>}>
      <ExploreContent searchParams={searchParams} />
    </Suspense>
  );
}
