import { spawn } from "child_process";

const PORT = 3161;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function extractCookieHeader(res) {
  const setCookies =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [res.headers.get("set-cookie") || ""];
  return setCookies
    .filter(Boolean)
    .map((c) => c.split(";")[0])
    .join("; ");
}

const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)],
  {
    stdio: "inherit",
    env: { ...process.env, NODE_ENV: "production", NEXT_TEST_BUILD: "1" },
  }
);

try {
  for (let i = 0; i < 35; i++) {
    try {
      const r = await fetch(`${BASE}/api/catalog`);
      if (r.ok) break;
    } catch {}
    if (i === 34) throw new Error("Server failed to start");
    await sleep(800);
  }

  // 1. Verify "Staff Admin" button is gone from footer & "Sign in" is in header
  const homeHtml = await (await fetch(`${BASE}/`)).text();
  if (homeHtml.includes("Staff Admin")) {
    throw new Error("Footer still contains 'Staff Admin' button!");
  }
  if (!homeHtml.includes("Sign in")) {
    throw new Error("Header is missing 'Sign in' trigger!");
  }
  console.log("✅ 1. Footer 'Staff Admin' button removed & header 'Sign in' verified");

  // 2. Verify Unified Admin Sign-In (`admin` + `admin1234` via /api/auth/login) -> /admin access
  const adminLoginRes = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "admin", password: "admin1234" }),
  });
  const adminLoginJson = await adminLoginRes.json();
  if (
    !adminLoginRes.ok ||
    adminLoginJson.redirectTo !== "/admin" ||
    adminLoginJson.user?.role !== "admin"
  ) {
    throw new Error(`Admin login via /api/auth/login failed: ${JSON.stringify(adminLoginJson)}`);
  }
  const adminCookies = extractCookieHeader(adminLoginRes);
  const adminSsr = await fetch(`${BASE}/admin`, { headers: { Cookie: adminCookies } });
  const adminHtml = await adminSsr.text();
  if (!adminSsr.ok || !adminHtml.includes("Store Manager")) {
    throw new Error("Admin cookies from unified /api/auth/login could not access /admin!");
  }
  console.log("✅ 2. Unified Sign-In as 'admin' / 'admin1234' grants full Store Manager access");

  // 3. Verify Dual Email + Phone OTP Verification BEFORE Account Creation
  const otpRes = await fetch(`${BASE}/api/auth/send-verification`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Sarah Namukasa",
      email: "sarah@example.com",
      phone: "0772123456",
    }),
  });
  const otpJson = await otpRes.json();
  if (
    !otpRes.ok ||
    !otpJson.challengeId ||
    !otpJson.instantDelivery?.emailCode ||
    !otpJson.instantDelivery?.phoneCode
  ) {
    throw new Error(`send-verification failed: ${JSON.stringify(otpJson)}`);
  }

  const { emailCode, phoneCode } = otpJson.instantDelivery;

  // 3a. Must REJECT if phone code is wrong even when email code is valid!
  const wrongPhoneRes = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      challengeId: otpJson.challengeId,
      name: "Sarah Namukasa",
      email: "sarah@example.com",
      phone: "0772123456",
      password: "securePassword123",
      emailCode,
      phoneCode: phoneCode === "000000" ? "111111" : "000000",
    }),
  });
  if (wrongPhoneRes.ok) {
    throw new Error("Registration succeeded with unverified phone code!");
  }

  // 3b. Must REJECT if email code is wrong even when phone code is valid!
  const wrongEmailRes = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      challengeId: otpJson.challengeId,
      name: "Sarah Namukasa",
      email: "sarah@example.com",
      phone: "0772123456",
      password: "securePassword123",
      emailCode: emailCode === "000000" ? "111111" : "000000",
      phoneCode,
    }),
  });
  if (wrongEmailRes.ok) {
    throw new Error("Registration succeeded with unverified email code!");
  }

  // 3c. Must SUCCEED when BOTH email and phone codes match!
  const regRes = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      challengeId: otpJson.challengeId,
      name: "Sarah Namukasa",
      email: "sarah@example.com",
      phone: "0772123456",
      password: "securePassword123",
      emailCode,
      phoneCode,
    }),
  });
  const regJson = await regRes.json();
  if (
    regRes.status !== 201 ||
    !regJson.user?.emailVerified ||
    !regJson.user?.phoneVerified
  ) {
    throw new Error(`Dual-OTP registration failed: ${JSON.stringify(regJson)}`);
  }
  console.log("✅ 3. Dual Email + Phone OTP verification strictly enforced before account creation");

  // 4. Verify Sign-In works with BOTH Email AND Phone Number
  const emailLogin = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "sarah@example.com", password: "securePassword123" }),
  });
  if (!emailLogin.ok) throw new Error("Customer email sign-in failed");

  const phoneLogin = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "0772123456", password: "securePassword123" }),
  });
  if (!phoneLogin.ok) throw new Error("Customer phone sign-in failed");
  const sarahCookies = extractCookieHeader(phoneLogin);
  console.log("✅ 4. Customer Sign-In verified with both Email and Phone Number");

  // 5. Verify Personal Preferences Persistence & Storefront Personalization
  const prefRes = await fetch(`${BASE}/api/auth/me`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: sarahCookies,
    },
    body: JSON.stringify({
      preferences: {
        preferredZoneId: "zone-pickup",
        defaultAddress: "Suite 4, French Plaza, Kampala",
        preferredPaymentMethod: "airtel_money",
        favoriteCategories: ["luxury-wallpapers", "bicycles-ride-ons"],
        interiorStyle: "modern-luxury",
        whatsappUpdates: true,
        emailUpdates: false,
        savedProductIds: ["real-br-1"],
      },
    }),
  });
  const prefJson = await prefRes.json();
  if (
    !prefRes.ok ||
    prefJson.user?.preferences?.defaultAddress !== "Suite 4, French Plaza, Kampala" ||
    prefJson.user?.preferences?.favoriteCategories?.length !== 2
  ) {
    throw new Error(`Preferences save failed: ${JSON.stringify(prefJson)}`);
  }

  const personalizedHome = await (
    await fetch(`${BASE}/`, { headers: { Cookie: sarahCookies } })
  ).text();
  if (!personalizedHome.includes("Recommended for Sarah")) {
    throw new Error("Personalized homepage greeting 'Recommended for Sarah' did not render!");
  }
  console.log("✅ 5. Personal preferences saved & SSR storefront personalization verified");

  // 6. Verify Google Sign-In
  const googleRes = await fetch(`${BASE}/api/auth/google`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "david.kampala@gmail.com",
      name: "David Okello",
    }),
  });
  const googleJson = await googleRes.json();
  if (!googleRes.ok || googleJson.user?.authProvider !== "google") {
    throw new Error(`Google Sign-In failed: ${JSON.stringify(googleJson)}`);
  }
  console.log("✅ 6. Google Sign-In flow verified end-to-end");
} finally {
  server.kill();
}
