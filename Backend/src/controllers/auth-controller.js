import { parseLogin, parseRegistration } from "../validators/auth-validator.js";
import { loginWithPassword, registerCustomer } from "../services/auth-service.js";
import { revokeSession, writeSessionCookie, clearSessionCookie } from "../services/session-service.js";

export async function register(request, response) {
  const input = parseRegistration(request.body);
  const result = await registerCustomer(input);
  writeSessionCookie(response, result.token);
  response.status(201).json({ user: result.user });
}

export async function login(request, response) {
  const input = parseLogin(request.body);
  const result = await loginWithPassword(input);
  writeSessionCookie(response, result.token);
  response.status(200).json({ user: result.user });
}

export function currentUser(request, response) {
  response.status(200).json({ user: request.auth.user });
}

export async function logout(request, response) {
  await revokeSession(request);
  clearSessionCookie(response);
  response.status(204).end();
}
