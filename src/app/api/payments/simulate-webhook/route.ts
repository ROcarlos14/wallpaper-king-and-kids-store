import { NextRequest, NextResponse } from "next/server";
import { getOrderByRef } from "@/lib/db";
import { getWebhookSecretHash } from "@/lib/payments";
import { POST as handleFlutterwaveWebhook } from "@/app/api/webhooks/flutterwave/route";
import { POST as handlePesapalWebhook } from "@/app/api/webhooks/pesapal/route";

/**
 * Sandbox helper that fires a real signed webhook payload into our Flutterwave or Pesapal
 * webhook handler so developers & testers can verify signature checking, UGX amount validation,
 * idempotency, and PostgreSQL state updates end-to-end.
 */
export async function POST(req: NextRequest) {
  const { orderRef, gateway = "flutterwave" } = (await req.json()) as {
    orderRef: string;
    gateway?: "flutterwave" | "pesapal";
  };

  const order = await getOrderByRef(orderRef);
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const secretHash = getWebhookSecretHash();

  if (gateway === "pesapal") {
    const trackingId = `PSP-UG-${Date.now()}`;
    const syntheticReq = new NextRequest("http://localhost:3000/api/webhooks/pesapal", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-pesapal-sandbox-hash": secretHash,
      },
      body: JSON.stringify({
        OrderTrackingId: trackingId,
        OrderMerchantReference: order.orderRef,
        OrderNotificationType: "IPNCHANGE",
        amount: order.totalUgx,
        currency: "UGX",
      }),
    });
    const webhookRes = await handlePesapalWebhook(syntheticReq);
    const webhookData = await webhookRes.json();
    const updatedOrder = await getOrderByRef(order.orderRef);
    return NextResponse.json({
      simulatedGateway: "pesapal",
      webhookResponse: webhookData,
      order: updatedOrder,
    });
  }

  const syntheticFlwReq = new NextRequest("http://localhost:3000/api/webhooks/flutterwave", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "verif-hash": secretHash,
    },
    body: JSON.stringify({
      event: "charge.completed",
      data: {
        id: Math.floor(10000000 + Math.random() * 89999999),
        tx_ref: order.orderRef,
        flw_ref: `FLW-UG-MOMO-${Date.now()}`,
        amount: order.totalUgx,
        currency: "UGX",
        status: "successful",
        payment_type: order.paymentMethod === "card" ? "card" : "mobilemoneyug",
      },
    }),
  });

  const webhookRes = await handleFlutterwaveWebhook(syntheticFlwReq);
  const webhookData = await webhookRes.json();
  const updatedOrder = await getOrderByRef(order.orderRef);

  return NextResponse.json({
    simulatedGateway: "flutterwave",
    webhookResponse: webhookData,
    order: updatedOrder,
  });
}
