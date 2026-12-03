import { NextRequest, NextResponse } from "next/server";
import { markOrderPaymentVerified } from "@/lib/db";
import { getWebhookSecretHash, timingSafeEqualStr } from "@/lib/payments";

/**
 * Flutterwave v3 Webhook Verification Endpoint
 * Header: `verif-hash`
 * Payload: `{ event: "charge.completed", data: { id, tx_ref, flw_ref, amount, currency: "UGX", status: "successful" } }`
 */
export async function POST(req: NextRequest) {
  try {
    const signature = req.headers.get("verif-hash") || "";
    const expectedHash = getWebhookSecretHash();
    const signatureValid = Boolean(signature) && timingSafeEqualStr(signature, expectedHash);

    if (!signatureValid) {
      return NextResponse.json(
        { verified: false, error: "Invalid Flutterwave verif-hash webhook signature" },
        { status: 401 }
      );
    }

    const payload = await req.json();
    const data = payload?.data || payload;
    const txRef = String(data?.tx_ref || "");
    const txId = String(data?.id || data?.flw_ref || "");
    let verifiedAmount = Number(data?.amount || 0);
    let verifiedCurrency = String(data?.currency || "UGX");
    let verifiedStatus = String(data?.status || "").toLowerCase();

    if (!txRef || !txId) {
      return NextResponse.json({ error: "Missing tx_ref or transaction id" }, { status: 400 });
    }

    // Server-to-server verification against Flutterwave API when live secret key is configured
    if (process.env.FLUTTERWAVE_SECRET_KEY && data?.id) {
      const verifyRes = await fetch(
        `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(String(data.id))}/verify`,
        {
          headers: {
            Authorization: `Bearer ${process.env.FLUTTERWAVE_SECRET_KEY}`,
          },
        }
      );
      const verifyJson = await verifyRes.json();
      if (verifyRes.ok && verifyJson?.data) {
        verifiedAmount = Number(verifyJson.data.amount || 0);
        verifiedCurrency = String(verifyJson.data.currency || "");
        verifiedStatus = String(verifyJson.data.status || "").toLowerCase();
      } else {
        verifiedStatus = "failed";
      }
    }

    const result = await markOrderPaymentVerified({
      orderRef: txRef,
      gateway: "flutterwave",
      gatewayTxId: `flw_${txId}`,
      amountUgx: verifiedAmount,
      currency: verifiedCurrency,
      signatureValid: true,
      status: verifiedStatus === "successful" ? "paid" : "failed",
      rawPayload: payload,
    });

    return NextResponse.json({
      received: true,
      gateway: "flutterwave",
      signatureVerified: true,
      idempotentDuplicate: Boolean(result.idempotentDuplicate),
      orderRef: txRef,
      paymentStatus: result.order?.paymentStatus || "not_found",
    });
  } catch (err) {
    console.error("Flutterwave webhook error:", err);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
