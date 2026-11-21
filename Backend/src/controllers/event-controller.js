import { getEventDetail, listEvents } from "../services/event-service.js";
import { parseEventFilters, parseEventSlug } from "../validators/event-validator.js";
import { HttpError } from "../utils/http-error.js";

export async function getEvents(request, response) {
  const filters = parseEventFilters(request.query);
  const result = await listEvents(filters);
  response.status(200).json(result);
}

export async function getEvent(request, response) {
  const slug = parseEventSlug(request.params.slug);
  const event = await getEventDetail(slug);
  if (!event) {
    throw new HttpError(404, "Event not found", "EVENT_NOT_FOUND");
  }
  response.status(200).json({ event });
}
