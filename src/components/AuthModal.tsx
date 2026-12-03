"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Smartphone,
  User,
  X,
} from "lucide-react";
import { DeliveryZone, UserAccount } from "@/lib/types";
import { AvitoLogo } from "./AvitoLogo";

interface AuthModalProps {
  open: boolean;
  initialMode?: "signin" | "register";
  zones: DeliveryZone[];
  onClose: () => void;
  onAuthSuccess: (user: UserAccount, message?: string) => void;
}

function GoogleGIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.13-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function AuthModal({
  open,
  initialMode = "signin",
  zones,
  onClose,
  onAuthSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<"signin" | "register" | "google_prompt">(initialMode);
  const [regStep, setRegStep] = useState<"details" | "verify">("details");

  // Sign-In state
  const [identifier, setIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showPass, setShowPass] = useState(false);

  // Registration + Dual OTP state
  const [fullName, setFullName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [preferredZoneId, setPreferredZoneId] = useState(
    zones[1]?.id || zones[0]?.id || "zone-kla-central"
  );
  const [challengeId, setChallengeId] = useState("");
  const [formattedPhone, setFormattedPhone] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [phoneCode, setPhoneCode] = useState("");
  const [dispatchedCodes, setDispatchedCodes] = useState<{
    emailCode?: string;
    phoneCode?: string;
  } | null>(null);

  // Google Quick Sign-In state (used when OAuth env credentials aren't configured yet)
  const [googleName, setGoogleName] = useState("");
  const [googleEmail, setGoogleEmail] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setRegStep("details");
      setError(null);
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleContinueWithGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/google?mode=status", { cache: "no-store" });
      const data = (await res.json()) as { oauthConfigured?: boolean };
      if (data.oauthConfigured) {
        window.location.href = "/api/auth/google";
        return;
      }
      setMode("google_prompt");
    } catch {
      setMode("google_prompt");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: googleName.trim(),
          email: googleEmail.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Google sign-in failed");
      onAuthSuccess(data.user, `Signed in as ${data.user.name}`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed");
    } finally {
      setLoading(false);
    }
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password: loginPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign-in failed");

      if (data.redirectTo) {
        onAuthSuccess(data.user, "Signed in as Store Administrator");
        window.location.href = data.redirectTo;
        return;
      }

      onAuthSuccess(data.user, `Welcome back, ${data.user.name.split(" ")[0]}!`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setLoading(false);
    }
  };

  const handleRequestDualOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);

    if (regPassword.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/send-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fullName.trim(),
          email: regEmail.trim(),
          phone: regPhone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send verification codes");

      setChallengeId(data.challengeId);
      setFormattedPhone(data.phone);
      setDispatchedCodes(data.instantDelivery || null);
      setEmailCode("");
      setPhoneCode("");
      setRegStep("verify");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send verification codes");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId,
          name: fullName.trim(),
          email: regEmail.trim(),
          phone: regPhone.trim(),
          password: regPassword,
          emailCode: emailCode.trim(),
          phoneCode: phoneCode.trim(),
          preferences: {
            preferredZoneId,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Verification failed");

      onAuthSuccess(
        data.user,
        `Account verified & created! Welcome, ${data.user.name.split(" ")[0]}.`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="animate-avito-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="animate-avito-modal max-h-[94vh] w-full max-w-md overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#F1F5F9] px-5 py-4">
          <AvitoLogo compact />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0] transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Mode Switcher */}
          {mode !== "google_prompt" && (
            <div className="grid grid-cols-2 rounded-xl bg-[#F1F5F9] p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError(null);
                }}
                className={`rounded-lg py-2 transition cursor-pointer ${
                  mode === "signin"
                    ? "bg-white text-[#0F172A] shadow-2xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setRegStep("details");
                  setError(null);
                }}
                className={`rounded-lg py-2 transition cursor-pointer ${
                  mode === "register"
                    ? "bg-white text-[#0F172A] shadow-2xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-[#FF4053]/25 bg-[#FFF0F2] px-3.5 py-2.5 text-xs font-semibold text-[#C91E32]">
              {error}
            </div>
          )}

          {/* ================= GOOGLE ACCOUNT SIGN-IN STEP ================= */}
          {mode === "google_prompt" && (
            <form onSubmit={handleGoogleQuickSubmit} className="space-y-3.5">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>

              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E2E8F0] bg-white shadow-2xs">
                  <GoogleGIcon />
                </div>
                <div>
                  <h2 id="auth-modal-title" className="text-base font-bold text-[#0F172A]">
                    Continue with Google
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Enter your Google account details to sign in instantly
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Google Email Address *
                </label>
                <input
                  required
                  type="email"
                  value={googleEmail}
                  onChange={(e) => setGoogleEmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#00AAFF] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={googleName}
                  onChange={(e) => setGoogleName(e.target.value)}
                  placeholder="e.g. Sarah Namukasa"
                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#00AAFF] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] py-2.5 text-sm font-bold text-white transition cursor-pointer"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleGIcon />}
                Continue as Google User
              </button>
            </form>
          )}

          {/* ================= SIGN IN FORM ================= */}
          {mode === "signin" && (
            <div className="space-y-4">
              <div>
                <h2 id="auth-modal-title" className="text-lg font-bold text-[#0F172A]">
                  Welcome back
                </h2>
                <p className="text-xs text-[#64748B]">
                  Sign in with your email, phone number, or Google account
                </p>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleContinueWithGoogle}
                className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] py-2.5 px-4 text-xs sm:text-sm font-semibold text-[#0F172A] shadow-2xs transition cursor-pointer"
              >
                <GoogleGIcon />
                <span>Continue with Google</span>
              </button>

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-[#E2E8F0]" />
                <span className="mx-3 shrink-0 text-[11px] font-medium text-[#94A3B8]">
                  or with email / phone
                </span>
                <div className="flex-grow border-t border-[#E2E8F0]" />
              </div>

              <form onSubmit={handleSignInSubmit} className="space-y-3">
                <div>
                  <label
                    htmlFor="signin-identifier"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Email, Phone Number, or Username
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
                    <input
                      id="signin-identifier"
                      required
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Email, +256 7..., or username"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] py-2.5 pr-3 pl-9 text-sm text-[#0F172A] focus:border-[#00AAFF] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signin-password"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
                    <input
                      id="signin-password"
                      required
                      type={showPass ? "text" : "password"}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] py-2.5 pr-10 pl-9 text-sm text-[#0F172A] focus:border-[#00AAFF] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? "Hide password" : "Show password"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] py-2.5 text-sm font-bold text-white transition cursor-pointer"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Sign In
                </button>
              </form>
            </div>
          )}

          {/* ================= CREATE ACCOUNT (STEP 1: DETAILS) ================= */}
          {mode === "register" && regStep === "details" && (
            <div className="space-y-3.5">
              <div>
                <h2 id="auth-modal-title" className="text-lg font-bold text-[#0F172A]">
                  Create your personal account
                </h2>
                <p className="text-xs text-[#64748B]">
                  Both your email and phone number will be verified before creating your account
                </p>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleContinueWithGoogle}
                className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] py-2.5 px-4 text-xs sm:text-sm font-semibold text-[#0F172A] shadow-2xs transition cursor-pointer"
              >
                <GoogleGIcon />
                <span>Sign up with Google</span>
              </button>

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-[#E2E8F0]" />
                <span className="mx-3 shrink-0 text-[11px] font-medium text-[#94A3B8]">
                  or register with email &amp; phone
                </span>
                <div className="flex-grow border-t border-[#E2E8F0]" />
              </div>

              <form onSubmit={handleRequestDualOtp} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Full Name *
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
                    <input
                      required
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Sarah Namukasa"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] py-2 pr-3 pl-9 text-sm text-[#0F172A] focus:border-[#00AAFF] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Email Address *
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
                    <input
                      required
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="sarah@example.com"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] py-2 pr-3 pl-9 text-sm text-[#0F172A] focus:border-[#00AAFF] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Phone Number *
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
                    <input
                      required
                      type="tel"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="+256 708 272385 or 0772 123 456"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] py-2 pr-3 pl-9 text-sm text-[#0F172A] focus:border-[#00AAFF] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Password *
                    </label>
                    <input
                      required
                      minLength={6}
                      type="password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Min. 6 characters"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#00AAFF] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Default Delivery Area
                    </label>
                    <select
                      value={preferredZoneId}
                      onChange={(e) => setPreferredZoneId(e.target.value)}
                      className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-2 text-xs font-medium text-[#0F172A] focus:border-[#00AAFF] focus:bg-white focus:outline-none"
                    >
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] py-2.5 text-sm font-bold text-white transition cursor-pointer"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  Send Verification Codes
                </button>
              </form>
            </div>
          )}

          {/* ================= CREATE ACCOUNT (STEP 2: DUAL EMAIL + PHONE OTP) ================= */}
          {mode === "register" && regStep === "verify" && (
            <form onSubmit={handleVerifyAndRegister} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setRegStep("details");
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Edit email or phone
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleRequestDualOtp()}
                  className="text-xs font-semibold text-[#0284C7] hover:underline cursor-pointer"
                >
                  Resend codes
                </button>
              </div>

              <div>
                <h2 id="auth-modal-title" className="text-lg font-bold text-[#0F172A]">
                  Verify your email &amp; phone
                </h2>
                <p className="text-xs text-[#64748B]">
                  Enter both 6-digit verification codes sent to{" "}
                  <strong className="text-[#0F172A]">{regEmail}</strong> and{" "}
                  <strong className="text-[#0F172A]">{formattedPhone}</strong>.
                </p>
              </div>

              {/* Instant Verification Dispatch Notification */}
              {(dispatchedCodes?.emailCode || dispatchedCodes?.phoneCode) && (
                <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#0369A1]">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      Verification Codes Dispatched
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (dispatchedCodes.emailCode) setEmailCode(dispatchedCodes.emailCode);
                        if (dispatchedCodes.phoneCode) setPhoneCode(dispatchedCodes.phoneCode);
                      }}
                      className="rounded-md bg-white border border-[#BAE6FD] px-2 py-0.5 text-[11px] font-semibold text-[#0284C7] hover:bg-[#E0F2FE] cursor-pointer"
                    >
                      Auto-fill codes
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    {dispatchedCodes.emailCode && (
                      <div className="rounded-lg bg-white px-2.5 py-1.5 border border-[#E0F2FE]">
                        <div className="text-[10px] text-[#64748B]">Email Inbox Code</div>
                        <div className="font-mono text-sm font-extrabold tracking-widest text-[#0F172A]">
                          {dispatchedCodes.emailCode}
                        </div>
                      </div>
                    )}
                    {dispatchedCodes.phoneCode && (
                      <div className="rounded-lg bg-white px-2.5 py-1.5 border border-[#E0F2FE]">
                        <div className="text-[10px] text-[#64748B]">SMS / Phone Code</div>
                        <div className="font-mono text-sm font-extrabold tracking-widest text-[#0F172A]">
                          {dispatchedCodes.phoneCode}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="otp-email"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#334155] mb-1"
                >
                  <Mail className="h-3.5 w-3.5 text-[#0284C7]" />
                  <span>6-Digit Email Verification Code *</span>
                </label>
                <input
                  id="otp-email"
                  required
                  inputMode="numeric"
                  maxLength={6}
                  value={emailCode}
                  onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-center font-mono text-base font-extrabold tracking-[0.35em] text-[#0F172A] focus:border-[#00AAFF] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="otp-phone"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#334155] mb-1"
                >
                  <Smartphone className="h-3.5 w-3.5 text-[#027A32]" />
                  <span>6-Digit Phone Verification Code *</span>
                </label>
                <input
                  id="otp-phone"
                  required
                  inputMode="numeric"
                  maxLength={6}
                  value={phoneCode}
                  onChange={(e) => setPhoneCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-center font-mono text-base font-extrabold tracking-[0.35em] text-[#0F172A] focus:border-[#00AAFF] focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading || emailCode.length !== 6 || phoneCode.length !== 6}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] disabled:opacity-50 py-2.5 text-sm font-bold text-white transition cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                Verify Both &amp; Create Account
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
