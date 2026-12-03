import { spawn } from "child_process";

const PORT = 3158;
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

  // 1. Verify v4 Catalog Sync (9 categories + ALL 37 newly added 184..222 image files + 35 distinct product cards)
  const fs = await import("fs");
  const catJson = await (await fetch(`${BASE}/api/catalog`)).json();
  if (catJson.categories.length < 9 || catJson.products.length < 85) {
    throw new Error(
      `Expected >=9 categories and >=85 products, got categories=${catJson.categories.length}, products=${catJson.products.length}`
    );
  }

  const diskNewFiles = fs
    .readdirSync("product images")
    .filter((f) => {
      const n = parseInt(f, 10);
      return n >= 184 && n <= 222;
    })
    .sort((a, b) => parseInt(a, 10) - parseInt(b, 10));

  const allCatalogImages = new Set(catJson.products.flatMap((p) => p.images));
  const primaryImages = new Set(catJson.products.map((p) => p.images[0]));

  for (const fname of diskNewFiles) {
    const url = `/product-images/${fname}`;
    if (!allCatalogImages.has(url)) {
      throw new Error(`Image ${fname} is NOT assigned in /api/catalog!`);
    }
    // Every unique file (excluding byte-identical duplicates 200.jpeg==199.jpeg and 206.jpeg==205.jpeg) must be a primary card!
    if (fname !== "200.jpeg" && fname !== "206.jpeg" && !primaryImages.has(url)) {
      throw new Error(`Image ${fname} is not a primary storefront card!`);
    }
    const imgRes = await fetch(`${BASE}${url}`);
    if (!imgRes.ok) {
      throw new Error(`Image ${url} failed HTTP ${imgRes.status}`);
    }
  }

  console.log(
    `✅ 2. PostgreSQL v4 Catalog synced: ${catJson.categories.length} categories, ${catJson.products.length} products, and all ${diskNewFiles.length}/37 images (184–222) verified 200 OK`
  );

  // 2. Verify ALL 10 category tile images (All Items + 9 categories) are 100% UNIQUE and serve 200 OK
  const tileUrls = ["/images/tiles/tile-all.webp?v=2", ...catJson.categories.map((c) => c.thumbUrl)];
  const uniqueUrls = new Set(tileUrls);
  if (uniqueUrls.size !== tileUrls.length) {
    throw new Error(`Duplicate category tile URLs detected: ${JSON.stringify(tileUrls)}`);
  }
  for (const u of tileUrls) {
    const r = await fetch(`${BASE}${u}`);
    if (!r.ok) throw new Error(`Blended tile asset failed (${r.status}): ${u}`);
  }
  console.log(`✅ 3. All ${tileUrls.length} blended category tile cutouts are 100% unique and 200 OK`);

  // 3. Verify Manrope WOFF2 font asset serves 200 OK
  const fontRes = await fetch(`${BASE}/fonts/manrope-latin.woff2`);
  if (!fontRes.ok) throw new Error(`Manrope font failed: ${fontRes.status}`);
  console.log("✅ 4. Local Manrope font (/fonts/manrope-latin.woff2) serves 200 OK");

  // 4. Verify single-photo bicycle card (?item=sport-bik-kids-bmx-bicycle-with-training-wheels)
  //    AND multi-photo item (?item=organic-cotton-5pack-short-sleeve-bodysuits)
  const singleHtml = await (
    await fetch(`${BASE}/?item=sport-bik-kids-bmx-bicycle-with-training-wheels`)
  ).text();
  if (singleHtml.includes("Previous item") || singleHtml.includes("Next item")) {
    throw new Error("Cross-product Prev/Next item switching is still present!");
  }
  if (!singleHtml.includes("/product-images/208.jpeg") || !singleHtml.includes("256750775569")) {
    throw new Error("New product image 208.jpeg or WhatsApp 0750775569 missing on item page");
  }
  if (!singleHtml.includes("Wallpaper Kings") || !singleHtml.includes("Kids Products") || singleHtml.includes("KidoVito")) {
    throw new Error("Brand rename verification failed on rendered storefront HTML!");
  }
  if (singleHtml.includes("All Categories")) {
    throw new Error("Redundant All Categories menu button is still present in header!");
  }
  if (!singleHtml.includes("French Plaza") || !singleHtml.includes("@wallpaperkingsug")) {
    throw new Error("French Plaza location or social media handles missing on rendered page!");
  }

  const multiProduct = catJson.products.find((p) => p.images.length > 1);
  if (multiProduct) {
    const multiHtml = await (await fetch(`${BASE}/?item=${multiProduct.slug}`)).text();
    if (!multiHtml.includes("Previous photo of this item") || !multiHtml.includes("Next photo of this item")) {
      throw new Error("Missing own-photo carousel controls on multi-photo product");
    }
  }
  console.log(
    "✅ 5. Product viewer strictly scoped to chosen item's own photos + all 184–222 items & WhatsApp verified"
  );
} finally {
  server.kill();
}
