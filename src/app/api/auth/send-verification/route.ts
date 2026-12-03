import { NextRequest, NextResponse } from "next/server";
import {
  checkEmailOrPhoneTaken,
  createVerificationChallengeRecord,
} from "@/lib/db";
import { normalizeUgPhone } from "@/lib/uganda";
import {
  dispatchVerificationCodes,
  generateSixDigitCode,
  hashOtpCode,
} from "@/lib/user-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      name?: string;
      email?: string;
      phone?: string;
    };

    const name = (body.name || "").trim();
    const emailLower = (body.email || "").trim().toLowerCase();
    const rawPhone = (body.phone || "").trim();

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "Please enter your full name." },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower) || emailLower === "admin@wallpaperking.ug") {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const normalizedPhone = normalizeUgPhone(rawPhone);
    const phoneDigits = normalizedPhone.replace(/\D/g, "");
    if (phoneDigits.length < 9 || phoneDigits.length > 15) {
      return NextResponse.json(
        { error: "Please enter a valid phone number (e.g. +256 708 272385 or 0772 123 456)." },
        { status: 400 }
      );
    }

    const { emailTaken, phoneTaken } = await checkEmailOrPhoneTaken(
      emailLower,
      normalizedPhone
    );
    if (emailTaken) {
      return NextResponse.json(
        { error: "An account with this email address already exists. Please sign in instead." },
        { status: 409 }
      );
    }
    if (phoneTaken) {
      return NextResponse.json(
        { error: "An account with this phone number already exists. Please sign in instead." },
        { status: 409 }
      );
    }

    const emailCode = generateSixDigitCode();
    let phoneCode = generateSixDigitCode();
    if (phoneCode === emailCode) {
      phoneCode = generateSixDigitCode();
    }

    const challenge = await createVerificationChallengeRecord({
      emailLower,
      normalizedPhone,
      emailCodeHash: hashOtpCode(emailCode, emailLower),
      phoneCodeHash: hashOtpCode(phoneCode, normalizedPhone),
      ttlMinutes: 15,
    });

    const { emailSentLive, smsSentLive } = await dispatchVerificationCodes({
      name,
      email: emailLower,
      phone: normalizedPhone,
      emailCode,
      phoneCode,
    });

    return NextResponse.json({
      challengeId: challenge.id,
      email: emailLower,
      phone: normalizedPhone,
      expiresAt: challenge.expiresAt,
      emailSentLive,
      smsSentLive,
      // Delivered to in-app notification banner when external SMTP/SMS provider keys aren't configured
      instantDelivery: {
        emailCode: emailSentLive ? undefined : emailCode,
        phoneCode: smsSentLive ? undefined : phoneCode,
      },
    });
  } catch (err) {
    console.error("Send verification error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not send verification codes" },
      { status: 500 }
    );
  }
}
