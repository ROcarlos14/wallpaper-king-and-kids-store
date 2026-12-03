import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { USER_COOKIE_NAME, verifyUserSessionToken } from "./user-auth";

export const ADMIN_COOKIE_NAME = "kidovito_admin_session";

export function getAdminPasscode(): string {
  return process.env.ADMIN_PASSCODE?.trim() || "admin1234";
}

function getSigningSecret(): string {
  return (
    process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH ||
    process.env.ADMIN_PASSCODE ||
    "kidovito_ug_admin_signing_key_2026"
  );
}

export function createAdminSessionToken(): string {
  const payload = `admin:${Date.now()}`;
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("hex");
  return `${Buffer.from(payload).toString("base64url")}.${sig}`;
}

export function verifyAdminSessionToken(token?: string | null): boolean {
  if (!token || !token.includes(".")) return false;
  const [b64, sig] = token.split(".");
  if (!b64 || !sig) return false;
  try {
    const payload = Buffer.from(b64, "base64url").toString("utf-8");
    if (!payload.startsWith("admin:")) return false;
    const expected = crypto
      .createHmac("sha256", getSigningSecret())
      .update(payload)
      .digest("hex");
    const bufA = Buffer.from(sig);
    const bufB = Buffer.from(expected);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

export function isRequestAdminAuthorized(req: NextRequest): boolean {
  const cookieToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (verifyAdminSessionToken(cookieToken)) return true;

  const userToken = req.cookies.get(USER_COOKIE_NAME)?.value;
  const userSession = verifyUserSessionToken(userToken);
  if (userSession?.role === "admin") return true;

  const headerPass = req.headers.get("x-admin-passcode")?.trim();
  if (headerPass && headerPass === getAdminPasscode()) return true;

  return false;
}

export async function isServerComponentAdminAuthorized(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE_NAME)?.value;
  if (verifyAdminSessionToken(token)) return true;

  const userToken = store.get(USER_COOKIE_NAME)?.value;
  const userSession = verifyUserSessionToken(userToken);
  return userSession?.role === "admin";
}
