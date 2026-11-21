import { HttpError } from "../utils/http-error.js";

export function parseEventFilters(query) {
  const search = typeof query.search === "string" ? query.search.trim() : "";
  const category = typeof query.category === "string" ? query.category.trim() : "";
  const city = typeof query.city === "string"
    ? query.city.trim()
    : typeof query.location === "string"
      ? query.location.trim()
      : "";

  if (search.length > 100 || category.length > 100 || city.length > 100) {
    throw new HttpError(400, "Search filters must not exceed 100 characters", "INVALID_FILTER");
  }

  const limit = query.limit === undefined ? 24 : Number(query.limit);
  const offset = query.offset === undefined ? 0 : Number(query.offset);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new HttpError(400, "Limit must be between 1 and 100", "INVALID_LIMIT");
  }
  if (!Number.isInteger(offset) || offset < 0 || offset > 100000) {
    throw new HttpError(400, "Offset must be between 0 and 100000", "INVALID_OFFSET");
  }

  return { search, category, city, limit, offset };
}

export function parseEventSlug(value) {
  if (typeof value !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) || value.length > 180) {
    throw new HttpError(400, "Event slug is invalid", "INVALID_EVENT_SLUG");
  }
  return value;
}
