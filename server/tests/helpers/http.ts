import type { Response as SupertestResponse } from "supertest";

export type CookieJar = Record<string, string>;

// Reads name=value pairs out of a response's Set-Cookie headers (ignoring the
// attributes). Tests must send cookies back manually because Secure cookies are
// not auto-returned over plain HTTP.
export function parseSetCookie(res: SupertestResponse): CookieJar {
  const raw = res.headers["set-cookie"] as unknown as string[] | undefined;
  const jar: CookieJar = {};
  for (const cookie of raw ?? []) {
    const [pair] = cookie.split(";");
    if (!pair) continue;
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const name = pair.slice(0, idx).trim();
    const value = pair.slice(idx + 1);
    jar[name] = value;
  }
  return jar;
}

// Merges newly set cookies over an existing jar (e.g. after a refresh rotation).
export function mergeCookies(jar: CookieJar, res: SupertestResponse): CookieJar {
  return { ...jar, ...parseSetCookie(res) };
}

export function cookieHeader(jar: CookieJar): string {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

// Reads the raw Set-Cookie attribute string for a given cookie name, so flag
// assertions (HttpOnly, SameSite, Path, Secure) can be made.
export function rawCookie(
  res: SupertestResponse,
  name: string,
): string | undefined {
  const raw = res.headers["set-cookie"] as unknown as string[] | undefined;
  return (raw ?? []).find((c) => c.startsWith(`${name}=`));
}
