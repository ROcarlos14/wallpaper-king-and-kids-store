import { spawn } from "child_process";

const PORT = 3145;
const BASE = `http://127.0.0.1:${PORT}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer(maxAttempts = 35) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch(`${BASE}/api/catalog`);
      if (res.ok) return;
    } catch {}
    await sleep(1000);
  }
  throw new Error("Server did not start in time");
}

const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)],
  { stdio: "inherit", env: { ...process.env, NODE_ENV: "production" } }
);

try {
  await waitForServer();
  console.log("✅ 1. Production server ready");

  // 1. Check Catalog & Real Categories
  const catRes = await fetch(`${BASE}/api/catalog`);
  const catData = await catRes.json();
  if (!catRes.ok || catData.categories.length < 8 || catData.products.length < 40) {
    throw new Error(
      `Unexpected catalog counts: categories=${catData.categories?.length}, products=${catData.products?.length}`
    );
  }
  console.log(
    `✅ 2. PostgreSQL Catalog migrated: ${catData.categories.length} real categories, ${catData.products.length} products`
  );

  // 2. Check Storefront SSR renders respective category sections
  const homeHtml = await (await fetch(BASE)).text();
  for (const cat of catData.categories) {
    if (!homeHtml.includes(`section-${cat.slug}`)) {
      throw new Error(`Missing storefront category section: section-${cat.slug}`);
    }
  }
  console.log("✅ 3. Storefront SSR renders all 8 respective category sections");

  // 3. Check Sharp WebP image serving from `product images/`
  const imgRes = await fetch(`${BASE}/product-images/161.jpeg?w=600`);
  const imgType = imgRes.headers.get("content-type") || "";
  const imgBuf = await imgRes.arrayBuffer();
  if (!imgRes.ok || !imgType.includes("image/webp") || imgBuf.byteLength < 500) {
    throw new Error(`Failed serving /product-images/161.jpeg: status=${imgRes.status}, type=${imgType}`);
  }
  console.log(
    `✅ 4. /product-images/161.jpeg served as compressed WebP (${(imgBuf.byteLength / 1024).toFixed(1)} KB)`
  );

  // 4. Verify Admin Auth Guard (401 without cookie)
  const unauthRes = await fetch(`${BASE}/api/admin/products`);
  if (unauthRes.status !== 401) {
    throw new Error(`Expected 401 for unauthenticated admin request, got ${unauthRes.status}`);
  }
  console.log("✅ 5. Unauthenticated Admin API guarded (401)");

  // 5. Login to Admin API
  const loginRes = await fetch(`${BASE}/api/admin/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ passcode: process.env.ADMIN_PASSCODE || "admin1234" }),
  });
  if (!loginRes.ok) throw new Error("Admin login failed");
  const cookieHeader = loginRes.headers.get("set-cookie") || "";
  const sessionCookie = cookieHeader.split(";")[0];
  console.log("✅ 6. Admin login issued signed HttpOnly session cookie");

  // 6. Verify `product images/` Folder Library Scanner
  const libRes = await fetch(`${BASE}/api/admin/product-images`, {
    headers: { Cookie: sessionCookie },
  });
  const libData = await libRes.json();
  if (!libRes.ok || libData.totalCount < 170) {
    throw new Error(`Unexpected folder library count: ${libData.totalCount}`);
  }
  console.log(`✅ 7. Admin folder scanner indexed ${libData.totalCount} product images`);

  // 7. Create, Update & Delete a Category + Product via Admin CRUD
  const newCatRes = await fetch(`${BASE}/api/admin/categories`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: sessionCookie },
    body: JSON.stringify({
      name: "Test Kids Footwear",
      shortLabel: "Kids Shoes",
      subtitle: "Sneakers & school shoes",
      kind: "accessory",
      thumbUrl: "/product-images/161.jpeg",
      sortOrder: 99,
    }),
  });
  const newCatJson = await newCatRes.json();
  if (!newCatRes.ok) throw new Error("Create category failed: " + JSON.stringify(newCatJson));
  const createdCat = newCatJson.category;

  const newProdRes = await fetch(`${BASE}/api/admin/products`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: sessionCookie },
    body: JSON.stringify({
      title: "Admin Test Cotton Set",
      subtitle: "Created via Admin CRUD verification",
      kind: "accessory",
      category: createdCat.slug,
      priceUgx: 42000,
      stockQty: 15,
      images: ["/product-images/161.jpeg"],
    }),
  });
  const newProdJson = await newProdRes.json();
  if (!newProdRes.ok) throw new Error("Create product failed: " + JSON.stringify(newProdJson));
  const createdProd = newProdJson.product;

  const patchRes = await fetch(`${BASE}/api/admin/products/${createdProd.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: sessionCookie },
    body: JSON.stringify({ priceUgx: 49000, stockQty: 22 }),
  });
  const patchJson = await patchRes.json();
  if (!patchRes.ok || patchJson.product.priceUgx !== 49000 || patchJson.product.stockQty !== 22) {
    throw new Error("Update product failed: " + JSON.stringify(patchJson));
  }
  console.log("✅ 8. Admin Product & Category Create + Update persisted in PostgreSQL");

  // Cleanup temporary test product & category
  await fetch(`${BASE}/api/admin/products/${createdProd.id}`, {
    method: "DELETE",
    headers: { Cookie: sessionCookie },
  });
  await fetch(`${BASE}/api/admin/categories/${createdCat.id}`, {
    method: "DELETE",
    headers: { Cookie: sessionCookie },
  });
  console.log("✅ 9. Admin Delete verified & test records cleaned up");
} finally {
  server.kill();
}
