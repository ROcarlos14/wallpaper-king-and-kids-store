import { NextRequest, NextResponse } from "next/server";
import { isRequestAdminAuthorized } from "@/lib/admin-auth";
import { listAllOrders, updateOrderStatusRecord } from "@/lib/db";
import { PaymentStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isRequestAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const orders = await listAllOrders();
    return NextResponse.json({ orders });
  } catch (err) {
    console.error("Admin list orders error:", err);
    return NextResponse.json({ orders: [] });
  }
}

export async function PATCH(req: NextRequest) {
  if (!isRequestAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { orderRef, paymentStatus } = (await req.json()) as {
      orderRef?: string;
      paymentStatus?: PaymentStatus;
    };
    if (!orderRef || !paymentStatus) {
      return NextResponse.json({ error: "Missing orderRef or paymentStatus" }, { status: 400 });
    }
    const updated = await updateOrderStatusRecord(orderRef, paymentStatus);
    if (!updated) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    return NextResponse.json({ order: updated });
  } catch (err) {
    console.error("Admin update order error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update order" },
      { status: 500 }
    );
  }
}
