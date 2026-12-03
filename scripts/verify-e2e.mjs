import { spawn } from "child_process";
import sharp from "sharp";

const PORT = 3123;
const BASE = `http://127.0.0.1:${PORT}`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForServer(maxAttempts = 30) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch(`${BASE}/api/catalog`);
      if (res.ok) return true;
    } catch {
      // retry
    }
    await sleep(1000);
  }
  throw new Error("Server did not become ready in time");
}

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
  stdio: "inherit",
  env: { ...process.env, NODE_ENV: "production" },
});

try {
  await waitForServer();
  console.log("✅ 1. Server ready");

  // 1. Test Homepage HTML render
  const homeRes = await fetch(BASE);
  const homeHtml = await homeRes.text();
  if (!homeRes.ok || !homeHtml.includes("KidoVito")) {
    throw new Error("Homepage failed to render KidoVito UI");
  }
  console.log("✅ 2. Homepage SSR rendered Avito-inspired KidoVito UI");

  // 2. Test PostgreSQL Catalog & Age Filtering
  const catRes = await fetch(`${BASE}/api/catalog?age=0-12m`);
  const catJson = await catRes.json();
  console.log(`✅ 3. PostgreSQL Catalog API returned ${catJson.totalCount} items for age 0-12m (${catJson.engine})`);

  // 3. Test Upcountry COD Guard (should reject COD on zone-upcountry)
  const badCodRes = await fetch(`${BASE}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customerName: "Grace Atim",
      customerPhone: "0772111222",
      deliveryZoneId: "zone-upcountry",
      deliveryAddress: "Gulu Main Bus Park",
      paymentMethod: "cod",
      items: [
        {
          id: "l1",
          productId: "prod-wp-1",
          title: "Savannah Safari Wallpaper",
          sku: "KV-WP-201",
          kind: "wallpaper",
          unitPriceUgx: 65000,
          quantity: 3,
          unitLabel: "roll",
          image: "/images/webp/wp-safari-1.webp",
        },
      ],
    }),
  });
  if (badCodRes.status !== 400) {
    throw new Error(`Expected 400 for Upcountry COD, got ${badCodRes.status}`);
  }
  console.log("✅ 4. Upcountry Cash-on-Delivery guard enforced (400)");

  // 4. Create MTN MoMo Order in Kampala Central
  const orderRes = await fetch(`${BASE}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customerName: "Sarah Namukasa",
      customerPhone: "0772998877",
      deliveryZoneId: "zone-kla-central",
      deliveryAddress: "Kololo Acacia Ave Plot 14",
      paymentMethod: "mtn_momo",
      preferredGateway: "flutterwave",
      items: [
        {
          id: "l2",
          productId: "prod-wp-1",
          title: "Savannah Safari Wallpaper",
          sku: "KV-WP-201",
          kind: "wallpaper",
          unitPriceUgx: 65000,
          quantity: 2,
          unitLabel: "roll",
          image: "/images/webp/wp-safari-1.webp",
          metaNote: "2 rolls for wall 3.5m x 2.7m",
        },
      ],
    }),
  });
  const orderJson = await orderRes.json();
  if (!orderRes.ok || !orderJson.order?.orderRef) {
    throw new Error("Order creation failed: " + JSON.stringify(orderJson));
  }
  const orderRef = orderJson.order.orderRef;
  console.log(`✅ 5. Created PostgreSQL Order ${orderRef} (${orderJson.order.totalUgx} UGX, status=${orderJson.order.paymentStatus})`);

  // 5. Test Flutterwave Webhook Rejects Invalid Signature (401)
  const badSigRes = await fetch(`${BASE}/api/webhooks/flutterwave`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "verif-hash": "wrong_secret" },
    body: JSON.stringify({ data: { id: "991", tx_ref: orderRef, amount: orderJson.order.totalUgx, currency: "UGX", status: "successful" } }),
  });
  if (badSigRes.status !== 401) {
    throw new Error(`Expected 401 on invalid webhook signature, got ${badSigRes.status}`);
  }
  console.log("✅ 6. Flutterwave webhook rejected invalid signature (401)");

  // 6. Test Signed Webhook Verification + PostgreSQL Update via simulate-webhook
  const simRes = await fetch(`${BASE}/api/payments/simulate-webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderRef, gateway: "flutterwave" }),
  });
  const simJson = await simRes.json();
  if (!simRes.ok || simJson.order?.paymentStatus !== "paid") {
    throw new Error("Signed webhook verification failed: " + JSON.stringify(simJson));
  }
  console.log(`✅ 7. Signed Flutterwave webhook verified! Order ${orderRef} status -> ${simJson.order.paymentStatus}`);

  // 7. Test Sharp Image Compression Endpoint
  const samplePng = await sharp({
    create: { width: 1200, height: 1200, channels: 4, background: { r: 0, g: 170, b: 255, alpha: 1 } },
  })
    .png({ compressionLevel: 0 })
    .toBuffer();

  const form = new FormData();
  form.append("file", new Blob([samplePng], { type: "image/png" }), "test-upload.png");
  form.append("format", "webp");

  const imgRes = await fetch(`${BASE}/api/images/compress`, { method: "POST", body: form });
  const imgJson = await imgRes.json();
  if (!imgRes.ok || !imgJson.publicUrl) {
    throw new Error("Image compression failed: " + JSON.stringify(imgJson));
  }
  console.log(`✅ 8. Sharp Image Compression API: ${imgJson.originalKb} KB -> ${imgJson.compressedKb} KB (${imgJson.savingsPercent}% saved)`);
} finally {
  server.kill();
}
