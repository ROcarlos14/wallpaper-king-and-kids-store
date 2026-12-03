import { NextRequest, NextResponse } from "next/server";
import { listOrdersForUser, updateUserAccountRecord } from "@/lib/db";
import { UserPreferences } from "@/lib/types";
import { normalizeUgPhone } from "@/lib/uganda";
import { getCurrentUserFromRequest } from "@/lib/user-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ user: null, orders: [] });
  }
  const orders = user.role === "admin" ? [] : await listOrdersForUser(user.phone);
  return NextResponse.json({ user, orders });
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role === "admin") {
    return NextResponse.json({ user });
  }

  try {
    const body = (await req.json()) as {
      name?: string;
      phone?: string;
      preferences?: Partial<UserPreferences>;
    };

    const normalizedPhone =
      body.phone !== undefined
        ? body.phone.trim()
          ? normalizeUgPhone(body.phone)
          : ""
        : undefined;

    const updated = await updateUserAccountRecord(user.id, {
      name: body.name,
      phone: normalizedPhone,
      preferences: body.preferences,
    });

    if (!updated) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    return NextResponse.json({ user: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not save preferences" },
      { status: 400 }
    );
  }
}
