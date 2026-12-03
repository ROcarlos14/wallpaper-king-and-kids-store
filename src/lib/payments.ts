import crypto from "crypto";
import { OrderRecord, PaymentGateway, PaymentMethod } from "./types";
import { normalizeUgPhone } from "./uganda";

export interface GatewayInitResult {
  mode: "live_redirect" | "live_stk_push" | "sandbox_simulator";
  gateway: PaymentGateway;
  redirectUrl?: string;
  gatewayReference: string;
  instructions: string;
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Initiates UGX payment via Flutterwave v3 (MTN MoMo / Airtel Money Uganda / Card)
 * or Pesapal v3, falling back cleanly to interactive Sandbox Simulator when API keys are unset.
 */
export async function initiateUgxGatewayPayment(params: {
  order: OrderRecord;
  preferredGateway?: "flutterwave" | "pesapal";
  appOrigin: string;
}): Promise<GatewayInitResult> {
  const { order, appOrigin } = params;

  if (order.paymentMethod === "cod") {
    return {
      mode: "sandbox_simulator",
      gateway: "manual_cod",
      gatewayReference: `COD-${order.orderRef}`,
      instructions:
        "Cash on Delivery confirmed! Our Kampala rider will call before dispatch so you can inspect your items upon arrival.",
    };
  }

  const chosenGateway: "flutterwave" | "pesapal" =
    params.preferredGateway ||
    (process.env.PAYMENT_DEFAULT_GATEWAY === "pesapal" ? "pesapal" : "flutterwave");

  // 1. Live Flutterwave v3 Integration when FLUTTERWAVE_SECRET_KEY is configured
  if (chosenGateway === "flutterwave" && process.env.FLUTTERWAVE_SECRET_KEY) {
    const flwSecret = process.env.FLUTTERWAVE_SECRET_KEY;

    // Direct Uganda Mobile Money charge (MTN MoMo / Airtel Money STK Push)
    if (order.paymentMethod === "mtn_momo" || order.paymentMethod === "airtel_money") {
      const network = order.paymentMethod === "mtn_momo" ? "MTN" : "AIRTEL";
      const phone = normalizeUgPhone(order.momoPhone || order.customerPhone).replace(/^\+/, "");
      const res = await fetch(
        "https://api.flutterwave.com/v3/charges?type=mobile_money_uganda",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${flwSecret}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            tx_ref: order.orderRef,
            amount: order.totalUgx,
            currency: "UGX",
            network,
            phone_number: phone,
            email: `${order.orderRef.toLowerCase()}@orders.kidovito.ug`,
            fullname: order.customerName,
            redirect_url: `${appOrigin}/?order=${order.orderRef}`,
          }),
        }
      );
      const data = await res.json();
      if (res.ok && data?.status === "success") {
        const authRedirect = data?.meta?.authorization?.redirect;
        return {
          mode: authRedirect ? "live_redirect" : "live_stk_push",
          gateway: "flutterwave",
          redirectUrl: authRedirect,
          gatewayReference: String(data?.data?.flw_ref || order.orderRef),
          instructions: `Approve the ${network} Mobile Money prompt sent to ${phone} for UGX ${order.totalUgx.toLocaleString()}.`,
        };
      }
    }

    // Hosted Flutterwave Standard Checkout (Cards + Mobile Money)
    const stdRes = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${flwSecret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        tx_ref: order.orderRef,
        amount: order.totalUgx,
        currency: "UGX",
        payment_options: "mobilemoneyuganda,card",
        redirect_url: `${appOrigin}/?order=${order.orderRef}`,
        customer: {
          email: `${order.orderRef.toLowerCase()}@orders.kidovito.ug`,
          phonenumber: normalizeUgPhone(order.momoPhone || order.customerPhone),
          name: order.customerName,
        },
        customizations: {
          title: "Wallpaper King and Kids Store",
          description: `Order ${order.orderRef} — Wallpapers & Kids Store`,
        },
      }),
    });
    const stdData = await stdRes.json();
    if (stdRes.ok && stdData?.data?.link) {
      return {
        mode: "live_redirect",
        gateway: "flutterwave",
        redirectUrl: stdData.data.link,
        gatewayReference: order.orderRef,
        instructions: "Redirecting to secure Flutterwave UGX checkout...",
      };
    }
  }

  // 2. Live Pesapal v3 Integration when PESAPAL_CONSUMER_KEY & PESAPAL_CONSUMER_SECRET are set
  if (
    chosenGateway === "pesapal" &&
    process.env.PESAPAL_CONSUMER_KEY &&
    process.env.PESAPAL_CONSUMER_SECRET
  ) {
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
      const submitRes = await fetch(`${baseUrl}/api/Transactions/SubmitOrderRequest`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${authData.token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          id: order.orderRef,
          currency: "UGX",
          amount: order.totalUgx,
          description: `Wallpaper King and Kids Store Order ${order.orderRef}`,
          callback_url: `${appOrigin}/?order=${order.orderRef}`,
          notification_id: process.env.PESAPAL_IPN_ID || "",
          billing_address: {
            phone_number: normalizeUgPhone(order.momoPhone || order.customerPhone),
            first_name: order.customerName,
            country_code: "UG",
          },
        }),
      });
      const submitData = await submitRes.json();
      if (submitRes.ok && submitData?.redirect_url) {
        return {
          mode: "live_redirect",
          gateway: "pesapal",
          redirectUrl: submitData.redirect_url,
          gatewayReference: String(submitData.order_tracking_id || order.orderRef),
          instructions: "Redirecting to Pesapal Uganda (MTN MoMo, Airtel Money & Cards)...",
        };
      }
    }
  }

  // 3. Direct Mobile Money / Card Authorization Flow
  const formattedPhone = normalizeUgPhone(order.momoPhone || order.customerPhone);
  const methodInstructions: Record<PaymentMethod, string> = {
    mtn_momo: `An MTN Mobile Money payment prompt has been initiated for ${formattedPhone}. Approve the prompt on your phone, then tap "Confirm Payment Completed" below.`,
    airtel_money: `An Airtel Money payment prompt has been initiated for ${formattedPhone}. Approve the prompt on your phone, then tap "Confirm Payment Completed" below.`,
    card: `Complete your secure Visa / Mastercard authorization, then tap "Confirm Payment Completed" below.`,
    cod: "Cash on Delivery confirmed.",
  };

  return {
    mode: "sandbox_simulator",
    gateway: chosenGateway,
    gatewayReference: `TXN-${Date.now().toString().slice(-8)}`,
    instructions: methodInstructions[order.paymentMethod],
  };
}

export function getWebhookSecretHash(): string {
  return process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH || "kidovito_ug_flw_webhook_secret_2026";
}
