import { NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME } from "@/lib/admin-auth";
import { USER_COOKIE_NAME } from "@/lib/user-auth";

export const dynamic = "force-dynamic";

export async function POST() {
  const res = NextResponse.json({ signedOut: true });
  res.cookies.delete(USER_COOKIE_NAME);
  res.cookies.delete(ADMIN_COOKIE_NAME);
  return res;
}
