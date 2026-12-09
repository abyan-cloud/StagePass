import { checkInTicket } from "../services/order-service.js";
import { parseCheckIn } from "../validators/auth-validator.js";

export async function checkIn(request, response) {
  const { identifier } = parseCheckIn(request.body);
  const result = await checkInTicket(
    request.auth.user.id,
    identifier,
    request.auth.role,
  );
  response.status(result.status === "VALID" ? 201 : 200).json({ checkIn: result });
}
