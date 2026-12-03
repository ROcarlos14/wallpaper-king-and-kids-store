import { NextRequest, NextResponse } from "next/server";
import { upsertGoogleUserRecord } from "@/lib/db";
import { createUserSessionToken, USER_COOKIE_NAME } from "@/lib/user-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expectedState = req.cookies.get("wk_google_oauth_state")?.value;

  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(new URL("/?auth_error=google_state", req.url));
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL("/?auth_error=google_config", req.url));
  }

  try {
    const redirectUri = `${url.origin}/api/auth/google/callback`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }).toString(),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(new URL("/?auth_error=google_token", req.url));
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return NextResponse.redirect(new URL("/?auth_error=google_token", req.url));
    }

    const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!profileRes.ok) {
      return NextResponse.redirect(new URL("/?auth_error=google_profile", req.url));
    }

    const profile = (await profileRes.json()) as {
      email?: string;
      name?: string;
      picture?: string;
    };
    if (!profile.email) {
      return NextResponse.redirect(new URL("/?auth_error=google_email", req.url));
    }

    const user = await upsertGoogleUserRecord({
      emailLower: profile.email.toLowerCase(),
      name: profile.name || profile.email.split("@")[0],
      avatarUrl: profile.picture,
    });

    const sessionToken = createUserSessionToken(user.id, user.role);
    const res = NextResponse.redirect(new URL("/", req.url));
    res.cookies.delete("wk_google_oauth_state");
    res.cookies.set(USER_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    return NextResponse.redirect(new URL("/?auth_error=google_callback", req.url));
  }
}
