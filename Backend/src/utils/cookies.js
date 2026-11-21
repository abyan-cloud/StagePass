export function readCookie(request, name) {
  const header = request.headers.cookie;
  if (!header) {
    return undefined;
  }

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== name) {
      continue;
    }
    return part.slice(separator + 1).trim();
  }

  return undefined;
}

export function serializeCookie(name, value, options = {}) {
  const pieces = [`${name}=${value}`];
  pieces.push(`Path=${options.path ?? "/"}`);
  pieces.push("HttpOnly");
  pieces.push(`SameSite=${options.sameSite ?? "Lax"}`);

  if (options.maxAgeSeconds !== undefined) {
    pieces.push(`Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`);
  }
  if (options.secure) {
    pieces.push("Secure");
  }
  return pieces.join("; ");
}
