const configuredApiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
if (process.env.NODE_ENV === "production" && !configuredApiBaseUrl) {
  throw new Error("NEXT_PUBLIC_API_BASE_URL must be configured for production");
}
const apiBaseUrl = (
  configuredApiBaseUrl ?? "http://localhost:5000/api"
).replace(/\/+$/, "");
const parsedApiBaseUrl = new URL(apiBaseUrl);
if (process.env.NODE_ENV === "production") {
  if (
    parsedApiBaseUrl.protocol !== "https:" ||
    parsedApiBaseUrl.username ||
    parsedApiBaseUrl.password ||
    parsedApiBaseUrl.search ||
    parsedApiBaseUrl.hash
  ) {
    throw new Error("NEXT_PUBLIC_API_BASE_URL must be a public HTTPS URL in production");
  }
}

export interface AuthUser {
  id: number | string;
  name: string;
  email: string;
  role: string;
}

interface AuthResponse {
  user: AuthUser;
}

export interface ApiTicketCategory {
  id: number | string;
  name: string;
  description: string;
  price: number | string;
  quantity_total: number | string;
  available_quantity: number | string;
  max_per_order: number | string;
  sales_start_at: string | null;
  sales_end_at: string | null;
}

export interface ApiEvent {
  id: number | string;
  slug: string;
  title: string;
  description: string;
  category: string;
  starts_at: string;
  ends_at: string;
  venue: string;
  city: string;
  address: string;
  starting_price?: number | string | null;
  available_tickets?: number | string;
}

export interface ApiEventDetail extends ApiEvent {
  max_order_quantity: number;
  payment_available: boolean;
  ticketCategories: ApiTicketCategory[];
}

interface EventListResponse {
  events: ApiEvent[];
  pagination: { limit: number; offset: number; total: number };
}

interface EventResponse {
  event: ApiEventDetail;
}

export interface ApiOrder {
  id: number | string;
  orderId?: number | string;
  orderNumber: string;
  status: string;
  currency: string;
  subtotal: number | string;
  total: number | string;
  expiresAt: string | null;
  createdAt: string;
  items: {
    ticketCategoryId: number | string;
    category: string;
    eventSlug: string;
    eventTitle: string;
    eventCategory?: string;
    startsAt?: string;
    venue?: string;
    city?: string;
    quantity: number;
    unitPrice: number | string;
    lineTotal: number | string;
  }[];
  tickets: {
    ticketCode: string;
    status: string;
    eventSlug: string;
    eventTitle: string;
    ticketCategoryId?: number | string;
    category?: string;
    seatingType?: "NUMBERED" | "STANDING";
    seatBlock?: string | null;
    seatRow?: string | null;
    seatNumber?: string | null;
    seatLabel?: string | null;
  }[];
}

export interface CheckInResult {
  ticketCode: string;
  status: "VALID" | "ALREADY_USED" | "INVALID";
  eventId: number | string;
  eventName: string;
  eventSlug: string;
  category: string;
  ownerName: string;
  seatingType: "NUMBERED" | "STANDING";
  seat: {
    block: string;
    row: string;
    number: string;
    label: string;
  } | null;
  checkedInAt: string | null;
  checkedInBy: string | null;
}

export interface PaymentTransactionResult {
  alreadyPaid?: boolean;
  order: {
    id: number | string;
    orderNumber: string;
    status: string;
    total: number | string;
    currency: string;
    expiresAt: string | null;
  };
  payment: {
    provider: string;
    status: string;
    redirectUrl: string | null;
    enabledMethods?: string[];
  } | null;
}

export type SimulatedPaymentMethod =
  | "BANK_TRANSFER_BCA"
  | "BANK_TRANSFER_MANDIRI"
  | "BANK_TRANSFER_BNI"
  | "BANK_TRANSFER_BRI"
  | "EWALLET_GOPAY"
  | "EWALLET_OVO"
  | "EWALLET_DANA"
  | "EWALLET_SHOPEEPAY"
  | "QRIS"
  | "CARD";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(
    `${apiBaseUrl}/${path.replace(/^\/+/, "")}`,
    {
      ...init,
      headers,
      credentials: "include",
    },
  );

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const message =
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      typeof body.error === "string"
        ? body.error
        : response.statusText;
    const code =
      typeof body === "object" &&
      body !== null &&
      "code" in body &&
      typeof body.code === "string"
        ? body.code
        : undefined;
    throw new ApiError(message, response.status, code);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function getCurrentUser() {
  return apiFetch<AuthResponse>("/auth/me");
}

export function registerCustomer(input: {
  name: string;
  email: string;
  password: string;
}) {
  return apiFetch<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function login(input: { email: string; password: string }) {
  return apiFetch<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function logout() {
  return apiFetch<void>("/auth/logout", { method: "POST" });
}

export function getEvents(filters: {
  search?: string;
  category?: string;
  city?: string;
  from?: string;
  to?: string;
  minPrice?: number | string;
  maxPrice?: number | string;
  sort?: "date" | "price-asc" | "price-desc" | "title";
  limit?: number;
  offset?: number;
} = {}, signal?: AbortSignal) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== "") {
      query.set(key, String(value));
    }
  }
  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  return apiFetch<EventListResponse>(`/events${suffix}`, { signal });
}

export function getEvent(slug: string) {
  return apiFetch<EventResponse>(`/events/${encodeURIComponent(slug)}`);
}

export function createOrder(
  items: { ticketCategoryId: number; quantity: number }[],
  idempotencyKey: string,
) {
  return apiFetch<{ order: { orderId: number | string; orderNumber: string; status: string; total: string; expiresAt: string } }>("/orders", {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ items }),
  });
}

export function getOrder(orderId: string) {
  return apiFetch<{ order: ApiOrder }>(`/orders/${encodeURIComponent(orderId)}`);
}

export function getOrderHistory() {
  return apiFetch<{ orders: ApiOrder[] }>("/orders");
}

export function createPayment(orderId: string) {
  return apiFetch<PaymentTransactionResult>(
    `/orders/${encodeURIComponent(orderId)}/payments`,
    { method: "POST" },
  );
}

export function simulatePayment(
  orderId: string,
  paymentMethod: SimulatedPaymentMethod,
) {
  return apiFetch<{
    received: boolean;
    alreadyPaid?: boolean;
    orderStatus: string;
    reconciliationRequired: boolean;
  }>(
    `/orders/${encodeURIComponent(orderId)}/payments/simulate`,
    { method: "POST", body: JSON.stringify({ paymentMethod }) },
  );
}

export function getPaymentStatus(orderId: string) {
  return apiFetch<{ order: ApiOrder; payment: {
    status: string;
    paymentMethod: string | null;
    providerStatus: string | null;
    redirectUrl: string | null;
    qrData: string | null;
    virtualAccount: string | null;
    expiresAt: string | null;
    paidAt: string | null;
    reconciliationRequired: boolean;
  } | null; available: boolean; simulateAvailable: boolean }>(
    `/orders/${encodeURIComponent(orderId)}/payments/status`,
  );
}

export function checkInTicket(ticketCode: string) {
  return apiFetch<{ checkIn: CheckInResult }>("/check-ins", {
    method: "POST",
    body: JSON.stringify({ ticketCode }),
  });
}

