import { NextRequest, NextResponse } from "next/server";
import { getOrderByRef, markOrderPaymentVerified } from "@/lib/db";
import { getWebhookSecretHash, timingSafeEqualStr } from "@/lib/payments";

/**
 * Pesapal v3 IPN (Instant Payment Notification) Endpoint
 * Supports both POST JSON IPN and GET query-param IPN (`OrderTrackingId`, `OrderMerchantReference`)
 */
async function handlePesapalIpn(params: {
  orderTrackingId: string;
  merchantReference: string;
  sandboxSignature?: string;
  sandboxAmountUgx?: number;
  rawPayload: unknown;
}) {
  const { orderTrackingId, merchantReference, sandboxSignature, sandboxAmountUgx, rawPayload } =
    params;

  if (!orderTrackingId || !merchantReference) {
    return NextResponse.json(
      { error: "Missing OrderTrackingId or OrderMerchantReference" },
      { status: 400 }
    );
  }

  let verifiedStatus: "paid" | "failed" = "failed";
  let verifiedAmount = 0;
  let verifiedCurrency = "UGX";
  let signatureValid = false;

  // 1. Live Pesapal v3 Server-to-Server GetTransactionStatus verification
  if (process.env.PESAPAL_CONSUMER_KEY && process.env.PESAPAL_CONSUMER_SECRET) {
    const baseUrl =
      process.env.PESAPAL_ENV === "live"
        ? "https://pay.pesapal.com/v3"
        : "https://cybqa.pesapal.com/pesapalv3";

    const authRes = await fetch(`${baseUrl}/api/Auth/RequestToken`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        consumer_key: process.env.PESAPAL_CONSUMER_KEY,
        consumer_secret: process.env.PESAPAL_CONSUMER_SECRET,
      }),
    });
    const authData = await authRes.json();
    if (authRes.ok && authData?.token) {
      const txRes = await fetch(
        `${baseUrl}/api/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(
          orderTrackingId
        )}`,
        {
          headers: {
            Authorization: `Bearer ${authData.token}`,
            Accept: "application/json",
          },
        }
      );
      const txData = await txRes.json();
      if (txRes.ok && txData) {
        signatureValid = true;
        verifiedAmount = Number(txData.amount || 0);
        verifiedCurrency = String(txData.currency || "UGX");
        const desc = String(txData.payment_status_description || "").toLowerCase();
        verifiedStatus = desc === "completed" ? "paid" : "failed";
      }
    }
  } else if (sandboxSignature) {
    // Sandbox verification path using shared secret hash
    signatureValid = timingSafeEqualStr(sandboxSignature, getWebhookSecretHash());
    const existing = await getOrderByRef(merchantReference);
    verifiedAmount = sandboxAmountUgx ?? existing?.totalUgx ?? 0;
    verifiedCurrency = "UGX";
    verifiedStatus = signatureValid ? "paid" : "failed";
  }

  if (!signatureValid) {
    return NextResponse.json(
      { error: "Unable to verify Pesapal IPN authenticity" },
      { status: 401 }
    );
  }

  const result = await markOrderPaymentVerified({
    orderRef: merchantReference,
    gateway: "pesapal",
    gatewayTxId: `psp_${orderTrackingId}`,
    amountUgx: verifiedAmount,
    currency: verifiedCurrency,
    signatureValid: true,
    status: verifiedStatus,
    rawPayload,
  });

  return NextResponse.json({
    orderNotificationType: "IPNCHANGE",
    orderTrackingId,
    orderMerchantReference: merchantReference,
    status: result.order?.paymentStatus === "paid" ? 200 : 500,
    paymentStatus: result.order?.paymentStatus || "not_found",
    idempotentDuplicate: Boolean(result.idempotentDuplicate),
  });
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  return handlePesapalIpn({
    orderTrackingId: searchParams.get("OrderTrackingId") || "",
    merchantReference: searchParams.get("OrderMerchantReference") || "",
    sandboxSignature: req.headers.get("x-pesapal-sandbox-hash") || undefined,
    rawPayload: Object.fromEntries(searchParams.entries()),
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  return handlePesapalIpn({
    orderTrackingId: String(body?.OrderTrackingId || ""),
    merchantReference: String(body?.OrderMerchantReference || ""),
    sandboxSignature: req.headers.get("x-pesapal-sandbox-hash") || undefined,
    sandboxAmountUgx: body?.amount ? Number(body.amount) : undefined,
    rawPayload: body,
  });
}
