import { checkInTicket } from "../services/order-service.js";
import { parseCheckIn } from "../validators/auth-validator.js";

export async function checkIn(request, response) {
  const { token } = parseCheckIn(request.body);
  const result = await checkInTicket(request.auth.user.id, token);
  response.status(201).json({ checkIn: result });
}
