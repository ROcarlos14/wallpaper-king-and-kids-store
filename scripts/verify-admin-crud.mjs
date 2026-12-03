import { spawn } from "child_process";

const PORT = 3159;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function startServer() {
  const srv = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)],
    {
      stdio: "inherit",
      env: { ...process.env, NODE_ENV: "production", NEXT_TEST_BUILD: "1" },
    }
  );
  for (let i = 0; i < 35; i++) {
    try {
      const r = await fetch(`${BASE}/api/catalog`);
      if (r.ok) return srv;
    } catch {}
    await sleep(800);
  }
  srv.kill();
  throw new Error("Server failed to start");
}

let server = await startServer();

try {
  // 1. Login via /api/admin/auth and capture session cookie
  const loginRes = await fetch(`${BASE}/api/admin/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ passcode: "admin1234" }),
  });
  if (!loginRes.ok) throw new Error(`Admin login failed: ${loginRes.status}`);
  const rawSetCookie = loginRes.headers.get("set-cookie") || "";
  const cookieHeader = rawSetCookie.split(";")[0];
  if (!cookieHeader.includes("kidovito_admin_session=")) {
    throw new Error("Missing admin session cookie on login");
  }
  console.log("✅ 1. Admin login & session cookie issued");

  // 2. Render SSR /admin page WITH session cookie (previously crashed with PGlite Aborted())
  const adminPageRes = await fetch(`${BASE}/admin`, {
    headers: { Cookie: cookieHeader },
  });
  const adminHtml = await adminPageRes.text();
  if (!adminPageRes.ok || !adminHtml.includes("Store Manager")) {
    throw new Error(`Authenticated /admin SSR failed: status=${adminPageRes.status}`);
  }
  console.log("✅ 2. Authenticated /admin SSR page renders 200 OK");

  // 3. Fire concurrent admin dashboard requests (Products + Images + Orders)
  const [pRes, iRes, oRes] = await Promise.all([
    fetch(`${BASE}/api/admin/products`, { headers: { Cookie: cookieHeader } }),
    fetch(`${BASE}/api/admin/product-images`, { headers: { Cookie: cookieHeader } }),
    fetch(`${BASE}/api/admin/orders`, { headers: { Cookie: cookieHeader } }),
  ]);
  if (!pRes.ok || !iRes.ok || !oRes.ok) {
    throw new Error(`Concurrent admin fetches failed: ${pRes.status}/${iRes.status}/${oRes.status}`);
  }
  const initialAdminData = await pRes.json();
  console.log(
    `✅ 3. Concurrent admin APIs 200 OK (${initialAdminData.products.length} products, ${initialAdminData.categories.length} categories)`
  );

  // 4. Add a new product via POST /api/admin/products
  const createRes = await fetch(`${BASE}/api/admin/products`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieHeader,
    },
    body: JSON.stringify({
      title: "Admin Verification Test Wallpaper Roll",
      subtitle: "0.53m × 10m Washable Roll",
      sku: "",
      description: "Created by E2E admin verification test",
      kind: "wallpaper",
      category: "luxury-wallpapers",
      priceUgx: 62000,
      compareAtUgx: 75000,
      unitLabel: "roll",
      stockQty: 18,
      locationTag: "Kampala • French Plaza",
      badges: ["Verified", "New Arrival"],
      isFeatured: true,
      images: ["/product-images/48.jpeg"],
    }),
  });
  const createData = await createRes.json();
  if (createRes.status !== 201 || !createData.product?.id) {
    throw new Error(`Create product failed (${createRes.status}): ${JSON.stringify(createData)}`);
  }
  const createdId = createData.product.id;
  console.log(`✅ 4. Created new product (${createdId}) via POST /api/admin/products`);

  // 5. Update the product via PATCH /api/admin/products/[id] (including blank SKU safety check!)
  const patchRes = await fetch(`${BASE}/api/admin/products/${encodeURIComponent(createdId)}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieHeader,
    },
    body: JSON.stringify({
      title: "Admin Verification Updated Wallpaper Roll",
      sku: "",
      priceUgx: 64000,
      stockQty: 25,
    }),
  });
  const patchData = await patchRes.json();
  if (!patchRes.ok || patchData.product?.priceUgx !== 64000 || !patchData.product?.sku) {
    throw new Error(`Update product failed (${patchRes.status}): ${JSON.stringify(patchData)}`);
  }

  // Also test inline-updating an existing built-in product (`real-br-2`) and restoring its exact price
  const builtInTarget = initialAdminData.products.find((p) => p.id === "real-br-2");
  const builtInPatch = await fetch(`${BASE}/api/admin/products/real-br-2`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader },
    body: JSON.stringify({ priceUgx: 246000 }),
  });
  if (!builtInPatch.ok) throw new Error("Updating built-in product real-br-2 failed");
  await fetch(`${BASE}/api/admin/products/real-br-2`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader },
    body: JSON.stringify({ priceUgx: builtInTarget.priceUgx }),
  });
  console.log("✅ 5. Updated both newly created & built-in products via PATCH /api/admin/products/[id]");

  // 6. Restart server hard (simulating Windows Ctrl+C / kill) and verify zero Aborted() crash + full persistence!
  server.kill();
  await sleep(1200);
  server = await startServer();

  const afterRestartCatalog = await (await fetch(`${BASE}/api/catalog`)).json();
  const persistedItem = afterRestartCatalog.products.find((p) => p.id === createdId);
  if (!persistedItem || persistedItem.priceUgx !== 64000) {
    throw new Error("Admin product changes did not persist across server restart!");
  }
  console.log("✅ 6. Server restarted cleanly (zero PGlite crash) and persisted admin updates verified");

  // 7. Delete temporary test product so storefront retains exact 89 clean catalog items
  const delRes = await fetch(`${BASE}/api/admin/products/${encodeURIComponent(createdId)}`, {
    method: "DELETE",
    headers: { Cookie: cookieHeader },
  });
  if (!delRes.ok) throw new Error(`Delete product failed: ${delRes.status}`);

  const finalCatalog = await (await fetch(`${BASE}/api/catalog`)).json();
  if (finalCatalog.products.some((p) => p.id === createdId)) {
    throw new Error("Deleted test product still present in catalog!");
  }
  console.log(
    `✅ 7. Deleted temporary test product cleanly — ${finalCatalog.products.length} catalog products ready`
  );
  // 8. Also verify Storefront HTML brand, +256 708 272385 WhatsApp, French Plaza & zero sandbox/test UI
  const homeHtml = await (
    await fetch(`${BASE}/?item=sport-bik-kids-bmx-bicycle-with-training-wheels`)
  ).text();
  if (
    !homeHtml.includes("Wallpaper King") ||
    !homeHtml.includes("and Kids Store") ||
    !homeHtml.includes("256708272385") ||
    !homeHtml.includes("+256 708 272385") ||
    !homeHtml.includes("French Plaza") ||
    homeHtml.includes("775569") ||
    homeHtml.includes("Sandbox Mode") ||
    homeHtml.includes("KidoVito")
  ) {
    throw new Error("Storefront brand, WhatsApp +256 708 272385, or demo-cleanliness check failed!");
  }
  console.log(
    "✅ 8. Storefront verified: Wallpaper King and Kids Store, +256 708 272385, French Plaza, zero test artifacts"
  );
} finally {
  server.kill();
}
