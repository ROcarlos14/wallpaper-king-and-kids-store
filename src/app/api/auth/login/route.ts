import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  getAdminPasscode,
} from "@/lib/admin-auth";
import { findUserWithHashByIdentifier, stripPasswordHash } from "@/lib/db";
import { normalizeUgPhone } from "@/lib/uganda";
import {
  buildAdminUserAccount,
  createUserSessionToken,
  USER_COOKIE_NAME,
  verifyPassword,
} from "@/lib/user-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { identifier, password } = (await req.json()) as {
      identifier?: string;
      password?: string;
    };

    const rawId = (identifier || "").trim();
    const rawPass = password || "";

    if (!rawId || !rawPass) {
      return NextResponse.json(
        { error: "Please enter your email, phone number (or admin username) and password." },
        { status: 400 }
      );
    }

    // 1. Unified Store Administrator Sign-In (`admin` + `admin1234` or configured ADMIN_PASSCODE)
    if (
      rawId.toLowerCase() === "admin" ||
      rawId.toLowerCase() === "admin@wallpaperking.ug"
    ) {
      if (rawPass.trim() !== getAdminPasscode()) {
        return NextResponse.json(
          { error: "Invalid administrator password." },
          { status: 401 }
        );
      }

      const adminUser = buildAdminUserAccount();
      const adminToken = createAdminSessionToken();
      const userToken = createUserSessionToken(adminUser.id, "admin");

      const res = NextResponse.json({
        user: adminUser,
        isAdmin: true,
        redirectTo: "/admin",
      });
      res.cookies.set(ADMIN_COOKIE_NAME, adminToken, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 14,
      });
      res.cookies.set(USER_COOKIE_NAME, userToken, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 14,
      });
      return res;
    }

    // 2. Customer Sign-In via Email OR Phone Number
    const emailLower = rawId.toLowerCase();
    const normalizedPhone = normalizeUgPhone(rawId);

    const found = await findUserWithHashByIdentifier(emailLower, normalizedPhone);
    if (!found) {
      return NextResponse.json(
        { error: "No account found with that email or phone number." },
        { status: 401 }
      );
    }

    if (!found.passwordHash) {
      return NextResponse.json(
        {
          error:
            "This account was created with Google Sign-In. Please click 'Continue with Google' below.",
        },
        { status: 401 }
      );
    }

    if (!verifyPassword(rawPass, found.passwordHash)) {
      return NextResponse.json(
        { error: "Incorrect password. Please try again." },
        { status: 401 }
      );
    }

    const cleanUser = stripPasswordHash(found);
    const token = createUserSessionToken(cleanUser.id, cleanUser.role);
    const res = NextResponse.json({ user: cleanUser, isAdmin: false });
    res.cookies.set(USER_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sign-in failed" },
      { status: 500 }
    );
  }
}
