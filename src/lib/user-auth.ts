import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { DEFAULT_USER_PREFERENCES, findUserById } from "./db";
import { UserAccount, UserRole } from "./types";

export const USER_COOKIE_NAME = "wk_user_session";

function getAuthSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH ||
    process.env.ADMIN_PASSCODE ||
    "wallpaper_king_ug_auth_signing_secret_2026"
  );
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function generateSixDigitCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtpCode(code: string, target: string): string {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(`${target.toLowerCase().trim()}:${code.trim()}`)
    .digest("hex");
}

export function verifyOtpCode(code: string, target: string, expectedHash: string): boolean {
  const actual = hashOtpCode(code, target);
  const a = Buffer.from(actual);
  const b = Buffer.from(expectedHash);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createUserSessionToken(userId: string, role: UserRole): string {
  const payload = JSON.stringify({
    uid: userId,
    role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 30, // 30 days
  });
  const b64 = Buffer.from(payload).toString("base64url");
  const sig = crypto.createHmac("sha256", getAuthSecret()).update(b64).digest("hex");
  return `${b64}.${sig}`;
}

export function verifyUserSessionToken(
  token?: string | null
): { userId: string; role: UserRole } | null {
  if (!token || !token.includes(".")) return null;
  const [b64, sig] = token.split(".");
  if (!b64 || !sig) return null;
  try {
    const expectedSig = crypto
      .createHmac("sha256", getAuthSecret())
      .update(b64)
      .digest("hex");
    const bufA = Buffer.from(sig);
    const bufB = Buffer.from(expectedSig);
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(b64, "base64url").toString("utf-8")) as {
      uid?: string;
      role?: UserRole;
      exp?: number;
    };
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) return null;
    return {
      userId: parsed.uid,
      role: parsed.role === "admin" ? "admin" : "customer",
    };
  } catch {
    return null;
  }
}

export function buildAdminUserAccount(): UserAccount {
  return {
    id: "admin_root",
    name: "Store Administrator",
    email: "admin@wallpaperking.ug",
    phone: "+256708272385",
    role: "admin",
    authProvider: "admin",
    emailVerified: true,
    phoneVerified: true,
    preferences: { ...DEFAULT_USER_PREFERENCES },
    createdAt: new Date().toISOString(),
  };
}

export async function getCurrentUserFromRequest(
  req: NextRequest
): Promise<UserAccount | null> {
  const token = req.cookies.get(USER_COOKIE_NAME)?.value;
  const session = verifyUserSessionToken(token);
  if (!session) return null;
  if (session.role === "admin" && session.userId === "admin_root") {
    return buildAdminUserAccount();
  }
  return findUserById(session.userId);
}

export async function getCurrentUserFromCookies(): Promise<UserAccount | null> {
  const store = await cookies();
  const token = store.get(USER_COOKIE_NAME)?.value;
  const session = verifyUserSessionToken(token);
  if (!session) return null;
  if (session.role === "admin" && session.userId === "admin_root") {
    return buildAdminUserAccount();
  }
  return findUserById(session.userId);
}

export async function dispatchVerificationCodes(params: {
  name: string;
  email: string;
  phone: string;
  emailCode: string;
  phoneCode: string;
}): Promise<{ emailSentLive: boolean; smsSentLive: boolean }> {
  let emailSentLive = false;
  let smsSentLive = false;

  // 1. Live Email via Resend if RESEND_API_KEY is configured
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    try {
      const fromAddr =
        process.env.EMAIL_FROM?.trim() ||
        "Wallpaper King and Kids Store <onboarding@resend.dev>";
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [params.email],
          subject: `${params.emailCode} is your Wallpaper King and Kids Store verification code`,
          html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">
            <h2 style="margin:0 0 12px;color:#0F172A">Verify your email address</h2>
            <p style="color:#475569;font-size:14px">Hi ${params.name}, enter this 6-digit code to verify your email on Wallpaper King and Kids Store:</p>
            <div style="font-size:28px;font-weight:800;letter-spacing:6px;padding:16px;background:#F1F5F9;border-radius:12px;text-align:center;color:#0F172A">${params.emailCode}</div>
            <p style="color:#64748B;font-size:12px;margin-top:16px">Expires in 15 minutes.</p>
          </div>`,
        }),
      });
      emailSentLive = r.ok;
    } catch {
      emailSentLive = false;
    }
  }

  // 2. Live SMS via Africa's Talking if AFRICASTALKING_API_KEY & AFRICASTALKING_USERNAME are configured
  const atKey = process.env.AFRICASTALKING_API_KEY?.trim();
  const atUser = process.env.AFRICASTALKING_USERNAME?.trim();
  if (atKey && atUser) {
    try {
      const body = new URLSearchParams({
        username: atUser,
        to: params.phone,
        message: `Wallpaper King & Kids Store: Your phone verification code is ${params.phoneCode}. Valid for 15 mins.`,
      });
      const r = await fetch("https://api.africastalking.com/version1/messaging", {
        method: "POST",
        headers: {
          apiKey: atKey,
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
      });
      smsSentLive = r.ok;
    } catch {
      smsSentLive = false;
    }
  }

  return { emailSentLive, smsSentLive };
}
