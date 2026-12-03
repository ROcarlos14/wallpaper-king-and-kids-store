import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  getAdminPasscode,
  isRequestAdminAuthorized,
} from "@/lib/admin-auth";
import {
  buildAdminUserAccount,
  createUserSessionToken,
  USER_COOKIE_NAME,
} from "@/lib/user-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return NextResponse.json({
    authenticated: isRequestAdminAuthorized(req),
    usingDefaultPasscode: !process.env.ADMIN_PASSCODE?.trim(),
  });
}

export async function POST(req: NextRequest) {
  try {
    const { username, passcode } = (await req.json()) as {
      username?: string;
      passcode?: string;
    };

    if (
      username !== undefined &&
      username.trim().toLowerCase() !== "admin" &&
      username.trim().toLowerCase() !== "admin@wallpaperking.ug"
    ) {
      return NextResponse.json(
        { error: "Invalid administrator username or password." },
        { status: 401 }
      );
    }

    if (!passcode || passcode.trim() !== getAdminPasscode()) {
      return NextResponse.json(
        { error: "Invalid administrator username or password." },
        { status: 401 }
      );
    }

    const adminUser = buildAdminUserAccount();
    const token = createAdminSessionToken();
    const userToken = createUserSessionToken(adminUser.id, "admin");
    const res = NextResponse.json({ authenticated: true, user: adminUser });
    res.cookies.set(ADMIN_COOKIE_NAME, token, {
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
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ authenticated: false });
  res.cookies.delete(ADMIN_COOKIE_NAME);
  res.cookies.delete(USER_COOKIE_NAME);
  return res;
}
