import { NextRequest, NextResponse } from "next/server";
import {
  checkEmailOrPhoneTaken,
  consumeVerificationChallenge,
  createCustomerUserRecord,
  getVerificationChallengeById,
  incrementChallengeAttempts,
} from "@/lib/db";
import { UserPreferences } from "@/lib/types";
import { normalizeUgPhone } from "@/lib/uganda";
import {
  createUserSessionToken,
  hashPassword,
  USER_COOKIE_NAME,
  verifyOtpCode,
} from "@/lib/user-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      challengeId?: string;
      name?: string;
      email?: string;
      phone?: string;
      password?: string;
      emailCode?: string;
      phoneCode?: string;
      preferences?: Partial<UserPreferences>;
    };

    const challengeId = (body.challengeId || "").trim();
    const name = (body.name || "").trim();
    const emailLower = (body.email || "").trim().toLowerCase();
    const normalizedPhone = normalizeUgPhone(body.phone || "");
    const password = body.password || "";
    const emailCode = (body.emailCode || "").replace(/\s+/g, "");
    const phoneCode = (body.phoneCode || "").replace(/\s+/g, "");

    if (!challengeId || !name || !emailLower || !normalizedPhone) {
      return NextResponse.json(
        { error: "Missing registration or verification details." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    if (!/^\d{6}$/.test(emailCode) || !/^\d{6}$/.test(phoneCode)) {
      return NextResponse.json(
        { error: "Please enter both 6-digit verification codes (email and phone)." },
        { status: 400 }
      );
    }

    const challenge = await getVerificationChallengeById(challengeId);
    if (!challenge) {
      return NextResponse.json(
        { error: "Verification session expired or not found. Please request new codes." },
        { status: 400 }
      );
    }

    if (new Date(challenge.expiresAt).getTime() < Date.now()) {
      await consumeVerificationChallenge(challengeId);
      return NextResponse.json(
        { error: "Verification codes have expired. Please request new codes." },
        { status: 400 }
      );
    }

    if (challenge.attempts >= 8) {
      await consumeVerificationChallenge(challengeId);
      return NextResponse.json(
        { error: "Too many incorrect attempts. Please request new verification codes." },
        { status: 429 }
      );
    }

    if (challenge.email !== emailLower || challenge.phone !== normalizedPhone) {
      return NextResponse.json(
        { error: "Email or phone number changed after sending codes. Please resend verification codes." },
        { status: 400 }
      );
    }

    const isEmailValid = verifyOtpCode(emailCode, emailLower, challenge.emailCodeHash);
    const isPhoneValid = verifyOtpCode(phoneCode, normalizedPhone, challenge.phoneCodeHash);

    if (!isEmailValid || !isPhoneValid) {
      await incrementChallengeAttempts(challengeId);
      if (!isEmailValid && !isPhoneValid) {
        return NextResponse.json(
          { error: "Both the email code and phone SMS code are incorrect." },
          { status: 400 }
        );
      }
      return NextResponse.json(
        {
          error: !isEmailValid
            ? "The email verification code is incorrect."
            : "The phone verification code is incorrect.",
        },
        { status: 400 }
      );
    }

    const { emailTaken, phoneTaken } = await checkEmailOrPhoneTaken(
      emailLower,
      normalizedPhone
    );
    if (emailTaken || phoneTaken) {
      return NextResponse.json(
        { error: "An account with this email or phone number already exists." },
        { status: 409 }
      );
    }

    const user = await createCustomerUserRecord({
      name,
      emailLower,
      normalizedPhone,
      passwordHash: hashPassword(password),
      authProvider: "credentials",
      emailVerified: true,
      phoneVerified: true,
      preferences: body.preferences,
    });

    await consumeVerificationChallenge(challengeId);

    const sessionToken = createUserSessionToken(user.id, "customer");
    const res = NextResponse.json({ user }, { status: 201 });
    res.cookies.set(USER_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not create account" },
      { status: 500 }
    );
  }
}
