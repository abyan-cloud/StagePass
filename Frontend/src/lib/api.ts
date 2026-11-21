const apiBaseUrl = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:5000/api"
).replace(/\/+$/, "");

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
  ticketCategories?: ApiTicketCategory[];
}

interface EventListResponse {
  events: ApiEvent[];
  pagination: { limit: number; offset: number; total: number };
}

interface EventResponse {
  event: ApiEvent;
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
  items: {
    ticketCategoryId: number | string;
    category: string;
    eventSlug: string;
    eventTitle: string;
    quantity: number;
    unitPrice: number | string;
    lineTotal: number | string;
  }[];
  tickets: { ticketCode: string; status: string; eventSlug: string; eventTitle: string }[];
}

export interface PaymentSimulationResult {
  alreadyPaid?: boolean;
  order?: {
    id?: number | string;
    orderNumber?: string;
    status: string;
    total: number | string;
    currency?: string;
  };
  tickets: { ticketCode: string; qrToken?: string; status?: string }[];
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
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
    const body: unknown = await response.json();
    const message =
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      typeof body.error === "string"
        ? body.error
        : response.statusText;
    throw new ApiError(message, response.status);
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

export function createOrder(items: { ticketCategoryId: number; quantity: number }[]) {
  return apiFetch<{ order: { orderId: number | string; orderNumber: string; status: string; total: string; expiresAt: string } }>("/orders", {
    method: "POST",
    body: JSON.stringify({ items }),
  });
}

export function getOrder(orderId: string) {
  return apiFetch<{ order: ApiOrder }>(`/orders/${encodeURIComponent(orderId)}`);
}

export function simulatePayment(orderId: string) {
  return apiFetch<PaymentSimulationResult>(
    `/orders/${encodeURIComponent(orderId)}/simulate-payment`,
    { method: "POST" },
  );
}

