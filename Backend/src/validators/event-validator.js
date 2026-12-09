import { HttpError } from "../utils/http-error.js";

const sortOptions = new Set(["date", "price-asc", "price-desc", "title"]);
const maxTicketPrice = 9_999_999_999.99;

function queryString(query, key) {
  const value = query[key];
  if (value === undefined) {
    return "";
  }
  if (typeof value !== "string") {
    throw new HttpError(400, `${key} must be a single value`, "INVALID_FILTER");
  }
  return value.trim();
}

function parseInteger(query, key, fallback, min, max) {
  const value = query[key];
  if (value === undefined) {
    return fallback;
  }
  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    throw new HttpError(400, `${key} must be an integer`, `INVALID_${key.toUpperCase()}`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new HttpError(400, `${key} must be between ${min} and ${max}`, `INVALID_${key.toUpperCase()}`);
  }
  return parsed;
}

function parseDate(value, key) {
  if (!value) {
    return null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new HttpError(400, `${key} must use YYYY-MM-DD`, "INVALID_DATE_FILTER");
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value ||
    Number(value.slice(0, 4)) < 1000
  ) {
    throw new HttpError(400, `${key} is not a valid date`, "INVALID_DATE_FILTER");
  }
  return value;
}

function parsePrice(value, key) {
  if (!value) {
    return null;
  }
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(value) || Number(value) > maxTicketPrice) {
    throw new HttpError(400, `${key} must be a valid ticket price`, "INVALID_PRICE_FILTER");
  }
  return value;
}

export function parseEventFilters(query) {
  const search = queryString(query, "search");
  const categoryValue = queryString(query, "category");
  const category = categoryValue.toLocaleLowerCase("id-ID") === "semua" ? "" : categoryValue;
  const city = queryString(query, "city") || queryString(query, "location");
  const from = parseDate(queryString(query, "from"), "from");
  const to = parseDate(queryString(query, "to"), "to");
  const minPrice = parsePrice(queryString(query, "minPrice"), "minPrice");
  const maxPrice = parsePrice(queryString(query, "maxPrice"), "maxPrice");
  const sortValue = queryString(query, "sort") || "date";

  if (search.length > 100 || category.length > 100 || city.length > 100) {
    throw new HttpError(400, "Search filters must not exceed 100 characters", "INVALID_FILTER");
  }
  if (from && to && from > to) {
    throw new HttpError(400, "The start date must not be after the end date", "INVALID_DATE_RANGE");
  }
  if (minPrice !== null && maxPrice !== null && Number(minPrice) > Number(maxPrice)) {
    throw new HttpError(400, "The minimum price must not exceed the maximum price", "INVALID_PRICE_RANGE");
  }
  if (!sortOptions.has(sortValue)) {
    throw new HttpError(400, "Sort must be date, price-asc, price-desc, or title", "INVALID_SORT");
  }

  const limit = parseInteger(query, "limit", 24, 1, 100);
  const offset = parseInteger(query, "offset", 0, 0, 100000);

  return { search, category, city, from, to, minPrice, maxPrice, sort: sortValue, limit, offset };
}

export function parseEventSlug(value) {
  if (typeof value !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) || value.length > 180) {
    throw new HttpError(400, "Event slug is invalid", "INVALID_EVENT_SLUG");
  }
  return value;
}
