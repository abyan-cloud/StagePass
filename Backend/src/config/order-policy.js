import "./load-env.js";

const maxTicketsPerOrder = Number(process.env.MAX_TICKETS_PER_ORDER ?? 6);
if (!Number.isSafeInteger(maxTicketsPerOrder) || maxTicketsPerOrder < 1 || maxTicketsPerOrder > 50) {
  throw new Error("MAX_TICKETS_PER_ORDER must be an integer between 1 and 50");
}

export const MAX_TICKETS_PER_ORDER = maxTicketsPerOrder;
