import assert from "node:assert/strict";
import test from "node:test";
import { parseEventFilters } from "../../src/validators/event-validator.js";
import { HttpError } from "../../src/utils/http-error.js";

test("event filters parse dates, prices, city aliases, and supported sorting", () => {
  assert.deepEqual(
    parseEventFilters({
      location: " Bandung ",
      from: "2026-12-01",
      to: "2026-12-31",
      minPrice: "280000",
      maxPrice: "450000",
      sort: "price-asc",
      limit: "10",
      offset: "20",
    }),
    {
      search: "",
      category: "",
      city: "Bandung",
      from: "2026-12-01",
      to: "2026-12-31",
      minPrice: "280000",
      maxPrice: "450000",
      sort: "price-asc",
      limit: 10,
      offset: 20,
    },
  );
});

test("event filters reject invalid or reversed date and price ranges", () => {
  const invalidFilters = [
    { from: "2026-02-30" },
    { from: "2026-12-31", to: "2026-12-01" },
    { minPrice: "-1" },
    { minPrice: "450000", maxPrice: "280000" },
    { sort: "random" },
    { limit: ["10"] },
  ];

  for (const filters of invalidFilters) {
    assert.throws(
      () => parseEventFilters(filters),
      (error) => error instanceof HttpError && error.status === 400,
    );
  }
});
