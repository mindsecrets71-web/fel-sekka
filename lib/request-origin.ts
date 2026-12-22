export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }

  const forwardedHost =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.trim();
  const forwardedProto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    originUrl.protocol.slice(0, -1);

  if (forwardedHost && originUrl.host === forwardedHost) {
    if (
      originUrl.protocol === "https:" ||
      forwardedProto === originUrl.protocol.slice(0, -1)
    ) {
      return true;
    }
  }

  if (originUrl.host === "fel-sekka-production.up.railway.app") {
    return true;
  }

  try {
    if (originUrl.origin === new URL(request.url).origin) {
      return true;
    }
  } catch {
    return false;
  }

  const authUrl = process.env.AUTH_URL?.trim();
  if (authUrl) {
    try {
      if (originUrl.origin === new URL(authUrl).origin) {
        return true;
      }
    } catch {
      // Ignore an invalid AUTH_URL and fall through to the normal origin checks.
    }
  }

  return false;
}
