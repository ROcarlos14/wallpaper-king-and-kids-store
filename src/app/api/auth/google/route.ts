import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { upsertGoogleUserRecord } from "@/lib/db";
import { createUserSessionToken, USER_COOKIE_NAME } from "@/lib/user-auth";

export const dynamic = "force-dynamic";

function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  if (url.searchParams.get("mode") === "status") {
    return NextResponse.json({ oauthConfigured: isGoogleOAuthConfigured() });
  }

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(new URL("/?google_setup=inline", req.url));
  }

  const clientId = process.env.GOOGLE_CLIENT_ID!.trim();
  const redirectUri = `${url.origin}/api/auth/google/callback`;
  const state = crypto.randomBytes(16).toString("hex");

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("prompt", "select_account");

  const res = NextResponse.redirect(authUrl.toString());
  res.cookies.set("wk_google_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      credential?: string;
      email?: string;
      name?: string;
      avatarUrl?: string;
    };

    let emailLower = "";
    let displayName = "";
    let avatarUrl: string | undefined;

    if (body.credential) {
      // Verify Google Identity Services ID token with Google's tokeninfo endpoint
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(body.credential)}`
      );
      if (!verifyRes.ok) {
        return NextResponse.json(
          { error: "Google token verification failed." },
          { status: 401 }
        );
      }
      const tokenInfo = (await verifyRes.json()) as {
        email?: string;
        name?: string;
        picture?: string;
        email_verified?: string | boolean;
      };
      if (!tokenInfo.email) {
        return NextResponse.json(
          { error: "Google account did not provide an email address." },
          { status: 400 }
        );
      }
      emailLower = tokenInfo.email.toLowerCase();
      displayName = tokenInfo.name || emailLower.split("@")[0];
      avatarUrl = tokenInfo.picture;
    } else {
      emailLower = (body.email || "").trim().toLowerCase();
      displayName = (body.name || "").trim();
      avatarUrl = body.avatarUrl;

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
        return NextResponse.json(
          { error: "Please enter a valid Google email address." },
          { status: 400 }
        );
      }
      if (!displayName) {
        displayName = emailLower
          .split("@")[0]
          .replace(/[._-]+/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase());
      }
    }

    const user = await upsertGoogleUserRecord({
      emailLower,
      name: displayName,
      avatarUrl,
    });

    const sessionToken = createUserSessionToken(user.id, user.role);
    const res = NextResponse.json({ user });
    res.cookies.set(USER_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err) {
    console.error("Google sign-in error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Google sign-in failed" },
      { status: 500 }
    );
  }
}
