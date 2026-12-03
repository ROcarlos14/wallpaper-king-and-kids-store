import { NextRequest, NextResponse } from "next/server";
import { createOrderRecord, getOrderByRef, listCatalogData } from "@/lib/db";
import { initiateUgxGatewayPayment } from "@/lib/payments";
import { CartItem, PaymentGateway, PaymentMethod } from "@/lib/types";
import { computeDeliveryFee, normalizeUgPhone } from "@/lib/uganda";

export async function GET(req: NextRequest) {
  const ref = new URL(req.url).searchParams.get("ref");
  if (!ref) {
    return NextResponse.json({ error: "Missing order ref parameter" }, { status: 400 });
  }
  const order = await getOrderByRef(ref);
  if (!order) {
    return NextResponse.json({ error: `Order ${ref} not found` }, { status: 404 });
  }
  return NextResponse.json({ order });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      customerName,
      customerPhone,
      momoPhone,
      deliveryZoneId,
      deliveryAddress,
      paymentMethod,
      preferredGateway,
      giftNote,
      discountUgx = 0,
      items,
    } = body as {
      customerName: string;
      customerPhone: string;
      momoPhone?: string;
      deliveryZoneId: string;
      deliveryAddress: string;
      paymentMethod: PaymentMethod;
      preferredGateway?: "flutterwave" | "pesapal";
      giftNote?: string;
      discountUgx?: number;
      items: CartItem[];
    };

    if (!customerName?.trim() || !customerPhone?.trim() || !deliveryAddress?.trim()) {
      return NextResponse.json(
        { error: "Please provide your name, Ugandan phone number, and delivery landmark/address." },
        { status: 400 }
      );
    }

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "Your cart is empty." }, { status: 400 });
    }

    const { zones } = await listCatalogData();
    const zone = zones.find((z) => z.id === deliveryZoneId) || zones[1];

    if (paymentMethod === "cod" && !zone.codAllowed) {
      return NextResponse.json(
        {
          error:
            "Upcountry bus/courier parcels require MTN MoMo, Airtel Money, or Card prepayment. Select a Kampala/Wakiso zone for Cash on Delivery.",
        },
        { status: 400 }
      );
    }

    const rawSubtotal = items.reduce(
      (sum, item) => sum + Math.round(item.unitPriceUgx) * Math.max(1, Math.round(item.quantity)),
      0
    );
    const safeDiscount = Math.max(0, Math.min(Math.round(discountUgx || 0), Math.floor(rawSubtotal * 0.35)));
    const netItemsSubtotal = rawSubtotal - safeDiscount;
    const { feeUgx } = computeDeliveryFee(zone, netItemsSubtotal);
    const totalUgx = netItemsSubtotal + feeUgx;

    const orderRef = `WK-${new Date().getFullYear().toString().slice(-2)}${Math.floor(
      100000 + Math.random() * 900000
    )}`;

    const gateway: PaymentGateway =
      paymentMethod === "cod"
        ? "manual_cod"
        : preferredGateway === "pesapal"
        ? "pesapal"
        : "flutterwave";

    const initialStatus = paymentMethod === "cod" ? "cod_confirmed" : "awaiting_webhook";

    const order = await createOrderRecord({
      id: `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      orderRef,
      customerName: customerName.trim(),
      customerPhone: normalizeUgPhone(customerPhone),
      momoPhone: momoPhone ? normalizeUgPhone(momoPhone) : normalizeUgPhone(customerPhone),
      deliveryZoneId: zone.id,
      deliveryZoneName: zone.name,
      deliveryAddress: deliveryAddress.trim(),
      subtotalUgx: rawSubtotal,
      deliveryFeeUgx: feeUgx,
      discountUgx: safeDiscount,
      totalUgx,
      paymentMethod,
      paymentGateway: gateway,
      paymentStatus: initialStatus,
      giftNote: giftNote?.trim() || undefined,
      items,
    });

    const appOrigin =
      process.env.NEXT_PUBLIC_APP_URL || req.headers.get("origin") || "http://localhost:3000";

    const gatewayInit = await initiateUgxGatewayPayment({
      order,
      preferredGateway,
      appOrigin,
    });

    return NextResponse.json({
      order,
      gatewayInit,
    });
  } catch (err) {
    console.error("Order creation error:", err);
    return NextResponse.json(
      { error: "Unable to create order right now. Please try again or order via WhatsApp." },
      { status: 500 }
    );
  }
}
