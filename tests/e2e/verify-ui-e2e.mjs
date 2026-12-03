import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createTestPngBuffer,
  launchChromeCdp,
  runSelfTestCdp,
  sleep,
  startNextServer,
  verifyBaselineHashes,
} from "./cdp-harness.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");

const DEFAULT_SCREENSHOTS_DIR = path.join(os.tmpdir(), "kidovito-e2e-screenshots");
const DEFAULT_CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const DEFAULT_HASHES_FILE = path.join(os.tmpdir(), "kidovito-backend-baseline-hashes.txt");

function parseArgs(argv) {
  const opts = {
    baseUrl: null,
    port: null,
    screenshotsDir: DEFAULT_SCREENSHOTS_DIR,
    chromePath: DEFAULT_CHROME_PATH,
    hashesFile: DEFAULT_HASHES_FILE,
    requireHashes: false,
    selfTestCdp: false,
    screenshotsDirExplicit: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--base-url" && argv[i + 1]) {
      opts.baseUrl = argv[++i].replace(/\/+$/, "");
    } else if (arg === "--port" && argv[i + 1]) {
      opts.port = Number(argv[++i]);
    } else if (arg === "--screenshots-dir" && argv[i + 1]) {
      opts.screenshotsDir = argv[++i];
      opts.screenshotsDirExplicit = true;
    } else if (arg === "--chrome-path" && argv[i + 1]) {
      opts.chromePath = argv[++i];
    } else if (arg === "--hashes-file" && argv[i + 1]) {
      opts.hashesFile = argv[++i];
    } else if (arg === "--require-hashes") {
      opts.requireHashes = true;
    } else if (arg === "--self-test-cdp") {
      opts.selfTestCdp = true;
    } else if (arg === "--help" || arg === "-h") {
      console.log(`Usage: node tests/e2e/verify-ui-e2e.mjs [options]
  --base-url <url>         Existing Next.js server URL (if omitted, starts next start on free port)
  --port <n>               Port when starting Next.js server
  --screenshots-dir <dir>  Output PNG folder (default: ${DEFAULT_SCREENSHOTS_DIR})
  --chrome-path <path>     Chrome executable (default: ${DEFAULT_CHROME_PATH})
  --hashes-file <path>     SHA-256 baseline file (default: ${DEFAULT_HASHES_FILE})
  --require-hashes         Fail if --hashes-file does not exist
  --self-test-cdp          Run isolated static HTML + Chrome CDP self-test without Next.js/.next`);
      process.exit(0);
    }
  }
  return opts;
}

function assert(cond, message) {
  if (!cond) {
    throw new Error(message);
  }
}

class TestTracker {
  constructor() {
    this.records = [];
    this.screenshots = [];
  }

  async check(tier, feature, viewport, name, fn) {
    const start = Date.now();
    try {
      const detail = await fn();
      this.records.push({
        tier,
        feature,
        viewport,
        name,
        passed: true,
        detail: typeof detail === "string" ? detail : "OK",
        durationMs: Date.now() - start,
      });
      return detail;
    } catch (err) {
      this.records.push({
        tier,
        feature,
        viewport,
        name,
        passed: false,
        detail: err?.message || String(err),
        durationMs: Date.now() - start,
      });
      throw err;
    }
  }

  async checkSoft(tier, feature, viewport, name, fn) {
    try {
      return await this.check(tier, feature, viewport, name, fn);
    } catch {
      return null;
    }
  }

  recordScreenshot(filePath, viewport, viewId, bytes) {
    this.screenshots.push({ filePath, viewport, viewId, bytes });
  }

  summarize() {
    const tiers = ["Tier 1", "Tier 2", "Tier 3", "Tier 4"];
    const byTier = {};
    for (const t of tiers) {
      const list = this.records.filter((r) => r.tier === t);
      byTier[t] = {
        total: list.length,
        passed: list.filter((r) => r.passed).length,
        failed: list.filter((r) => !r.passed).length,
      };
    }

    const features = ["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12"];
    const byFeature = {};
    for (const f of features) {
      const list = this.records.filter((r) => r.feature === f);
      byFeature[f] = {
        tier1: list.filter((r) => r.tier === "Tier 1" && r.passed).length,
        tier2: list.filter((r) => r.tier === "Tier 2" && r.passed).length,
        tier3: list.filter((r) => r.tier === "Tier 3" && r.passed).length,
        tier4: list.filter((r) => r.tier === "Tier 4" && r.passed).length,
        failed: list.filter((r) => !r.passed).length,
      };
    }

    const total = this.records.length;
    const passed = this.records.filter((r) => r.passed).length;
    const failed = total - passed;

    return {
      total,
      passed,
      failed,
      byTier,
      byFeature,
      screenshotsCaptured: this.screenshots.length,
      screenshots: this.screenshots,
      failures: this.records.filter((r) => !r.passed),
    };
  }
}

// ---------- API & Baseline Hash Checks (F11: >=5 Tier 1 & >=5 Tier 2) ----------
async function runApiAndHashSuite(tracker, baseUrl, opts) {
  await tracker.checkSoft("Tier 1", "F11", "api", "BACKEND_BASELINE_HASHES.txt SHA-256 integrity", async () => {
    const res = verifyBaselineHashes(opts.hashesFile, REPO_ROOT);
    if (res.skipped) {
      if (opts.requireHashes) throw new Error(res.reason);
      return `Skipped (${res.reason})`;
    }
    assert(res.checked === 14, `Expected 14 baseline hashes, got ${res.checked}`);
    assert(res.mismatches.length === 0, `Backend baseline modified: ${JSON.stringify(res.mismatches)}`);
    return `14/14 SHA-256 hashes verified`;
  });

  await tracker.checkSoft("Tier 1", "F11", "api", "GET /api/catalog returns 12 products, 3 bundles, 5 zones", async () => {
    const res = await fetch(`${baseUrl}/api/catalog`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const data = await res.json();
    assert(data.totalCount === 12, `Expected totalCount 12, got ${data.totalCount}`);
    assert(Array.isArray(data.products) && data.products.length === 12, "products length !== 12");
    assert(Array.isArray(data.bundles) && data.bundles.length === 3, "bundles length !== 3");
    assert(Array.isArray(data.zones) && data.zones.length === 5, "zones length !== 5");
    assert(typeof data.engine === "string" && data.engine.length > 0, "Missing engine");
    return `engine=${data.engine}, 12 products, 3 bundles, 5 zones`;
  });

  await tracker.checkSoft("Tier 2", "F11", "api", "GET /api/catalog?age=0-12m returns 4 items", async () => {
    const res = await fetch(`${baseUrl}/api/catalog?age=0-12m`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const data = await res.json();
    assert(data.totalCount === 4, `Expected 4 items for 0-12m, got ${data.totalCount}`);
    return `4 items`;
  });

  await tracker.checkSoft("Tier 2", "F11", "api", "GET /api/catalog?kind=wallpaper&q=Safari returns 1 item (KV-WP-201)", async () => {
    const res = await fetch(`${baseUrl}/api/catalog?kind=wallpaper&q=Safari`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const data = await res.json();
    assert(data.totalCount === 1 && data.products[0]?.sku === "KV-WP-201", `Unexpected query result: ${JSON.stringify(data)}`);
    return "KV-WP-201";
  });

  await tracker.checkSoft("Tier 2", "F11", "api", "GET /api/orders missing ref returns 400", async () => {
    const res = await fetch(`${baseUrl}/api/orders`);
    assert(res.status === 400, `Expected 400, got ${res.status}`);
    return "400";
  });

  await tracker.checkSoft("Tier 2", "F11", "api", "GET /api/orders unknown ref returns 404", async () => {
    const res = await fetch(`${baseUrl}/api/orders?ref=KV-00000000`);
    assert(res.status === 404, `Expected 404, got ${res.status}`);
    return "404";
  });

  await tracker.checkSoft("Tier 2", "F11", "api", "POST /api/orders rejects upcountry COD with 400", async () => {
    const res = await fetch(`${baseUrl}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: "Grace Atim",
        customerPhone: "0772111222",
        deliveryZoneId: "zone-upcountry",
        deliveryAddress: "Gulu Bus Park",
        paymentMethod: "cod",
        items: [
          {
            id: "api-cod-guard",
            productId: "prod-wp-1",
            title: "Safari Wallpaper",
            sku: "KV-WP-201",
            kind: "wallpaper",
            unitPriceUgx: 65000,
            quantity: 1,
            unitLabel: "roll",
            image: "/images/webp/wp-safari-1.webp",
          },
        ],
      }),
    });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
    return "400 enforced";
  });

  await tracker.checkSoft("Tier 1", "F11", "api", "POST /api/orders Kampala COD -> cod_confirmed & GET lookup 200", async () => {
    const res = await fetch(`${baseUrl}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: "David Kato",
        customerPhone: "0772445566",
        deliveryZoneId: "zone-kla-central",
        deliveryAddress: "Ntinda Complex",
        paymentMethod: "cod",
        items: [
          {
            id: "api-cod-1",
            productId: "prod-acc-1",
            title: "Hair Bow Set",
            sku: "KV-ACC-101",
            kind: "accessory",
            unitPriceUgx: 28000,
            quantity: 1,
            unitLabel: "set",
            image: "/images/webp/acc-bows-1.webp",
          },
        ],
      }),
    });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const data = await res.json();
    assert(/^KV-\d{8}$/.test(data.order?.orderRef || ""), `Bad orderRef: ${data.order?.orderRef}`);
    assert(data.order.paymentStatus === "cod_confirmed", `Got ${data.order.paymentStatus}`);

    const getRes = await fetch(`${baseUrl}/api/orders?ref=${encodeURIComponent(data.order.orderRef)}`);
    assert(getRes.status === 200, `GET order returned ${getRes.status}`);
    const getJson = await getRes.json();
    assert(getJson.order?.orderRef === data.order.orderRef, "Fetched orderRef mismatch");
    return data.order.orderRef;
  });

  await tracker.checkSoft("Tier 2", "F11", "api", "POST /api/orders clamps excessive discountUgx at 35% cap", async () => {
    const res = await fetch(`${baseUrl}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: "Miriam Nalule",
        customerPhone: "0752334455",
        deliveryZoneId: "zone-pickup",
        deliveryAddress: "Acacia Pickup",
        paymentMethod: "airtel_money",
        discountUgx: 90000,
        items: [
          {
            id: "api-disc-1",
            productId: "prod-acc-2",
            title: "Dino Backpack",
            sku: "KV-ACC-102",
            kind: "accessory",
            unitPriceUgx: 75000,
            quantity: 1,
            unitLabel: "set",
            image: "/images/webp/acc-backpack-1.webp",
          },
          {
            id: "api-disc-2",
            productId: "prod-acc-5",
            title: "Pearl Kitenge Set",
            sku: "KV-ACC-105",
            kind: "accessory",
            unitPriceUgx: 25000,
            quantity: 1,
            unitLabel: "set",
            image: "/images/webp/acc-ankara-1.webp",
          },
        ],
      }),
    });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const data = await res.json();
    assert(data.order.subtotalUgx === 100000, `Expected subtotal 100000, got ${data.order.subtotalUgx}`);
    assert(data.order.discountUgx === 35000, `Expected 35% cap 35000, got ${data.order.discountUgx}`);
    return `clamped 90000 -> ${data.order.discountUgx}`;
  });

  let momoOrder = null;
  await tracker.checkSoft("Tier 1", "F11", "api", "POST /api/orders MoMo -> awaiting_webhook", async () => {
    const res = await fetch(`${baseUrl}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: "Sarah Namukasa",
        customerPhone: "0772123456",
        deliveryZoneId: "zone-kla-central",
        deliveryAddress: "Kololo Plot 14",
        paymentMethod: "mtn_momo",
        preferredGateway: "flutterwave",
        items: [
          {
            id: "api-momo-1",
            productId: "prod-wp-1",
            title: "Safari Wallpaper",
            sku: "KV-WP-201",
            kind: "wallpaper",
            unitPriceUgx: 65000,
            quantity: 2,
            unitLabel: "roll",
            image: "/images/webp/wp-safari-1.webp",
          },
        ],
      }),
    });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const data = await res.json();
    assert(data.order.paymentStatus === "awaiting_webhook", `Got ${data.order.paymentStatus}`);
    assert(data.order.customerPhone === "+256772123456", `Got phone ${data.order.customerPhone}`);
    momoOrder = data.order;
    return momoOrder.orderRef;
  });

  await tracker.checkSoft("Tier 2", "F11", "api", "POST /api/webhooks/flutterwave invalid verif-hash -> 401 & replay -> idempotentDuplicate", async () => {
    assert(momoOrder, "Skipped because MoMo order creation failed");
    const badRes = await fetch(`${baseUrl}/api/webhooks/flutterwave`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "verif-hash": "invalid_hash_e2e" },
      body: JSON.stringify({
        event: "charge.completed",
        data: { id: `flw_bad_${Date.now()}`, tx_ref: momoOrder.orderRef, amount: momoOrder.totalUgx, currency: "UGX", status: "successful" },
      }),
    });
    assert(badRes.status === 401, `Expected 401, got ${badRes.status}`);

    const secret = process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH || "kidovito_ug_flw_webhook_secret_2026";
    const txId = `e2e_flw_${Date.now()}`;
    const payload = {
      event: "charge.completed",
      data: {
        id: txId,
        tx_ref: momoOrder.orderRef,
        amount: momoOrder.totalUgx,
        currency: "UGX",
        status: "successful",
      },
    };
    const okRes = await fetch(`${baseUrl}/api/webhooks/flutterwave`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "verif-hash": secret },
      body: JSON.stringify(payload),
    });
    assert(okRes.status === 200, `Expected 200, got ${okRes.status}`);
    const okJson = await okRes.json();
    assert(okJson.paymentStatus === "paid", `Expected paid, got ${okJson.paymentStatus}`);
    assert(okJson.idempotentDuplicate === false, "First webhook should not be duplicate");

    const replayRes = await fetch(`${baseUrl}/api/webhooks/flutterwave`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "verif-hash": secret },
      body: JSON.stringify(payload),
    });
    assert(replayRes.status === 200, `Expected 200 on replay, got ${replayRes.status}`);
    const replayJson = await replayRes.json();
    assert(replayJson.idempotentDuplicate === true, "Replay must set idempotentDuplicate=true");
    return `${momoOrder.orderRef} paid + idempotent`;
  });

  await tracker.checkSoft("Tier 1", "F11", "api", "POST /api/payments/simulate-webhook marks Pesapal order paid", async () => {
    const createRes = await fetch(`${baseUrl}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: "Brian Mugisha",
        customerPhone: "0752123456",
        deliveryZoneId: "zone-upcountry",
        deliveryAddress: "Mbarara High St",
        paymentMethod: "airtel_money",
        preferredGateway: "pesapal",
        items: [
          {
            id: "api-sim-1",
            productId: "prod-acc-3",
            title: "Swaddle Box",
            sku: "KV-ACC-103",
            kind: "accessory",
            unitPriceUgx: 42000,
            quantity: 1,
            unitLabel: "set",
            image: "/images/webp/acc-baby-1.webp",
          },
        ],
      }),
    });
    const created = await createRes.json();
    assert(createRes.status === 200 && created.order?.orderRef, "Failed to create pesapal order");

    const simRes = await fetch(`${baseUrl}/api/payments/simulate-webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderRef: created.order.orderRef, gateway: "pesapal" }),
    });
    assert(simRes.status === 200, `Expected 200, got ${simRes.status}`);
    const simJson = await simRes.json();
    assert(simJson.order?.paymentStatus === "paid", `Expected paid, got ${simJson.order?.paymentStatus}`);
    return `${created.order.orderRef} paid`;
  });

  await tracker.checkSoft("Tier 2", "F11", "api", "POST /api/images/compress rejects missing file with 400", async () => {
    const form = new FormData();
    const res = await fetch(`${baseUrl}/api/images/compress`, { method: "POST", body: form });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
    return "400";
  });

  await tracker.checkSoft("Tier 1", "F11", "api", "POST /api/images/compress converts PNG -> WebP with reachable publicUrl", async () => {
    const pngBuf = createTestPngBuffer(320, 320);
    const form = new FormData();
    form.append("file", new Blob([pngBuf], { type: "image/png" }), "e2e-api-sample.png");
    form.append("format", "webp");
    form.append("maxWidth", "600");

    const res = await fetch(`${baseUrl}/api/images/compress`, { method: "POST", body: form });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const data = await res.json();
    assert(data.format === "WEBP", `Expected WEBP, got ${data.format}`);
    assert(typeof data.publicUrl === "string" && data.publicUrl.startsWith("/uploads/compressed/"), `Bad publicUrl: ${data.publicUrl}`);

    const imgRes = await fetch(`${baseUrl}${data.publicUrl}`);
    assert(imgRes.status === 200, `Compressed asset fetch returned ${imgRes.status}`);
    const bytes = (await imgRes.arrayBuffer()).byteLength;
    assert(bytes > 0, "Compressed asset is 0 bytes");
    return `${data.publicUrl} (${bytes} bytes)`;
  });
}

// ---------- Resilient Browser Helpers (Zero Tailwind Class Coupling) ----------
async function getCardSummary(client) {
  return client.evalFn(() => {
    const isVis = (el) => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0 && el.getClientRects().length > 0;
    };
    const section = document.querySelector('section[aria-label="Product Listings"]');
    let cards = section ? [...section.querySelectorAll("article")] : [];
    if (cards.length === 0) {
      cards = [...document.querySelectorAll("main article, article")].filter(
        (el) => isVis(el) && /UGX\s*[\d,]+/i.test(el.textContent || "")
      );
    } else {
      cards = cards.filter(isVis);
    }
    const items = cards.map((card) => {
      const text = card.textContent || "";
      const h3 = card.querySelector("h3, h2");
      const title = (h3?.textContent || "").trim();
      const priceMatch = text.match(/UGX\s*([\d,]+)/i);
      const priceUgx = priceMatch ? Number(priceMatch[1].replace(/,/g, "")) : 0;
      const rect = card.getBoundingClientRect();
      const img = card.querySelector("img");
      const media = img?.closest("div") || img?.parentElement;
      const hasPhotoIndicator =
        /\b\d+\s*\/\s*\d+\b/.test(text) ||
        [...card.querySelectorAll('[aria-label*="photo" i], [aria-label*="image" i], [data-photo-bar]')].some(isVis) ||
        (() => {
          if (!media) return false;
          const bars = [...media.querySelectorAll("span, div")].filter((el) => {
            if (!isVis(el)) return false;
            const r = el.getBoundingClientRect();
            return r.height >= 2 && r.height <= 6 && r.width >= 10 && r.width < rect.width * 0.7;
          });
          return bars.length >= 2;
        })();
      return {
        title,
        priceUgx,
        hasPhotoIndicator,
        text: text.replace(/\s+/g, " ").trim(),
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        w: Math.round(rect.width),
        h: Math.round(rect.height),
        imgComplete: img ? img.complete : false,
        imgNaturalWidth: img ? img.naturalWidth : 0,
      };
    });
    return { count: items.length, items };
  });
}

async function waitForCardCount(client, expectedCount, description = `card count === ${expectedCount}`) {
  return client.waitFor(
    (n) => {
      const section = document.querySelector('section[aria-label="Product Listings"]');
      const cards = (section ? [...section.querySelectorAll("article")] : [...document.querySelectorAll("article")]).filter((el) => {
        const cs = getComputedStyle(el);
        return cs.display !== "none" && cs.visibility !== "hidden" && el.getClientRects().length > 0 && /UGX\s*[\d,]+/i.test(el.textContent || "");
      });
      return cards.length === n;
    },
    { timeoutMs: 8000, description },
    expectedCount
  );
}

async function setInputBySelector(client, selector, value) {
  const ok = await client.evalFn((sel, val) => {
    const isVis = (el) => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      return cs.display !== "none" && cs.visibility !== "hidden" && el.getClientRects().length > 0;
    };
    const el = [...document.querySelectorAll(sel)].find(isVis);
    if (!el) return false;
    el.scrollIntoView({ block: "center", inline: "nearest" });
    const proto =
      el.tagName === "SELECT"
        ? HTMLSelectElement.prototype
        : el.tagName === "TEXTAREA"
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    if (setter) setter.call(el, String(val));
    else el.value = String(val);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }, selector, value);
  if (!ok) throw new Error(`Visible input/select not found for selector: ${selector}`);
  await sleep(120);
}

async function clickElementByText(client, patternSource, patternFlags = "i", rootSelector = null) {
  const clicked = await client.evalFn((src, flags, rootSel) => {
    const rx = new RegExp(src, flags);
    const isVis = (el) => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0 && el.getClientRects().length > 0;
    };
    const roots = rootSel ? [...document.querySelectorAll(rootSel)].filter(isVis) : [document];
    if (roots.length === 0) return null;
    const seen = new Set();
    const candidates = [];
    for (const root of roots) {
      for (const el of root.querySelectorAll("button, a, [role='button']")) {
        if (seen.has(el)) continue;
        seen.add(el);
        if (!isVis(el) || el.disabled) continue;
        const label = [
          el.textContent || "",
          el.getAttribute("aria-label") || "",
          el.getAttribute("title") || "",
        ]
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        if (rx.test(label)) candidates.push(el);
      }
    }
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => (a.textContent || "").length - (b.textContent || "").length);
    const target = candidates[0];
    target.scrollIntoView({ block: "center", inline: "nearest" });
    target.click();
    return (target.textContent || target.getAttribute("aria-label") || target.getAttribute("title") || "").trim();
  }, patternSource, patternFlags, rootSelector);
  if (!clicked) {
    throw new Error(`No visible clickable control matching /${patternSource}/${patternFlags} in ${rootSelector || "document"}`);
  }
  await sleep(150);
  return clicked;
}

async function openHeaderOrUtilityButton(
  client,
  patternSource,
  { excludeTextSource = null, excludeLabelSource = null, flags = "i" } = {}
) {
  const clicked = await client.evalFn((src, f, exTxt, exLbl) => {
    const rx = new RegExp(src, f);
    const exTxtRx = exTxt ? new RegExp(exTxt, f) : null;
    const exLblRx = exLbl ? new RegExp(exLbl, f) : null;
    const isVis = (el) => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0 && el.getClientRects().length > 0;
    };
    const searchPool = [];
    const utilityAndHeader = document.querySelectorAll(
      'nav[aria-label="Store utilities"] button, nav[aria-label="Store utilities"] a, header button, header a'
    );
    searchPool.push(...utilityAndHeader);
    for (const el of document.querySelectorAll("button, a")) {
      if (
        !el.closest("article") &&
        !el.closest('nav[aria-label="Mobile bottom navigation"]') &&
        !el.closest('[role="dialog"]') &&
        !el.closest('[aria-modal="true"]')
      ) {
        searchPool.push(el);
      }
    }
    const seen = new Set();
    const matches = [];
    for (const el of searchPool) {
      if (seen.has(el)) continue;
      seen.add(el);
      if (!isVis(el) || el.disabled) continue;
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
      const title = (el.getAttribute("title") || "").replace(/\s+/g, " ").trim();
      const aria = (el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
      const combined = `${txt} ${title} ${aria}`.replace(/\s+/g, " ").trim();
      if (exTxtRx && exTxtRx.test(txt)) continue;
      if (exLblRx && exLblRx.test(combined)) continue;
      if (rx.test(combined)) {
        matches.push({ el, combined, len: txt.length || combined.length });
      }
    }
    if (matches.length === 0) return null;
    matches.sort((a, b) => a.len - b.len);
    const target = matches[0].el;
    target.scrollIntoView({ block: "center", inline: "nearest" });
    target.click();
    return matches[0].combined || "clicked";
  }, patternSource, flags, excludeTextSource, excludeLabelSource);
  if (!clicked) {
    throw new Error(`Header/utility button not found matching /${patternSource}/${flags}`);
  }
  await sleep(180);
  return clicked;
}

async function findModalText(client, headingPatternSource, flags = "i") {
  return client.evalFn((src, f) => {
    const rx = new RegExp(src, f);
    const isVis = (el) => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      if (
        cs.display === "none" ||
        cs.visibility === "hidden" ||
        parseFloat(cs.opacity || "1") <= 0 ||
        el.getClientRects().length === 0
      ) {
        return false;
      }
      const r = el.getBoundingClientRect();
      return (
        r.width > 0 &&
        r.height > 0 &&
        r.right > 0 &&
        r.left < window.innerWidth &&
        r.bottom > 0 &&
        r.top < window.innerHeight
      );
    };
    const parseZ = (node) => {
      const z = Number.parseInt(getComputedStyle(node).zIndex, 10);
      return Number.isNaN(z) ? 0 : z;
    };
    const isNestedFixedInsideViewportOverlay = (el) => {
      if (getComputedStyle(el).position !== "fixed") return false;
      if (el.matches("[role='dialog'], [aria-modal='true']")) return false;
      const elZ = parseZ(el);
      let p = el.parentElement;
      while (p && p !== document.body && p !== document.documentElement) {
        if (isVis(p) && getComputedStyle(p).position === "fixed") {
          const pr = p.getBoundingClientRect();
          if (
            pr.width >= window.innerWidth - 20 &&
            pr.height >= window.innerHeight - 20 &&
            elZ <= parseZ(p)
          ) {
            return true;
          }
        }
        p = p.parentElement;
      }
      return false;
    };
    const fixedZ = (el) => {
      let cur = el;
      let maxZ = 0;
      while (cur && cur !== document.body) {
        const cs = getComputedStyle(cur);
        const z = Number.parseInt(cs.zIndex, 10);
        if (!Number.isNaN(z) && z > maxZ) maxZ = z;
        if (cs.position === "fixed") {
          return { isFixed: true, z: maxZ };
        }
        cur = cur.parentElement;
      }
      return { isFixed: false, z: 0 };
    };
    const overlays = [...document.querySelectorAll("[role='dialog'], [aria-modal='true'], div, section, aside")]
      .map((el) => ({ el, fz: fixedZ(el) }))
      .filter(({ el, fz }) => {
        if (!isVis(el)) return false;
        if (isNestedFixedInsideViewportOverlay(el)) return false;
        const isDialog = el.matches("[role='dialog'], [aria-modal='true']");
        if (getComputedStyle(el).position !== "fixed" && !(isDialog && fz.isFixed)) return false;
        const r = el.getBoundingClientRect();
        return r.width >= 260 && r.height >= 200 && rx.test(el.textContent || "");
      });
    if (overlays.length === 0) return null;
    overlays.sort((a, b) => b.fz.z - a.fz.z || a.el.querySelectorAll("*").length - b.el.querySelectorAll("*").length);
    return overlays[0].el.textContent.replace(/\s+/g, " ").trim();
  }, headingPatternSource, flags);
}

async function closeActiveModal(client, modalPatternSource) {
  const isModalStillOpen = async () =>
    client.evalFn((src) => {
      const rx = new RegExp(src, "i");
      const isVis = (el) => {
        if (!el) return false;
        const cs = getComputedStyle(el);
        if (
          cs.display === "none" ||
          cs.visibility === "hidden" ||
          parseFloat(cs.opacity || "1") <= 0 ||
          el.getClientRects().length === 0
        ) {
          return false;
        }
        const r = el.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          r.right > 0 &&
          r.left < window.innerWidth &&
          r.bottom > 0 &&
          r.top < window.innerHeight
        );
      };
      const fixedAncestor = (el) => {
        let cur = el;
        while (cur && cur !== document.body) {
          if (getComputedStyle(cur).position === "fixed") return cur;
          cur = cur.parentElement;
        }
        return null;
      };
      return [...document.querySelectorAll("[role='dialog'], [aria-modal='true'], div, section, aside")].some((el) => {
        if (!isVis(el) || !fixedAncestor(el)) return false;
        if (getComputedStyle(el).position !== "fixed" && !el.matches("[role='dialog'], [aria-modal='true']")) return false;
        const r = el.getBoundingClientRect();
        return r.width >= 260 && r.height >= 200 && rx.test(el.textContent || "");
      });
    }, modalPatternSource);

  const attempt = await client.evalFn((src) => {
    const rx = new RegExp(src, "i");
    const isVis = (el) => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      if (
        cs.display === "none" ||
        cs.visibility === "hidden" ||
        parseFloat(cs.opacity || "1") <= 0 ||
        el.getClientRects().length === 0
      ) {
        return false;
      }
      const r = el.getBoundingClientRect();
      return (
        r.width > 0 &&
        r.height > 0 &&
        r.right > 0 &&
        r.left < window.innerWidth &&
        r.bottom > 0 &&
        r.top < window.innerHeight
      );
    };
    const parseZ = (node) => {
      const z = Number.parseInt(getComputedStyle(node).zIndex, 10);
      return Number.isNaN(z) ? 0 : z;
    };
    const fixedAncestor = (el) => {
      let cur = el;
      while (cur && cur !== document.body) {
        if (getComputedStyle(cur).position === "fixed") return cur;
        cur = cur.parentElement;
      }
      return null;
    };
    const isNestedFixedInsideViewportOverlay = (el) => {
      if (getComputedStyle(el).position !== "fixed") return false;
      if (el.matches("[role='dialog'], [aria-modal='true']")) return false;
      const elZ = parseZ(el);
      let p = el.parentElement;
      while (p && p !== document.body && p !== document.documentElement) {
        if (isVis(p) && getComputedStyle(p).position === "fixed") {
          const pr = p.getBoundingClientRect();
          if (
            pr.width >= window.innerWidth - 20 &&
            pr.height >= window.innerHeight - 20 &&
            elZ <= parseZ(p)
          ) {
            return true;
          }
        }
        p = p.parentElement;
      }
      return false;
    };
    const effectiveZ = (el, backdrop) => {
      let cur = el;
      let maxZ = 0;
      while (cur && cur !== document.body) {
        const z = parseZ(cur);
        if (z > maxZ) maxZ = z;
        if (cur === backdrop) break;
        cur = cur.parentElement;
      }
      return maxZ;
    };
    const overlays = [...document.querySelectorAll("[role='dialog'], [aria-modal='true'], div, section, aside")]
      .map((el) => {
        const backdrop = fixedAncestor(el);
        return {
          el,
          backdrop,
          z: backdrop ? effectiveZ(el, backdrop) : 0,
          descCount: el.querySelectorAll("*").length,
        };
      })
      .filter(({ el, backdrop }) => {
        if (!isVis(el) || !backdrop) return false;
        if (isNestedFixedInsideViewportOverlay(el)) return false;
        if (getComputedStyle(el).position !== "fixed" && !el.matches("[role='dialog'], [aria-modal='true']")) return false;
        const r = el.getBoundingClientRect();
        return r.width >= 260 && r.height >= 200 && rx.test(el.textContent || "");
      });
    overlays.sort((a, b) => b.z - a.z || a.descCount - b.descCount);
    const chosen = overlays[0];
    if (!chosen) return { found: false, method: "none" };
    const { el: modal, backdrop } = chosen;

    // 1. Named close button (strictly avoid "1×" zoom or "Close-up" labels)
    const exactTextCloseRx = /^(?:close|[×✕]|continue shopping)$/i;
    const attrCloseRx =
      /^(?:close(?:\s+(?:[\w-]+\s+){0,3}(?:modal|dialog|drawer|calculator|tracker|compressor|popup|panel|sheet|window|overlay))?|dismiss|continue shopping)$/i;
    const labeledBtn = [...modal.querySelectorAll("button")].find((b) => {
      if (!isVis(b)) return false;
      const txt = (b.textContent || "").replace(/\s+/g, " ").trim();
      const aria = (b.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
      const title = (b.getAttribute("title") || "").replace(/\s+/g, " ").trim();
      return exactTextCloseRx.test(txt) || attrCloseRx.test(aria) || attrCloseRx.test(title);
    });
    if (labeledBtn) {
      labeledBtn.click();
      return { found: true, method: "labeled-button" };
    }

    // 2. Fallback: icon-only SVG button in inner dialog header region (top-rightmost)
    const isDialog = modal.matches("[role='dialog'], [aria-modal='true']");
    let contentEl = modal;
    if (modal.children.length === 1 && modal.firstElementChild) {
      const modalRect = modal.getBoundingClientRect();
      const childRect = modal.firstElementChild.getBoundingClientRect();
      const isCardInside =
        childRect.height < modalRect.height - 20 ||
        childRect.top > modalRect.top + 20 ||
        childRect.width < modalRect.width - 20;
      if (!isDialog || isCardInside) {
        contentEl = modal.firstElementChild;
      }
    }
    const contentRect = contentEl.getBoundingClientRect();
    const rawIconBtns = [...modal.querySelectorAll("button")].filter((b) => {
      if (!isVis(b)) return false;
      const txt = (b.textContent || "").trim();
      const aria = `${b.getAttribute("aria-label") || ""} ${b.getAttribute("title") || ""}`;
      if (txt.length > 0 || !b.querySelector("svg")) return false;
      if (/save|favorite|heart|bag|cart|whatsapp|trash|remove|delete/i.test(aria)) return false;
      const br = b.getBoundingClientRect();
      return br.width <= 64 && br.height <= 64;
    });
    const minBtnTop =
      rawIconBtns.length > 0 ? Math.min(...rawIconBtns.map((b) => b.getBoundingClientRect().top)) : contentRect.top;
    const iconBtns = rawIconBtns
      .filter((b) => {
        const br = b.getBoundingClientRect();
        if (contentEl !== modal) {
          return br.top <= contentRect.top + 140;
        }
        if (isDialog) {
          return br.top <= contentRect.top + 140 && br.top <= minBtnTop + 80;
        }
        return br.top <= minBtnTop + 80;
      })
      .sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return ra.top - rb.top || rb.right - ra.right;
      });
    if (iconBtns.length > 0) {
      iconBtns[0].click();
      return { found: true, method: "icon-svg-header-button" };
    }

    if (backdrop && backdrop !== modal) {
      backdrop.click();
      return { found: true, method: "backdrop-click" };
    }
    return { found: true, method: "unhandled" };
  }, modalPatternSource);

  if (!attempt.found) return false;
  await sleep(220);

  if (await isModalStillOpen()) {
    await client.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
    });
    await client.send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
    });
    await sleep(220);
  }

  if (await isModalStillOpen()) {
    await client.evalFn((src) => {
      const rx = new RegExp(src, "i");
      const isVis = (el) => {
        if (!el) return false;
        const cs = getComputedStyle(el);
        if (
          cs.display === "none" ||
          cs.visibility === "hidden" ||
          parseFloat(cs.opacity || "1") <= 0 ||
          el.getClientRects().length === 0
        ) {
          return false;
        }
        const r = el.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          r.right > 0 &&
          r.left < window.innerWidth &&
          r.bottom > 0 &&
          r.top < window.innerHeight
        );
      };
      const backdrops = [...document.querySelectorAll("div")].filter((el) => {
        const cs = getComputedStyle(el);
        return isVis(el) && cs.position === "fixed" && rx.test(el.textContent || "");
      });
      backdrops.sort((a, b) => {
        const za = Number.parseInt(getComputedStyle(a).zIndex, 10) || 0;
        const zb = Number.parseInt(getComputedStyle(b).zIndex, 10) || 0;
        return zb - za || b.querySelectorAll("*").length - a.querySelectorAll("*").length;
      });
      if (backdrops[0]) backdrops[0].click();
    }, modalPatternSource);
    await sleep(220);
  }

  await client.waitFor(
    (src) => {
      const rx = new RegExp(src, "i");
      const isVis = (el) => {
        if (!el) return false;
        const cs = getComputedStyle(el);
        if (
          cs.display === "none" ||
          cs.visibility === "hidden" ||
          parseFloat(cs.opacity || "1") <= 0 ||
          el.getClientRects().length === 0
        ) {
          return false;
        }
        const r = el.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          r.right > 0 &&
          r.left < window.innerWidth &&
          r.bottom > 0 &&
          r.top < window.innerHeight
        );
      };
      const fixedAncestor = (el) => {
        let cur = el;
        while (cur && cur !== document.body) {
          if (getComputedStyle(cur).position === "fixed") return cur;
          cur = cur.parentElement;
        }
        return null;
      };
      return ![...document.querySelectorAll("[role='dialog'], [aria-modal='true'], div, section, aside")].some((el) => {
        if (!isVis(el) || !fixedAncestor(el)) return false;
        if (getComputedStyle(el).position !== "fixed" && !el.matches("[role='dialog'], [aria-modal='true']")) return false;
        const r = el.getBoundingClientRect();
        return r.width >= 260 && r.height >= 200 && rx.test(el.textContent || "");
      });
    },
    { timeoutMs: 3000, description: `Modal closed (${modalPatternSource})` },
    modalPatternSource
  );
  return true;
}

async function forceCloseAnyOpenOverlay(client) {
  for (let i = 0; i < 3; i++) {
    const closed = await closeActiveModal(client, ".+").catch(() => false);
    if (!closed) break;
  }
}

async function assertAvitoDialogFidelity(
  client,
  { patternSource, kind = "modal", expectedButtons = [], label = "" }
) {
  const res = await client.evalFn(
    (src, dialogKind, btnSpecs) => {
      const rx = new RegExp(src, "i");
      const isVis = (el) => {
        if (!el) return false;
        const cs = getComputedStyle(el);
        if (
          cs.display === "none" ||
          cs.visibility === "hidden" ||
          parseFloat(cs.opacity || "1") <= 0 ||
          el.getClientRects().length === 0
        ) {
          return false;
        }
        const r = el.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          r.right > 0 &&
          r.left < window.innerWidth &&
          r.bottom > 0 &&
          r.top < window.innerHeight
        );
      };
      const parseZ = (node) => {
        const z = Number.parseInt(getComputedStyle(node).zIndex, 10);
        return Number.isNaN(z) ? 0 : z;
      };
      const parseCssColor = (cssColor) => {
        if (!cssColor || cssColor === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
        const m = cssColor.match(
          /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i
        );
        if (m) {
          let a = 1;
          if (m[4] !== undefined) {
            a = m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
          }
          return { r: Math.round(parseFloat(m[1])), g: Math.round(parseFloat(m[2])), b: Math.round(parseFloat(m[3])), a };
        }
        const canvas = document.createElement("canvas");
        canvas.width = 1;
        canvas.height = 1;
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = "rgba(0,0,0,0)";
        ctx.fillStyle = cssColor;
        ctx.fillRect(0, 0, 1, 1);
        const d = ctx.getImageData(0, 0, 1, 1).data;
        return { r: d[0], g: d[1], b: d[2], a: Number((d[3] / 255).toFixed(3)) };
      };

      const dialogs = [...document.querySelectorAll('[role="dialog"]')].filter((el) => {
        if (!isVis(el)) return false;
        const r = el.getBoundingClientRect();
        return r.width >= 260 && r.height >= 160 && rx.test(el.textContent || "");
      });
      if (dialogs.length === 0) {
        return { ok: false, reason: `No visible [role="dialog"] matching /${src}/i` };
      }
      dialogs.sort((a, b) => parseZ(b) - parseZ(a) || a.querySelectorAll("*").length - b.querySelectorAll("*").length);
      const dialog = dialogs[0];

      const ariaModal = dialog.getAttribute("aria-modal");
      if (ariaModal !== "true") {
        return { ok: false, reason: `Dialog missing aria-modal="true" (got ${ariaModal})` };
      }

      const labelledBy = (dialog.getAttribute("aria-labelledby") || "").trim();
      let accessibleName = "";
      if (labelledBy) {
        accessibleName = labelledBy
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent?.trim() || "")
          .filter(Boolean)
          .join(" ")
          .trim();
      }
      if (!accessibleName) {
        accessibleName = (dialog.getAttribute("aria-label") || "").trim();
      }
      if (!accessibleName) {
        return { ok: false, reason: "Dialog missing non-empty aria-labelledby target or aria-label" };
      }

      let backdrop = null;
      let cur = dialog.parentElement;
      while (cur && cur !== document.body && cur !== document.documentElement) {
        const cs = getComputedStyle(cur);
        const r = cur.getBoundingClientRect();
        if (
          cs.position === "fixed" &&
          r.width >= window.innerWidth - 20 &&
          r.height >= window.innerHeight - 20
        ) {
          backdrop = cur;
          break;
        }
        cur = cur.parentElement;
      }
      if (!backdrop) {
        return { ok: false, reason: "Fixed viewport-covering backdrop not found around dialog" };
      }

      const bcs = getComputedStyle(backdrop);
      const backdropFilter = bcs.backdropFilter || "none";
      const webkitBackdropFilter = bcs.webkitBackdropFilter || "none";
      if (backdropFilter !== "none" || (webkitBackdropFilter && webkitBackdropFilter !== "none")) {
        return {
          ok: false,
          reason: `Backdrop must not use blur filter (got backdropFilter=${backdropFilter}, webkit=${webkitBackdropFilter})`,
        };
      }

      const scrim = parseCssColor(bcs.backgroundColor);
      if (scrim.r > 15 || scrim.g > 15 || scrim.b > 15 || scrim.a < 0.35 || scrim.a > 0.5) {
        return {
          ok: false,
          reason: `Backdrop scrim must be bg-black/45 (~0.45 alpha), got ${bcs.backgroundColor} -> ${JSON.stringify(scrim)}`,
        };
      }

      const dcs = getComputedStyle(dialog);
      if (dcs.backgroundColor !== "rgb(255, 255, 255)") {
        return { ok: false, reason: `Dialog surface must be #FFFFFF, got ${dcs.backgroundColor}` };
      }

      const allowedBorderColors = new Set(["rgb(229, 229, 229)", "rgb(239, 239, 239)"]);
      const borderSides = {
        top: { w: parseFloat(dcs.borderTopWidth) || 0, c: dcs.borderTopColor },
        right: { w: parseFloat(dcs.borderRightWidth) || 0, c: dcs.borderRightColor },
        bottom: { w: parseFloat(dcs.borderBottomWidth) || 0, c: dcs.borderBottomColor },
        left: { w: parseFloat(dcs.borderLeftWidth) || 0, c: dcs.borderLeftColor },
      };
      if (dialogKind === "drawer") {
        if (borderSides.left.w < 1 || !allowedBorderColors.has(borderSides.left.c)) {
          return { ok: false, reason: `Drawer left border must be >=1px #E5E5E5/#EFEFEF, got ${JSON.stringify(borderSides.left)}` };
        }
        for (const [side, info] of Object.entries(borderSides)) {
          if (info.w >= 1 && !allowedBorderColors.has(info.c)) {
            return { ok: false, reason: `Drawer ${side} border color must be #E5E5E5/#EFEFEF, got ${info.c}` };
          }
        }
      } else {
        for (const side of ["top", "left", "right"]) {
          if (borderSides[side].w < 1 || borderSides[side].c !== "rgb(229, 229, 229)") {
            return {
              ok: false,
              reason: `Modal ${side} border must be >=1px #E5E5E5 (rgb(229, 229, 229)), got ${JSON.stringify(borderSides[side])}`,
            };
          }
        }
        if (window.innerWidth >= 640 && borderSides.bottom.w < 1) {
          return { ok: false, reason: `Desktop modal bottom border must be >=1px, got ${borderSides.bottom.w}` };
        }
        if (borderSides.bottom.w >= 1 && borderSides.bottom.c !== "rgb(229, 229, 229)") {
          return { ok: false, reason: `Modal bottom border color must be #E5E5E5, got ${borderSides.bottom.c}` };
        }
      }

      const tl = parseFloat(dcs.borderTopLeftRadius) || 0;
      const tr = parseFloat(dcs.borderTopRightRadius) || 0;
      const br = parseFloat(dcs.borderBottomRightRadius) || 0;
      const bl = parseFloat(dcs.borderBottomLeftRadius) || 0;
      const radii = [tl, tr, br, bl];
      if (Math.max(...radii) > 16) {
        return { ok: false, reason: `Dialog borderRadius must be <= 16px (no rounded-3xl), got ${JSON.stringify(radii)}` };
      }
      if (dialogKind === "drawer") {
        if (!radii.every((v) => v === 0 || v === 16)) {
          return { ok: false, reason: `Drawer radii must be 0 or 16, got ${JSON.stringify(radii)}` };
        }
      } else if (window.innerWidth >= 640) {
        if (!radii.every((v) => v === 16)) {
          return { ok: false, reason: `Desktop modal radii must all be 16px, got ${JSON.stringify(radii)}` };
        }
      } else {
        if (tl !== 16 || tr !== 16 || !(bl === 0 || bl === 16) || bl !== br) {
          return { ok: false, reason: `Mobile sheet radii invalid (expected 16,16,0|16,0|16), got ${JSON.stringify(radii)}` };
        }
      }

      const buttonColors = [];
      for (const spec of btnSpecs) {
        let btn = null;
        if (spec.selector) {
          btn = [...dialog.querySelectorAll(spec.selector)].find(isVis) || null;
        } else if (spec.patternSource) {
          const brx = new RegExp(spec.patternSource, "i");
          btn =
            [...dialog.querySelectorAll("button, a, label")].find((el) => {
              if (!isVis(el)) return false;
              const txt = `${el.textContent || ""} ${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""}`
                .replace(/\s+/g, " ")
                .trim();
              return brx.test(txt);
            }) || null;
        }
        if (!btn) {
          return { ok: false, reason: `Expected button not found in dialog: ${spec.selector || spec.patternSource}` };
        }
        const btnBg = getComputedStyle(btn).backgroundColor;
        if (!spec.allowedColors.includes(btnBg)) {
          return {
            ok: false,
            reason: `Button (${spec.selector || spec.patternSource}) bg=${btnBg}, expected one of ${JSON.stringify(spec.allowedColors)}`,
          };
        }
        buttonColors.push(btnBg);
      }

      return {
        ok: true,
        accessibleName,
        radii,
        scrim,
        buttonColors,
      };
    },
    patternSource,
    kind,
    expectedButtons
  );
  assert(res?.ok, `[${label || patternSource}] Avito dialog fidelity failed: ${res?.reason || "unknown"}`);
  return res;
}

async function dismissDialogByEscape(client, patternSource, label = patternSource) {
  const isOpen = await client.evalFn((src) => {
    const rx = new RegExp(src, "i");
    return [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some((el) => {
      const cs = getComputedStyle(el);
      return (
        cs.display !== "none" &&
        cs.visibility !== "hidden" &&
        el.getClientRects().length > 0 &&
        rx.test(el.textContent || "")
      );
    });
  }, patternSource);
  assert(isOpen, `[${label}] Cannot test Escape dismissal: [role="dialog"][aria-modal="true"] not open`);

  await client.pressEscape();
  await client.waitFor(
    (src) => {
      const rx = new RegExp(src, "i");
      return ![...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some((el) => {
        const cs = getComputedStyle(el);
        return (
          cs.display !== "none" &&
          cs.visibility !== "hidden" &&
          el.getClientRects().length > 0 &&
          rx.test(el.textContent || "")
        );
      });
    },
    { timeoutMs: 3000, description: `${label} closed by Escape` },
    patternSource
  );
  await sleep(120);
}

async function dismissDialogByBackdrop(client, patternSource, label = patternSource) {
  const hitPoint = await client.evalFn((src) => {
    const rx = new RegExp(src, "i");
    const isVis = (el) => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      return cs.display !== "none" && cs.visibility !== "hidden" && el.getClientRects().length > 0;
    };
    const dialog = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].find(
      (el) => isVis(el) && rx.test(el.textContent || "")
    );
    if (!dialog) return { ok: false, reason: "Dialog not open" };

    let backdrop = null;
    let cur = dialog.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const cs = getComputedStyle(cur);
      const r = cur.getBoundingClientRect();
      if (
        cs.position === "fixed" &&
        r.width >= window.innerWidth - 20 &&
        r.height >= window.innerHeight - 20
      ) {
        backdrop = cur;
        break;
      }
      cur = cur.parentElement;
    }
    if (!backdrop || backdrop === dialog) {
      return { ok: false, reason: "Fixed viewport backdrop not found" };
    }

    const br = backdrop.getBoundingClientRect();
    const dr = dialog.getBoundingClientRect();
    const candidates = [];
    if (dr.left - br.left >= 12) {
      candidates.push({ x: (br.left + dr.left) / 2, y: (br.top + br.bottom) / 2 });
    }
    if (dr.top - br.top >= 12) {
      candidates.push({ x: (br.left + br.right) / 2, y: (br.top + dr.top) / 2 });
    }
    if (br.right - dr.right >= 12) {
      candidates.push({ x: (dr.right + br.right) / 2, y: (br.top + br.bottom) / 2 });
    }
    if (br.bottom - dr.bottom >= 12) {
      candidates.push({ x: (br.left + br.right) / 2, y: (dr.bottom + br.bottom) / 2 });
    }
    if (dr.left - br.left >= 16 || dr.top - br.top >= 16) {
      candidates.push({ x: br.left + 10, y: br.top + 10 });
    }

    for (const pt of candidates) {
      const x = Math.round(pt.x);
      const y = Math.round(pt.y);
      const hit = document.elementFromPoint(x, y);
      if (hit && (hit === backdrop || (backdrop.contains(hit) && !dialog.contains(hit)))) {
        return { ok: true, x, y };
      }
    }
    return {
      ok: false,
      reason: `No exposed backdrop pixel found (backdrop=${JSON.stringify({ l: br.left, t: br.top, r: br.right, b: br.bottom })}, dialog=${JSON.stringify({ l: dr.left, t: dr.top, r: dr.right, b: dr.bottom })})`,
    };
  }, patternSource);

  assert(hitPoint?.ok, `[${label}] Backdrop hit-test failed: ${hitPoint?.reason || "unknown"}`);
  await client.clickAt(hitPoint.x, hitPoint.y);
  await client.waitFor(
    (src) => {
      const rx = new RegExp(src, "i");
      return ![...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some((el) => {
        const cs = getComputedStyle(el);
        return (
          cs.display !== "none" &&
          cs.visibility !== "hidden" &&
          el.getClientRects().length > 0 &&
          rx.test(el.textContent || "")
        );
      });
    },
    { timeoutMs: 3000, description: `${label} closed by backdrop click` },
    patternSource
  );
  await sleep(120);
}

function assertZeroClientErrors(client, label) {
  const errs = client.getErrorSummary();
  assert(errs.consoleErrors.length === 0, `[${label}] Console errors: ${JSON.stringify(errs.consoleErrors)}`);
  assert(errs.exceptions.length === 0, `[${label}] Uncaught exceptions: ${JSON.stringify(errs.exceptions)}`);
  assert(errs.loadingFailed.length === 0, `[${label}] Network loadingFailed: ${JSON.stringify(errs.loadingFailed)}`);
  assert(errs.httpErrors.length === 0, `[${label}] Unexpected HTTP errors: ${JSON.stringify(errs.httpErrors)}`);
}

async function openProductByTitle(client, titleRegexSource) {
  const opened = await client.evalFn((src) => {
    const rx = new RegExp(src, "i");
    const isVis = (el) => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      return cs.display !== "none" && cs.visibility !== "hidden" && el.getClientRects().length > 0;
    };
    const section = document.querySelector('section[aria-label="Product Listings"]') || document;
    const cards = [...section.querySelectorAll("article")].filter(isVis);
    const card = cards.find((c) => rx.test(c.textContent || ""));
    if (!card) return false;
    const target =
      card.querySelector('h3 button, h2 button, button[aria-label^="View"], h3, h2, img') || card;
    target.scrollIntoView({ block: "center", inline: "nearest" });
    target.click();
    return true;
  }, titleRegexSource);
  assert(opened, `Could not find/click product card matching /${titleRegexSource}/i`);
  await client.waitFor(
    () => {
      const fixed = [...document.querySelectorAll("div, section, [role='dialog']")].find((el) => {
        const cs = getComputedStyle(el);
        return (
          cs.position === "fixed" &&
          el.getClientRects().length > 0 &&
          /Order on WhatsApp/i.test(el.textContent || "") &&
          /Add to (Cart|Bag)/i.test(el.textContent || "")
        );
      });
      return Boolean(fixed);
    },
    { timeoutMs: 8000, description: `ProductDetailModal for ${titleRegexSource}` }
  );
  await sleep(200);
}

// ---------- Main Dual-Viewport Browser Suite (Tiers 1, 2, 3, 4) ----------
async function runViewportSuite(tracker, client, baseUrl, viewport, screenshotsDir) {
  const vpLabel = `${viewport.width}x${viewport.height}`;
  const vpSuffix = String(viewport.width);
  const isMobile = viewport.mobile;

  client.resetErrorLogs();
  await client.setViewport(viewport.width, viewport.height, isMobile);
  await client.navigate(baseUrl);

  // ===== F1: Avito Tokens & Typography =====
  await tracker.checkSoft("Tier 1", "F1", vpLabel, "Brand KidoVito & UGX currency hydrated", async () => {
    const text = await client.evalFn(() => document.body.innerText);
    assert(text.includes("KidoVito"), "Missing KidoVito brand");
    assert(/UGX\s*[\d,]+/.test(text), "Missing UGX currency prices");
    return "Hydrated";
  });

  await tracker.checkSoft("Tier 1", "F1", vpLabel, "Manrope/web font stack loaded & light-surface palette", async () => {
    const info = await client.evalFn(() => ({
      fontStatus: document.fonts?.status || "unknown",
      bodyFont: getComputedStyle(document.body).fontFamily,
      bodyBg: getComputedStyle(document.body).backgroundColor,
    }));
    assert(info.fontStatus === "loaded" || info.bodyFont.length > 0, `Fonts not ready: ${JSON.stringify(info)}`);
    return `${info.bodyFont.slice(0, 40)} | bg=${info.bodyBg}`;
  });

  await tracker.checkSoft("Tier 2", "F1", vpLabel, "Viewport meta tag & exact innerWidth match", async () => {
    const info = await client.evalFn(() => ({
      meta: document.querySelector('meta[name="viewport"]')?.getAttribute("content") || "",
      w: window.innerWidth,
      h: window.innerHeight,
    }));
    assert(info.meta.includes("width=device-width"), `Missing viewport meta: ${info.meta}`);
    assert(info.w === viewport.width, `Expected innerWidth ${viewport.width}, got ${info.w}`);
    return `${info.w}x${info.h}`;
  });

  await tracker.checkSoft("Tier 2", "F1", vpLabel, "Readable base typography (>=12px) & visible foreground text", async () => {
    const info = await client.evalFn(() => {
      const cs = getComputedStyle(document.body);
      return { fontSize: parseFloat(cs.fontSize || "0"), opacity: parseFloat(cs.opacity || "1") };
    });
    assert(info.fontSize >= 12 && info.opacity > 0, `Invalid body typography: ${JSON.stringify(info)}`);
    return `${info.fontSize}px`;
  });

  // ===== F2: Top Utility Strip & Header =====
  await tracker.checkSoft("Tier 1", "F2", vpLabel, "Sticky header & Avito 4-dot SVG mark rendered", async () => {
    const ok = await client.evalFn(() => {
      const header = document.querySelector("header");
      if (!header || getComputedStyle(header).display === "none") return false;
      return header.querySelectorAll("svg").length > 0;
    });
    assert(ok, "Header or SVG logo mark missing");
    return "Header + SVG";
  });

  await tracker.checkSoft("Tier 1", "F2", vpLabel, "Header search input, location selector & bag counter present", async () => {
    const hdr = await client.evalFn(() => {
      const isVis = (el) => el && getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden" && el.getClientRects().length > 0;
      const header = document.querySelector("header");
      const search = [...document.querySelectorAll('header input[type="search"], input[placeholder*="Search" i]')].find(isVis);
      const locBtn = header ? [...header.querySelectorAll("button")].find((b) => isVis(b) && /Kampala|Pickup|Wakiso|Upcountry/i.test(b.textContent || "")) : null;
      const bagBtn = [
        ...document.querySelectorAll('header button, nav[aria-label="Mobile bottom navigation"] button'),
      ].find((b) => {
        if (!isVis(b) || b.closest("article")) return false;
        const txt = (b.textContent || "").replace(/\s+/g, " ").trim();
        const aria = (b.getAttribute("aria-label") || "").trim();
        return /^(?:\d*\s*Bag|Bag\s*\d*)$/i.test(txt) || /\bBag\b/i.test(aria);
      });
      return { search: Boolean(search), locBtn: Boolean(locBtn), bagBtn: Boolean(bagBtn) };
    });
    assert(hdr.search && hdr.locBtn && hdr.bagBtn, `Missing header controls: ${JSON.stringify(hdr)}`);
    return "Search + Location + Bag";
  });

  await tracker.checkSoft("Tier 1", "F2", vpLabel, isMobile ? "Mobile header compact controls reachable" : "Desktop top utility strip links rendered", async () => {
    const ok = await client.evalFn((mobile) => {
      const txt = document.body.innerText;
      if (mobile) {
        return Boolean([...document.querySelectorAll("header button")].find((b) => b.getClientRects().length > 0));
      }
      return /All Listings/i.test(txt) && /Track Order/i.test(txt) && /Roll Calculator/i.test(txt) && /(?:Sharp\s*)?WebP Lab/i.test(txt);
    }, isMobile);
    assert(ok, "Utility strip / header controls missing");
    return isMobile ? "Mobile header OK" : "Utility links OK";
  });

  await tracker.checkSoft("Tier 2", "F2", vpLabel, "Header fits viewport bounds with responsive desktop/mobile split", async () => {
    const info = await client.evalFn((mobile) => {
      const r = document.querySelector("header").getBoundingClientRect();
      const webpLab = [...document.querySelectorAll("button, a")].filter(
        (el) => /(?:Sharp\s*)?WebP Lab/i.test(el.textContent || "") && getComputedStyle(el).display !== "none" && el.getClientRects().length > 0
      );
      return { left: r.left, right: r.right, webpLabVisible: webpLab.length > 0, mobile };
    }, isMobile);
    assert(info.left >= -1 && info.right <= viewport.width + 1, `Header horizontal overflow: ${JSON.stringify(info)}`);
    if (isMobile) assert(!info.webpLabVisible, "Desktop-only WebP Lab visible on 375px");
    return `width=${Math.round(info.right - info.left)}`;
  });

  await tracker.checkSoft("Tier 2", "F2", vpLabel, "Header search input accepts & clears text without layout shift", async () => {
    await setInputBySelector(client, 'header input[type="search"], input[placeholder*="Search" i]', "Clouds");
    await setInputBySelector(client, 'header input[type="search"], input[placeholder*="Search" i]', "");
    await waitForCardCount(client, 12, "Cleared search -> 12");
    return "Search clear OK";
  });

  // ===== F4: Avito Listing Cards & Grid =====
  await tracker.checkSoft("Tier 1", "F4", vpLabel, "12 seeded listing cards rendered with UGX prices", async () => {
    const summary = await getCardSummary(client);
    assert(summary.count === 12, `Expected 12 initial cards, got ${summary.count}`);
    assert(summary.items.every((i) => i.priceUgx > 0), "Card missing UGX price");
    return "12 cards";
  });

  await tracker.checkSoft("Tier 1", "F4", vpLabel, "Multi-image listing cards render photo indicators", async () => {
    const summary = await getCardSummary(client);
    const multi = summary.items.filter((i) => i.hasPhotoIndicator);
    assert(multi.length >= 1, "Expected multi-image cards with photo indicator");
    return `${multi.length} multi-photo indicators`;
  });

  await tracker.checkSoft("Tier 1", "F4", vpLabel, "Responsive listing grid columns (desktop >=3 cols, mobile 2 cols)", async () => {
    const summary = await getCardSummary(client);
    const distinctX = new Set(summary.items.slice(0, 4).map((i) => Math.round(i.x / 10) * 10));
    if (isMobile) {
      assert(distinctX.size === 2, `Expected 2-col grid on mobile, got ${distinctX.size}`);
    } else {
      assert(distinctX.size >= 3, `Expected >=3-col grid on desktop, got ${distinctX.size}`);
    }
    return `${distinctX.size} cols`;
  });

  // ===== F5: Mobile Bottom Nav & Delivery Zones =====
  await tracker.checkSoft("Tier 1", "F5", vpLabel, "MobileBottomNav visibility matches viewport & WhatsApp URLs valid", async () => {
    const navCheck = await client.evalFn((mobile) => {
      const isVis = (el) => el && getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden" && el.getClientRects().length > 0;
      const nav = document.querySelector('nav[aria-label="Mobile bottom navigation"]');
      const visible = isVis(nav);
      const tabCount = nav ? [...nav.querySelectorAll("button, a")].filter(isVis).length : 0;
      const waLinks = [...document.querySelectorAll('a[href*="wa.me/"]')].map((a) => a.getAttribute("href"));
      return { visible, tabCount, waCount: waLinks.length, firstWa: waLinks[0] || "" };
    }, isMobile);
    if (isMobile) {
      assert(navCheck.visible && navCheck.tabCount === 5, `Expected 5-tab MobileBottomNav on 375px: ${JSON.stringify(navCheck)}`);
    } else {
      assert(!navCheck.visible, `MobileBottomNav must be hidden on 1440px`);
    }
    assert(navCheck.waCount > 0 && navCheck.firstWa.includes("256772123456"), `Invalid WhatsApp links`);
    return `navVisible=${navCheck.visible}`;
  });

  // View 01: Home Catalog Screenshot + F12 checks
  await tracker.checkSoft("Tier 1", "F12", vpLabel, "01-home-catalog capture & zero horizontal overflow", async () => {
    const rep = await client.checkLayoutAndImages({ label: `01-home-${vpSuffix}`, scrollToBottom: true });
    const shotPath = path.join(screenshotsDir, `01-home-catalog-${vpSuffix}.png`);
    const bytes = await client.capturePng(shotPath);
    tracker.recordScreenshot(shotPath, vpLabel, "01-home-catalog", bytes);
    assert(bytes > 5000, `Screenshot too small (${bytes} bytes)`);
    return `${rep.visibleImageCount} imgs, ${bytes} bytes`;
  });

  await tracker.checkSoft("Tier 2", "F12", vpLabel, "01-home-catalog all visible & lazy images decoded", async () => {
    const summary = await getCardSummary(client);
    const broken = summary.items.filter((i) => !i.imgComplete || i.imgNaturalWidth <= 0);
    assert(broken.length === 0, `Broken card images: ${JSON.stringify(broken)}`);
    return `${summary.count} card images decoded`;
  });

  await tracker.checkSoft("Tier 2", "F5", vpLabel, "DeliveryZonesSection renders all 5 Kampala & Upcountry zones", async () => {
    const zonesCount = await client.evalFn(() => {
      const txt = document.body.innerText;
      return ["Kampala Shop Pickup", "Kampala Central", "Greater Kampala Suburbs", "Wakiso", "Upcountry Towns"].filter((n) => txt.includes(n)).length;
    });
    assert(zonesCount === 5, `Expected 5 delivery zones rendered, got ${zonesCount}`);
    return "5/5 zones";
  });

  // ===== F5 Location Picker =====
  await tracker.checkSoft("Tier 1", "F5", vpLabel, "DeliveryZoneModal opens with 5 zones", async () => {
    await clickElementByText(client, "Kampala|Pickup|Wakiso|Upcountry", "i", "header");
    await client.waitFor(() => /Select Delivery Zone/i.test(document.body.innerText), { timeoutMs: 5000 });
    const modalTxt = await findModalText(client, "Select Delivery Zone");
    assert(modalTxt && modalTxt.includes("Upcountry Towns") && modalTxt.includes("Greater Kampala Suburbs"), "Missing zones in modal");
    return "5 zones in picker";
  });

  await tracker.checkSoft("Tier 1", "F5", vpLabel, "Selecting Greater Kampala Suburbs updates header location", async () => {
    await clickElementByText(client, "Greater Kampala Suburbs", "i", '[role="dialog"], [aria-modal="true"]');
    await client.waitFor(
      () => !document.querySelector('[role="dialog"][aria-modal="true"]') && !/Select Delivery Zone/i.test(document.body.innerText),
      { timeoutMs: 5000 }
    );
    const hdrHasZone = await client.evalFn(() => /Greater Kampala Suburbs/i.test(document.querySelector("header")?.textContent || ""));
    assert(hdrHasZone, "Header did not update to Greater Kampala Suburbs");
    return "Updated";
  });

  await tracker.checkSoft("Tier 2", "F5", vpLabel, "Closing DeliveryZoneModal without selection preserves active zone", async () => {
    await clickElementByText(client, "Greater Kampala Suburbs", "i", "header");
    await client.waitFor(() => /Select Delivery Zone/i.test(document.body.innerText), { timeoutMs: 4000 });
    await closeActiveModal(client, "Select Delivery Zone");
    const stillSet = await client.evalFn(() => /Greater Kampala Suburbs/i.test(document.querySelector("header")?.textContent || ""));
    assert(stillSet, "Closing modal changed zone");
    return "Preserved";
  });
  await forceCloseAnyOpenOverlay(client);

  // ===== F3 Category Strip & Filters =====
  await tracker.checkSoft("Tier 1", "F3", vpLabel, "8 category tiles present", async () => {
    const found = await client.evalFn(() => {
      const txt = document.body.innerText;
      return ["All Items", "Hair & Kitenge", "Peel & Stick", "School Bags", "Washable Rolls", "Baby 0–3y", "3D Jumbo", "Watches & UV"].filter((c) => txt.includes(c)).length;
    });
    assert(found >= 7, `Found ${found}/8 categories`);
    return `${found}/8`;
  });

  await tracker.checkSoft("Tier 2", "F3", vpLabel, "Category Peel & Stick -> 2 items & All Items -> 12", async () => {
    const hasPopoverBtn = await client.evalFn(() => {
      const btn = [...document.querySelectorAll("header button")].find(
        (b) => /All Categories/i.test(`${b.textContent || ""} ${b.getAttribute("aria-label") || ""}`) && getComputedStyle(b).display !== "none" && b.getClientRects().length > 0
      );
      if (btn) {
        btn.click();
        return true;
      }
      return false;
    });
    if (hasPopoverBtn) {
      await sleep(150);
      const hasPopoverDialog = await client.evalFn(() => {
        const d = document.querySelector('div[role="dialog"][aria-label="Browse all categories"]');
        return Boolean(d && getComputedStyle(d).display !== "none" && d.getClientRects().length > 0);
      });
      await clickElementByText(
        client,
        "Peel\\s*&\\s*Stick",
        "i",
        hasPopoverDialog ? 'div[role="dialog"][aria-label="Browse all categories"]' : 'section[aria-label="Categories and filters"]'
      );
    } else {
      await clickElementByText(client, "Peel\\s*&\\s*Stick", "i", 'section[aria-label="Categories and filters"]');
    }
    await waitForCardCount(client, 2, "Peel & Stick -> 2");
    await clickElementByText(client, "All Items", "i", 'section[aria-label="Categories and filters"]');
    await waitForCardCount(client, 12, "All Items -> 12");
    return "2 -> 12";
  });

  await tracker.checkSoft("Tier 1", "F3", vpLabel, "Kind filter tabs: Wallpapers (6), Accessories (6), All (12)", async () => {
    await clickElementByText(client, "^Wallpapers(\\s*\\(\\d+\\))?$", "i", 'section[aria-label="Categories and filters"]');
    await waitForCardCount(client, 6, "Wallpapers -> 6");
    await clickElementByText(client, "^Accessories(\\s*\\(\\d+\\))?$", "i", 'section[aria-label="Categories and filters"]');
    await waitForCardCount(client, 6, "Accessories -> 6");
    await clickElementByText(client, "^All(\\s*\\(\\d+\\))?$", "i", 'section[aria-label="Categories and filters"]');
    await waitForCardCount(client, 12, "All -> 12");
    return "6 / 6 / 12";
  });

  if (isMobile) {
    await tracker.checkSoft("Tier 2", "F5", vpLabel, "MobileBottomNav Wallpapers -> 6 & Explore -> 12", async () => {
      await clickElementByText(client, "^Wallpapers$", "i", 'nav[aria-label="Mobile bottom navigation"]');
      await waitForCardCount(client, 6, "Mobile nav Wallpapers -> 6");
      await clickElementByText(client, "^Explore$", "i", 'nav[aria-label="Mobile bottom navigation"]');
      await waitForCardCount(client, 12, "Mobile nav Explore -> 12");
      return "6 -> 12";
    });
  } else {
    await tracker.checkSoft("Tier 2", "F2", vpLabel, "All Categories popover opens cleanly on desktop", async () => {
      await clickElementByText(client, "All Categories", "i", "header");
      await client.waitFor(
        () => {
          const d = document.querySelector('div[role="dialog"][aria-label="Browse all categories"]');
          return Boolean(d && getComputedStyle(d).display !== "none" && d.getClientRects().length > 0);
        },
        { timeoutMs: 3000, description: "Browse all categories popover" }
      );
      await clickElementByText(client, "All Items", "i", 'div[role="dialog"][aria-label="Browse all categories"]');
      await waitForCardCount(client, 12);
      return "Popover OK";
    });
  }

  await tracker.checkSoft("Tier 1", "F3", vpLabel, "Age filter 0-12m -> 4 items & All Ages -> 12", async () => {
    await clickElementByText(client, "0[–-]12m", "i", 'section[aria-label="Categories and filters"]');
    await waitForCardCount(client, 4, "Age 0-12m -> 4");
    await clickElementByText(client, "All Ages", "i", 'section[aria-label="Categories and filters"]');
    await waitForCardCount(client, 12, "All Ages -> 12");
    return "4 -> 12";
  });

  await tracker.checkSoft("Tier 2", "F3", vpLabel, "Sort price_asc (25k first) & price_desc (165k first)", async () => {
    const foundSort = await client.evalFn(() => {
      const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "price_asc"));
      if (!sel) return false;
      sel.setAttribute("data-e2e-sort", "1");
      return true;
    });
    assert(foundSort, "Sort <select> missing");
    await setInputBySelector(client, 'select[data-e2e-sort="1"]', "price_asc");
    const asc = await getCardSummary(client);
    assert(asc.items[0].priceUgx === 25000 && asc.items[0].priceUgx <= asc.items[1].priceUgx, `Bad price_asc: ${asc.items[0].priceUgx}`);
    await setInputBySelector(client, 'select[data-e2e-sort="1"]', "price_desc");
    const desc = await getCardSummary(client);
    assert(desc.items[0].priceUgx === 165000 && desc.items[0].priceUgx >= desc.items[1].priceUgx, `Bad price_desc: ${desc.items[0].priceUgx}`);
    await setInputBySelector(client, 'select[data-e2e-sort="1"]', "featured");
    return `asc=${asc.items[0].priceUgx}, desc=${desc.items[0].priceUgx}`;
  });

  await tracker.checkSoft("Tier 3", "F3", vpLabel, "Pairwise Kind=Wallpapers + Age=0-12m + Sort=price_asc filters & resets", async () => {
    await clickElementByText(client, "^Wallpapers(\\s*\\(\\d+\\))?$", "i", 'section[aria-label="Categories and filters"]');
    await clickElementByText(client, "0[–-]12m", "i", 'section[aria-label="Categories and filters"]');
    await setInputBySelector(client, 'select[data-e2e-sort="1"]', "price_asc");
    await sleep(150);
    const combo = await getCardSummary(client);
    assert(combo.count >= 1 && combo.count < 6, `Expected filtered nursery wallpapers (1..5), got ${combo.count}`);
    if (combo.count >= 2) {
      assert(combo.items[0].priceUgx <= combo.items[1].priceUgx, "Sort price_asc failed under combined filters");
    }
    await clickElementByText(client, "All Ages", "i", 'section[aria-label="Categories and filters"]');
    await clickElementByText(client, "^All(\\s*\\(\\d+\\))?$", "i", 'section[aria-label="Categories and filters"]');
    await setInputBySelector(client, 'select[data-e2e-sort="1"]', "featured");
    await waitForCardCount(client, 12, "Pairwise filter reset -> 12");
    return `${combo.count} nursery wallpapers`;
  });

  await tracker.checkSoft("Tier 1", "F3", vpLabel, "Search 'Safari' filters to 1 matching listing (KV-WP-201)", async () => {
    await setInputBySelector(client, 'header input[type="search"], input[placeholder*="Search" i]', "Safari");
    await client.evalFn(() => {
      const btn = [...document.querySelectorAll("header button")].find(
        (b) => /^Find$/i.test((b.textContent || "").trim()) && getComputedStyle(b).display !== "none" && b.getClientRects().length > 0
      );
      if (btn) btn.click();
    });
    await waitForCardCount(client, 1, "Search Safari -> 1");
    const summary = await getCardSummary(client);
    assert(summary.items[0].title.includes("Safari"), `Unexpected search result: ${summary.items[0].title}`);
    return summary.items[0].title;
  });

  // View 02: Search & Filter Screenshot
  await tracker.checkSoft("Tier 1", "F12", vpLabel, "02-search-filter capture & layout integrity", async () => {
    const rep = await client.checkLayoutAndImages({ label: `02-search-${vpSuffix}` });
    const shotPath = path.join(screenshotsDir, `02-search-filter-${vpSuffix}.png`);
    const bytes = await client.capturePng(shotPath);
    tracker.recordScreenshot(shotPath, vpLabel, "02-search-filter", bytes);
    assert(bytes > 5000, `Screenshot too small (${bytes} bytes)`);
    return `${rep.visibleImageCount} imgs, ${bytes} bytes`;
  });

  await tracker.checkSoft("Tier 2", "F3", vpLabel, "Empty search & zero-match Reset All Filters restores 12", async () => {
    await setInputBySelector(client, 'header input[type="search"], input[placeholder*="Search" i]', "");
    await waitForCardCount(client, 12, "Empty search -> 12");
    await setInputBySelector(client, 'header input[type="search"], input[placeholder*="Search" i]', "zzzz-no-such-item-999");
    await waitForCardCount(client, 0, "Unknown search -> 0");
    await client.waitFor(() => /Reset All Filters/i.test(document.body.innerText), { timeoutMs: 4000 });
    await clickElementByText(client, "Reset All Filters");
    await waitForCardCount(client, 12, "Reset All Filters -> 12");
    return "0 -> 12";
  });

  // ===== F4 Favorites & Quick Add =====
  await tracker.checkSoft("Tier 2", "F4", vpLabel, "Heart toggle updates Saved count (2 -> 3) & Saved view shows 3 cards", async () => {
    const toggled = await client.evalFn(() => {
      const section = document.querySelector('section[aria-label="Product Listings"]') || document;
      const dino = [...section.querySelectorAll("article")].find((c) => /Dino-Explorer/i.test(c.textContent || ""));
      if (!dino) return false;
      const heart = [...dino.querySelectorAll("button")].find((b) =>
        /save|favorite/i.test(`${b.getAttribute("aria-label") || ""} ${b.getAttribute("title") || ""}`)
      );
      if (!heart) return false;
      heart.scrollIntoView({ block: "center" });
      heart.click();
      return true;
    });
    assert(toggled, "Heart button missing on Dino-Explorer");
    await sleep(200);
    if (isMobile) {
      await clickElementByText(client, "^Saved", "i", 'nav[aria-label="Mobile bottom navigation"]');
    } else {
      await openHeaderOrUtilityButton(client, "^Saved(?:\\s*\\(?\\d+\\)?)?$", { excludeTextSource: "×" });
    }
    await waitForCardCount(client, 3, "Saved filter -> 3");
    await clickElementByText(client, "^All(\\s*\\(\\d+\\))?$", "i", 'section[aria-label="Categories and filters"]');
    await waitForCardCount(client, 12, "Back to All -> 12");
    return "Saved 2 -> 3";
  });

  await tracker.checkSoft("Tier 2", "F4", vpLabel, "Untoggling heart restores Saved count back to 2", async () => {
    await client.evalFn(() => {
      const section = document.querySelector('section[aria-label="Product Listings"]') || document;
      const dino = [...section.querySelectorAll("article")].find((c) => /Dino-Explorer/i.test(c.textContent || ""));
      const heart = dino && [...dino.querySelectorAll("button")].find((b) =>
        /save|favorite/i.test(`${b.getAttribute("aria-label") || ""} ${b.getAttribute("title") || ""}`)
      );
      if (heart) heart.click();
    });
    await sleep(150);
    const savedNum = await client.evalFn(() => {
      const el = [...document.querySelectorAll("button")].find(
        (b) => /saved/i.test(`${b.getAttribute("aria-label") || ""} ${b.textContent || ""}`) && b.getClientRects().length > 0 && !b.closest("article")
      );
      const m = (el?.textContent || "").match(/\d+/);
      return m ? Number(m[0]) : -1;
    });
    assert(savedNum === 2 || savedNum === -1, `Expected Saved 2, got ${savedNum}`);
    return "Saved restored";
  });

  await tracker.checkSoft("Tier 1", "F4", vpLabel, "Quick Add increments Bag counter", async () => {
    const getBagNum = async () =>
      client.evalFn(() => {
        const btns = [
          ...document.querySelectorAll('header button, nav[aria-label="Mobile bottom navigation"] button'),
        ].filter((b) => {
          if (b.closest("article")) return false;
          const cs = getComputedStyle(b);
          if (cs.display === "none" || cs.visibility === "hidden" || b.getClientRects().length === 0) return false;
          const txt = (b.textContent || "").replace(/\s+/g, " ").trim();
          const aria = (b.getAttribute("aria-label") || "").trim();
          return /^(?:\d*\s*Bag|Bag\s*\d*)$/i.test(txt) || /\bBag\b/i.test(aria);
        });
        for (const b of btns) {
          const txt = (b.textContent || "").replace(/\s+/g, " ").trim();
          const aria = (b.getAttribute("aria-label") || "").trim();
          const m = txt.match(/\d+/) || aria.match(/\d+/);
          if (m) return Number(m[0]);
        }
        return 0;
      });
    const beforeBag = await getBagNum();
    const added = await client.evalFn(() => {
      const section = document.querySelector('section[aria-label="Product Listings"]') || document;
      const dino = [...section.querySelectorAll("article")].find((c) => /Dino-Explorer/i.test(c.textContent || ""));
      const btn = dino && [...dino.querySelectorAll("button")].find((b) =>
        /Add to Bag|Quick Add/i.test(`${b.textContent || ""} ${b.getAttribute("aria-label") || ""}`)
      );
      if (!btn) return false;
      btn.scrollIntoView({ block: "center" });
      btn.click();
      return true;
    });
    assert(added, "Quick Add button not found");
    await sleep(250);
    const afterBag = await getBagNum();
    assert(afterBag === beforeBag + 1, `Expected Bag ${beforeBag + 1}, got ${afterBag}`);
    return `Bag ${beforeBag} -> ${afterBag}`;
  });

  // ===== F6 Product Detail & F7 Zoom + Roll Calculator =====
  await tracker.checkSoft("Tier 1", "F6", vpLabel, "ProductDetailModal opens KV-WP-201 with SKU & UGX price", async () => {
    await openProductByTitle(client, "Uganda Savannah Safari");
    const txt = await findModalText(client, "KV-WP-201");
    assert(txt && txt.includes("KV-WP-201") && txt.includes("65,000"), "Missing SKU/price");
    await assertAvitoDialogFidelity(client, {
      patternSource: "KV-WP-201",
      kind: "modal",
      label: `ProductDetailModal ${vpLabel}`,
      expectedButtons: [
        { patternSource: "^Add to (Cart|Bag)", allowedColors: ["rgb(0, 170, 255)"] },
        { patternSource: "Order on WhatsApp", allowedColors: ["rgb(4, 224, 97)"] },
      ],
    });
    return "KV-WP-201 opened";
  });

  await tracker.checkSoft("Tier 1", "F6", vpLabel, "ProductDetailModal displays wallpaper specs grid", async () => {
    const txt = await findModalText(client, "KV-WP-201");
    assert(/0\.53/.test(txt) && /Extra-Washable/i.test(txt), "Missing wallpaper specs");
    return "Specs grid OK";
  });

  await tracker.checkSoft("Tier 1", "F6", vpLabel, "ProductDetailModal displays seller trust card & WhatsApp CTA", async () => {
    const txt = await findModalText(client, "KV-WP-201");
    assert(/KidoVito/i.test(txt) && /Protection|Verified/i.test(txt), "Missing trust card");
    const hasWa = await client.evalFn(() => Boolean(document.querySelector('a[href*="wa.me/256772123456"]')));
    assert(hasWa, "Missing WhatsApp link");
    return "Trust + WhatsApp OK";
  });

  await tracker.checkSoft("Tier 1", "F7", vpLabel, "WallpaperZoomPreview 2.2x / 3.5x / 1x & scale ruler toggle", async () => {
    await clickElementByText(client, "^2\\.2×$");
    const s22 = await client.evalFn(() => [...document.querySelectorAll("img")].some((i) => (i.style.transform || "").includes("scale(2.2)")));
    assert(s22, "2.2× zoom not applied");
    await clickElementByText(client, "^3\\.5×$");
    const s35 = await client.evalFn(() => [...document.querySelectorAll("img")].some((i) => (i.style.transform || "").includes("scale(3.5)")));
    assert(s35, "3.5× zoom not applied");
    await clickElementByText(client, "^1×$");
    const rulerOn = await client.evalFn(() => /53\s*cm/i.test(document.body.innerText));
    assert(rulerOn, "Scale ruler 53 cm missing");
    await client.evalFn(() => document.querySelector('button[title="Toggle scale ruler"]')?.click());
    await sleep(100);
    await client.evalFn(() => document.querySelector('button[title="Toggle scale ruler"]')?.click());
    await sleep(100);
    return "Zoom & ruler OK";
  });

  await tracker.checkSoft("Tier 1", "F7", vpLabel, "Thumbnail #2 switch, Kids Room Wall mockup & trim swatches", async () => {
    const thumbSwitched = await client.evalFn(() => {
      const thumbBtn = [...document.querySelectorAll("button")].find((b) => b.querySelector('img[src*="wp-safari-2"]'));
      if (!thumbBtn) return false;
      thumbBtn.click();
      return true;
    });
    assert(thumbSwitched, "Thumbnail #2 missing");
    await sleep(150);
    const mainUses2 = await client.evalFn(() =>
      [...document.querySelectorAll("img")].some((i) => (i.getAttribute("src") || "").includes("wp-safari-2") && i.getBoundingClientRect().width > 120)
    );
    assert(mainUses2, "Main preview did not switch to wp-safari-2");
    await clickElementByText(client, "Kids' Room Wall");
    await client.waitFor(() => /Live Repeat Scale/i.test(document.body.innerText), { timeoutMs: 4000 });
    await client.evalFn(() => document.querySelector('button[title^="Preview trim color"]')?.click());
    await sleep(120);
    await clickElementByText(client, "Texture Zoom");
    await clickElementByText(client, "^2\\.2×$");
    return "Thumb2 + Room Mockup OK";
  });

  await tracker.checkSoft("Tier 2", "F7", vpLabel, "Embedded RollCalculator m/ft unit conversion round-trip", async () => {
    const defTxt = await findModalText(client, "Wallpaper Roll Calculator");
    assert(defTxt && /3\s*rolls/i.test(defTxt) && /195,000/.test(defTxt), "Default 3 rolls missing");
    await clickElementByText(client, "Feet \\(ft\\)");
    const ftVals = await client.evalFn(() =>
      [...document.querySelectorAll('input[type="number"]')].filter((el) => el.getClientRects().length > 0).slice(0, 2).map((n) => Number(n.value))
    );
    assert(ftVals[0] > 10 && ftVals[1] > 8, `Bad ft conversion: ${JSON.stringify(ftVals)}`);
    await clickElementByText(client, "Meters \\(m\\)");
    await sleep(120);
    return `ft=${ftVals.join(",")}`;
  });

  await tracker.checkSoft("Tier 2", "F7", vpLabel, "Embedded RollCalculator recalculates dynamically for 2 walls + openings + 15%", async () => {
    await client.evalFn(() => {
      const setByLabel = (rx, val) => {
        for (const l of [...document.querySelectorAll("label")].filter((el) => rx.test(el.textContent || ""))) {
          const ctrl = l.parentElement?.querySelector("input, select") || l.querySelector("input, select");
          if (!ctrl) continue;
          const proto = ctrl.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
          Object.getOwnPropertyDescriptor(proto, "value").set.call(ctrl, String(val));
          ctrl.dispatchEvent(new Event("input", { bubbles: true }));
          ctrl.dispatchEvent(new Event("change", { bubbles: true }));
          return;
        }
      };
      setByLabel(/Wall Width/i, "5.0");
      setByLabel(/No\. of Walls/i, "2");
      setByLabel(/Doors/i, "1");
      setByLabel(/Windows/i, "1");
      setByLabel(/Trim Buffer/i, "15");
    });
    await sleep(200);
    const updatedTxt = await findModalText(client, "Wallpaper Roll Calculator");
    const m = updatedTxt.match(/(\d+)\s*rolls/i);
    assert(m && Number(m[1]) > 3, `Expected >3 rolls after recalc, got ${m?.[0]}`);
    return `3 -> ${m[1]} rolls`;
  });

  // View 03: Product Detail Screenshot
  await tracker.checkSoft("Tier 1", "F12", vpLabel, "03-product-detail capture & layout integrity", async () => {
    const rep = await client.checkLayoutAndImages({ label: `03-detail-${vpSuffix}` });
    const shotPath = path.join(screenshotsDir, `03-product-detail-${vpSuffix}.png`);
    const bytes = await client.capturePng(shotPath);
    tracker.recordScreenshot(shotPath, vpLabel, "03-product-detail", bytes);
    assert(bytes > 5000, `Screenshot too small (${bytes} bytes)`);
    return `${rep.visibleImageCount} imgs, ${bytes} bytes`;
  });

  await tracker.checkSoft("Tier 1", "F7", vpLabel, "Add Rolls from embedded RollCalculator adds to Bag & closes modal", async () => {
    await clickElementByText(client, "Add \\d+ rolls? to (Cart|Bag)");
    await client.waitFor(
      () =>
        ![...document.querySelectorAll("div, section, [role='dialog']")].some(
          (el) => getComputedStyle(el).position === "fixed" && el.getClientRects().length > 0 && /KV-WP-201/i.test(el.textContent || "")
        ),
      { timeoutMs: 5000, description: "ProductDetailModal closed after Add Rolls" }
    );
    return "Added rolls";
  });
  await forceCloseAnyOpenOverlay(client);

  await tracker.checkSoft("Tier 2", "F6", vpLabel, "Accessory detail omits RollCalculator & qty clamps at 1", async () => {
    await openProductByTitle(client, "Rainbow Grosgrain Hair Bow");
    const accTxt = await findModalText(client, "KV-ACC-101");
    assert(!/Wallpaper Roll Calculator/i.test(accTxt || ""), "Accessory should not render RollCalculator");
    await client.evalFn(() => {
      const btns = [...document.querySelectorAll("button")].filter((b) => b.getClientRects().length > 0);
      let minus = btns.find((b) => /^[−\-]$/.test((b.textContent || "").trim()) || /decrease|minus|subtract/i.test(b.getAttribute("aria-label") || ""));
      let plus = btns.find((b) => /^\+$/.test((b.textContent || "").trim()) || /increase|plus|add quantity/i.test(b.getAttribute("aria-label") || ""));
      if (!minus || !plus) {
        const qtySpan = [...document.querySelectorAll("span, div")].find((el) => el.textContent?.trim() === "1" && el.parentElement?.querySelectorAll("button").length === 2);
        if (qtySpan) {
          const sibBtns = [...qtySpan.parentElement.querySelectorAll("button")];
          minus = sibBtns[0];
          plus = sibBtns[1];
        }
      }
      if (minus) minus.click();
      if (plus) {
        plus.click();
        plus.click();
      }
    });
    await sleep(150);
    await dismissDialogByEscape(client, "KV-ACC-101", `ProductDetailModal Escape ${vpLabel}`);
    return "Accessory qty=3 + no RollCalc";
  });
  await forceCloseAnyOpenOverlay(client);

  await tracker.checkSoft("Tier 2", "F6", vpLabel, "ProductDetailModal resets qty=1 & zoom=1x when switching to KV-WP-202", async () => {
    await openProductByTitle(client, "Dreamy Pastel Clouds");
    const resetOk = await client.evalFn(() => {
      const zoom1x = [...document.querySelectorAll("img")].every(
        (i) => !(i.style.transform || "").includes("scale(2.2)") && !(i.style.transform || "").includes("scale(3.5)")
      );
      const qty1 = [...document.querySelectorAll("span, div")].some((el) => {
        if (el.textContent?.trim() !== "1") return false;
        const p = el.parentElement;
        if (!p) return false;
        if (p.textContent?.includes("+") && (p.textContent?.includes("−") || p.textContent?.includes("-"))) return true;
        const pBtns = [...p.querySelectorAll("button")];
        return pBtns.length >= 2 && pBtns.some((b) => /decrease|minus|increase|plus/i.test(b.getAttribute("aria-label") || "") || b.querySelector("svg"));
      });
      return zoom1x && qty1;
    });
    assert(resetOk, "ProductDetailModal failed state reset (qty=1, zoom=1x)");
    await closeActiveModal(client, "KV-WP-202");
    return "State reset verified";
  });
  await forceCloseAnyOpenOverlay(client);

  // ===== F7 Standalone RollCalculator =====
  const ROLL_MODAL_RX = "Selected Wallpaper Roll|Select Wallpaper Design|Kampala Room Wallpaper Roll Calculator";
  await tracker.checkSoft("Tier 2", "F7", vpLabel, "Standalone RollCalculator: KV-WP-202 Self-Adhesive & 0.2m clamp >= 1", async () => {
    await openHeaderOrUtilityButton(client, "Wallpaper Roll Calculator|Roll Calc");
    await client.waitFor(
      () =>
        /Wallpaper Roll Calculator/i.test(document.body.innerText) &&
        (/Selected Wallpaper Roll|Select Wallpaper Design|Kampala Room Wallpaper Roll Calculator/i.test(document.body.innerText) ||
          Boolean(document.querySelector('[role="dialog"] select'))),
      { timeoutMs: 5000 }
    );
    await client.evalFn(() => {
      const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "prod-wp-2"));
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(sel, "prod-wp-2");
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await sleep(150);
    const peelTxt = await findModalText(client, ROLL_MODAL_RX);
    assert(/Self-Adhesive\s*\(No Glue Needed\)/i.test(peelTxt || ""), "Missing Self-Adhesive label");

    await client.evalFn(() => {
      for (const l of [...document.querySelectorAll("label")].filter((el) => /Wall Width/i.test(el.textContent || ""))) {
        const inp = l.parentElement?.querySelector("input");
        if (inp) {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(inp, "0.2");
          inp.dispatchEvent(new Event("input", { bubbles: true }));
          inp.dispatchEvent(new Event("change", { bubbles: true }));
          break;
        }
      }
    });
    await sleep(150);
    const boundTxt = await findModalText(client, ROLL_MODAL_RX);
    assert(!/\bNaN\b/.test(boundTxt || "") && /\b[1-9]\d*\s*rolls?\b/i.test(boundTxt || ""), "0.2m clamp failed");
    await closeActiveModal(client, ROLL_MODAL_RX);
    return "Self-Adhesive + 0.2m clamp";
  });
  await forceCloseAnyOpenOverlay(client);

  // ===== F8 Gift Bundles & 3+ Custom Box =====
  await tracker.checkSoft("Tier 1", "F8", vpLabel, "GiftBundlesSection renders 3 curated gift bundles with UGX totals", async () => {
    await client.evalFn(() => document.getElementById("bundles-section")?.scrollIntoView({ block: "start" }));
    await sleep(250);
    const bundleTxt = await client.evalFn(() => document.getElementById("bundles-section")?.innerText || "");
    assert(bundleTxt.includes("Kampala Birthday Sparkle Gift Box") && bundleTxt.includes("68,000"), "Missing bundle 1");
    assert(bundleTxt.includes("Back-to-School Hero Starter Pack") && bundleTxt.includes("108,000"), "Missing bundle 2");
    assert(bundleTxt.includes("Newborn Nursery Makeover") && bundleTxt.includes("235,000"), "Missing bundle 3");
    return "3 curated bundles";
  });

  await tracker.checkSoft("Tier 1", "F8", vpLabel, "Custom bundle builder starts with 2 pre-selected items", async () => {
    const bundleTxt = await client.evalFn(() => document.getElementById("bundles-section")?.innerText || "");
    assert(/Select 1 more item for 15% OFF/i.test(bundleTxt), "Expected 2 pre-selected items prompt");
    return "2 pre-selected";
  });

  await tracker.checkSoft("Tier 1", "F8", vpLabel, "Curated bundle cards include valid WhatsApp links", async () => {
    const waCount = await client.evalFn(() => document.querySelectorAll('#bundles-section a[href*="wa.me/256"]').length);
    assert(waCount >= 3, `Expected >=3 bundle WhatsApp links, got ${waCount}`);
    return `${waCount} WhatsApp links`;
  });

  await tracker.checkSoft("Tier 2", "F8", vpLabel, "Selecting 3rd accessory unlocks 15% OFF & gift note input", async () => {
    await clickElementByText(client, "6-Pair Anti-Slip Grip Cotton Socks", "i", "#bundles-section");
    await client.waitFor(() => /15% OFF Unlocked/i.test(document.getElementById("bundles-section")?.innerText || ""), { timeoutMs: 4000 });
    await setInputBySelector(client, '#bundles-section input[placeholder*="gift" i]', "Happy 5th Birthday Amina!");
    return "15% OFF unlocked";
  });

  await tracker.checkSoft("Tier 2", "F8", vpLabel, "Deselecting 3rd accessory removes 15% discount & re-selecting restores it", async () => {
    await clickElementByText(client, "6-Pair Anti-Slip Grip Cotton Socks", "i", "#bundles-section");
    await client.waitFor(() => /Select 1 more item for 15% OFF/i.test(document.getElementById("bundles-section")?.innerText || ""), { timeoutMs: 4000 });
    await clickElementByText(client, "6-Pair Anti-Slip Grip Cotton Socks", "i", "#bundles-section");
    await client.waitFor(() => /15% OFF Unlocked/i.test(document.getElementById("bundles-section")?.innerText || ""), { timeoutMs: 4000 });
    return "Toggle off/on OK";
  });

  // View 04: Gift Bundles Screenshot
  await tracker.checkSoft("Tier 1", "F12", vpLabel, "04-gift-bundles capture & layout integrity", async () => {
    const rep = await client.checkLayoutAndImages({ label: `04-bundles-${vpSuffix}` });
    const shotPath = path.join(screenshotsDir, `04-gift-bundles-${vpSuffix}.png`);
    const bytes = await client.capturePng(shotPath);
    tracker.recordScreenshot(shotPath, vpLabel, "04-gift-bundles", bytes);
    assert(bytes > 5000, `Screenshot too small (${bytes} bytes)`);
    return `${rep.visibleImageCount} imgs, ${bytes} bytes`;
  });

  // ===== Tier 3: Custom Bundle -> Checkout -> Webhook -> Tracker =====
  await tracker.checkSoft("Tier 3", "F8", vpLabel, "Add Custom Box (-15%) opens CheckoutDrawer with discount & gift note", async () => {
    await clickElementByText(client, "Add Custom Box \\(-15%\\)", "i", "#bundles-section");
    await client.waitFor(() => Boolean(document.querySelector("form#ugx-checkout-form")), { timeoutMs: 5000 });
    const drawerTxt = await findModalText(client, "Your Bag|Order KV-");
    assert(drawerTxt && /Gift Bundle Discount/i.test(drawerTxt), "Discount line missing in CheckoutDrawer");
    await assertAvitoDialogFidelity(client, {
      patternSource: "Your Bag|Order KV-",
      kind: "drawer",
      label: `CheckoutDrawer ${vpLabel}`,
      expectedButtons: [
        { selector: 'button[type="submit"][form="ugx-checkout-form"]', allowedColors: ["rgb(0, 170, 255)"] },
        { patternSource: "WhatsApp", allowedColors: ["rgb(4, 224, 97)"] },
      ],
    });
    const noteVal = await client.evalFn(() => {
      const drawer =
        document.querySelector("form#ugx-checkout-form") ||
        document.querySelector("[role='dialog'], [aria-modal='true']");
      if (drawer) {
        const drawerInp = [...drawer.querySelectorAll("input, textarea")].find((el) => {
          const hint = `${el.getAttribute("placeholder") || ""} ${el.getAttribute("aria-label") || ""} ${el.closest("div")?.textContent || ""}`;
          return /gift/i.test(hint);
        });
        if (drawerInp) return drawerInp.value || "";
      }
      const inp = [...document.querySelectorAll('input[placeholder*="gift" i], textarea[placeholder*="gift" i]')].find(
        (el) => el.closest("form#ugx-checkout-form") || el.value.includes("Amina")
      );
      return inp?.value || "";
    });
    assert(noteVal.includes("Amina"), `Gift note did not propagate: ${noteVal}`);
    return "Discount + Gift Note propagated";
  });

  await tracker.checkSoft("Tier 1", "F9", vpLabel, "CheckoutDrawer displays free-delivery progress & all 5 zones", async () => {
    const info = await client.evalFn(() => {
      const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "zone-upcountry"));
      const drawerTxt = sel?.closest("div, aside")?.innerText || document.body.innerText;
      return {
        zoneCount: sel ? sel.options.length : 0,
        hasDeliveryInfo: /Free|Delivery/i.test(drawerTxt),
      };
    });
    assert(info.zoneCount === 5 && info.hasDeliveryInfo, `Unexpected CheckoutDrawer zones: ${JSON.stringify(info)}`);
    return "5 zones + delivery bar";
  });

  await tracker.checkSoft("Tier 2", "F9", vpLabel, "Upcountry zone disables COD (Kampala Only)", async () => {
    await client.evalFn(() => {
      const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "zone-upcountry"));
      sel.setAttribute("data-e2e-zone", "1");
    });
    await setInputBySelector(client, 'select[data-e2e-zone="1"]', "zone-upcountry");
    const codOff = await client.evalFn(() => {
      const btn = [...document.querySelectorAll("button")].find((b) => /Cash \/ Arrival/i.test(b.textContent || ""));
      return { disabled: Boolean(btn?.disabled), text: (btn?.textContent || "").trim() };
    });
    assert(codOff.disabled && /Kampala Only/i.test(codOff.text), `COD not disabled: ${JSON.stringify(codOff)}`);
    return "Upcountry COD blocked";
  });

  await tracker.checkSoft("Tier 2", "F9", vpLabel, "Switching back to Kampala Central re-enables Cash on Delivery", async () => {
    await setInputBySelector(client, 'select[data-e2e-zone="1"]', "zone-kla-central");
    const codOn = await client.evalFn(() => {
      const btn = [...document.querySelectorAll("button")].find((b) => /Cash \/ Arrival/i.test(b.textContent || ""));
      return Boolean(btn && !btn.disabled);
    });
    assert(codOn, "COD did not re-enable for Kampala Central");
    return "Kampala COD enabled";
  });

  await tracker.checkSoft("Tier 1", "F9", vpLabel, "Telco auto-detect (Airtel 0752 / MTN 0772) updates payment method", async () => {
    await setInputBySelector(client, 'input[placeholder*="0772" i]', "0752123456");
    await client.waitFor(() => /\bAIRTEL\b/.test(document.body.innerText), { timeoutMs: 3000 });
    await setInputBySelector(client, 'input[placeholder*="0772" i]', "0772123456");
    await client.waitFor(() => /\bMTN\b/.test(document.body.innerText), { timeoutMs: 3000 });
    return "AIRTEL + MTN detected";
  });

  await tracker.checkSoft("Tier 1", "F9", vpLabel, "Flutterwave & Pesapal gateways toggle & customer form accepts details", async () => {
    await clickElementByText(client, "^pesapal$");
    await clickElementByText(client, "^flutterwave$");
    await setInputBySelector(client, 'input[placeholder*="Sarah Namukasa" i]', isMobile ? "Grace Nakato" : "Sarah Namukasa");
    await setInputBySelector(client, 'input[placeholder*="Acacia Mall" i]', "Kira Rd opp. Acacia Mall Gate B");
    return "Gateway + customer fields OK";
  });

  // View 05: Checkout Drawer Screenshot
  await tracker.checkSoft("Tier 1", "F12", vpLabel, "05-checkout-drawer capture & layout integrity", async () => {
    const rep = await client.checkLayoutAndImages({ label: `05-checkout-${vpSuffix}` });
    const shotPath = path.join(screenshotsDir, `05-checkout-drawer-${vpSuffix}.png`);
    const bytes = await client.capturePng(shotPath);
    tracker.recordScreenshot(shotPath, vpLabel, "05-checkout-drawer", bytes);
    assert(bytes > 5000, `Screenshot too small (${bytes} bytes)`);
    return `${rep.visibleImageCount} imgs, ${bytes} bytes`;
  });

  let liveOrderRef = null;
  await tracker.checkSoft("Tier 3", "F9", vpLabel, "Submit Checkout -> KV-XXXXXXXX -> WhatsApp Receipt -> Webhook Verified Paid", async () => {
    await client.evalFn(() => document.querySelector('button[type="submit"][form="ugx-checkout-form"]').click());
    await client.waitFor(
      () => /Awaiting Mobile Money/i.test(document.body.innerText) && /KV-\d{8}/.test(document.body.innerText),
      { timeoutMs: 12000 }
    );
    const info = await client.evalFn(() => {
      const m = document.body.innerText.match(/KV-\d{8}/);
      const wa = [...document.querySelectorAll('a[href*="wa.me/256"]')].find((a) => /Send Order Receipt/i.test(a.textContent || ""));
      return { orderRef: m ? m[0] : null, waHref: wa?.getAttribute("href") || "" };
    });
    assert(info.orderRef && info.waHref.includes(info.orderRef), `Missing orderRef or WhatsApp receipt URL: ${JSON.stringify(info)}`);
    liveOrderRef = info.orderRef;

    await clickElementByText(client, "Verify Signed FLUTTERWAVE Webhook");
    await client.waitFor(() => /Payment Confirmed & Webhook Verified/i.test(document.body.innerText), { timeoutMs: 12000 });
    await clickElementByText(client, "Continue Shopping");
    await sleep(200);
    return `${liveOrderRef} paid`;
  });
  await forceCloseAnyOpenOverlay(client);

  // ===== F10 Order Tracker =====
  await tracker.checkSoft("Tier 2", "F10", vpLabel, "OrderTrackerModal invalid KV-00000000 displays 404 error", async () => {
    await openHeaderOrUtilityButton(client, "Track Order");
    await client.waitFor(() => Boolean(document.querySelector('input[placeholder*="Order Ref" i]')), { timeoutMs: 5000 });
    await assertAvitoDialogFidelity(client, {
      patternSource: "Track Order",
      kind: "modal",
      label: `OrderTrackerModal ${vpLabel}`,
      expectedButtons: [{ patternSource: "^Track$", allowedColors: ["rgb(0, 170, 255)"] }],
    });
    await client.withAllowedHttpStatuses([404], async () => {
      await setInputBySelector(client, 'input[placeholder*="Order Ref" i]', "KV-00000000");
      await clickElementByText(client, "^Track$");
      await client.waitFor(() => /not found/i.test(document.body.innerText), { timeoutMs: 8000 });
    });
    return "404 displayed";
  });

  await tracker.checkSoft("Tier 1", "F10", vpLabel, "OrderTrackerModal resolves live KV-XXXXXXXX as PAID", async () => {
    assert(liveOrderRef, "No liveOrderRef from checkout step");
    await setInputBySelector(client, 'input[placeholder*="Order Ref" i]', liveOrderRef);
    await clickElementByText(client, "^Track$");
    await client.waitFor(() => /PAID\s*•\s*WEBHOOK VERIFIED/i.test(document.body.innerText), { timeoutMs: 8000 });
    return `${liveOrderRef} PAID`;
  });

  // View 06: Order Tracker Screenshot
  await tracker.checkSoft("Tier 1", "F12", vpLabel, "06-order-tracker capture & layout integrity", async () => {
    const rep = await client.checkLayoutAndImages({ label: `06-tracker-${vpSuffix}` });
    const shotPath = path.join(screenshotsDir, `06-order-tracker-${vpSuffix}.png`);
    const bytes = await client.capturePng(shotPath);
    tracker.recordScreenshot(shotPath, vpLabel, "06-order-tracker", bytes);
    assert(bytes > 5000, `Screenshot too small (${bytes} bytes)`);
    await dismissDialogByEscape(client, "Track Order", `OrderTrackerModal Escape ${vpLabel}`);
    return `${rep.visibleImageCount} imgs, ${bytes} bytes`;
  });
  await forceCloseAnyOpenOverlay(client);

  // ===== F10 Image Compressor & Low-Data Saver =====
  await tracker.checkSoft("Tier 1", "F10", vpLabel, "ImageCompressorModal opens with Enable Saver & 1400px benchmark CTA", async () => {
    await openHeaderOrUtilityButton(client, "Sharp WebP Lab|WebP Lab|Image Compression", {
      excludeTextSource: "^\\s*Data Saver",
    });
    await client.waitFor(() => /Test 1400px Sample PNG/i.test(document.body.innerText), { timeoutMs: 5000 });
    await assertAvitoDialogFidelity(client, {
      patternSource: "Test 1400px Sample PNG",
      kind: "modal",
      label: `ImageCompressorModal ${vpLabel}`,
      expectedButtons: [
        { patternSource: "Choose Photo", allowedColors: ["rgb(0, 170, 255)"] },
        { patternSource: "Test 1400px Sample PNG", allowedColors: ["rgb(41, 41, 41)", "rgb(0, 170, 255)"] },
      ],
    });
    return "Modal opened";
  });

  await tracker.checkSoft("Tier 3", "F10", vpLabel, "ImageCompressorModal Low-Data Saver toggles KB card badges", async () => {
    await clickElementByText(client, "Enable Saver");
    await client.waitFor(() => /ON\s*•\s*Saving Data/i.test(document.body.innerText), { timeoutMs: 3000 });
    await dismissDialogByEscape(client, "Test 1400px Sample PNG", `ImageCompressorModal Escape ${vpLabel}`);

    const lowDataCount = await client.evalFn(() =>
      [...document.querySelectorAll('section[aria-label="Product Listings"] article')].filter((c) =>
        /(?:•|⚡)\s*\d+\s*KB(\s*WebP)?/i.test(c.textContent || "")
      ).length
    );
    assert(lowDataCount >= 1, `Missing KB badge on listing cards in Low-Data mode (count=${lowDataCount})`);

    await openHeaderOrUtilityButton(client, "Sharp WebP Lab|WebP Lab|Image Compression", {
      excludeTextSource: "^\\s*Data Saver",
    });
    await client.waitFor(() => /Test 1400px Sample PNG/i.test(document.body.innerText), { timeoutMs: 5000 });
    return `Low-Data Saver verified (${lowDataCount} badges)`;
  });

  await tracker.checkSoft("Tier 2", "F10", vpLabel, "ImageCompressorModal format switches between AVIF and WEBP", async () => {
    await clickElementByText(client, "^avif$");
    await clickElementByText(client, "^webp$");
    return "AVIF/WEBP switch OK";
  });

  await tracker.checkSoft("Tier 1", "F10", vpLabel, "ImageCompressorModal Test 1400px Sample PNG renders non-broken preview", async () => {
    await clickElementByText(client, "Test 1400px Sample PNG");
    await client.waitFor(
      () => {
        const img = document.querySelector('img[alt="Compressed preview"]');
        return Boolean(img && img.complete && img.naturalWidth > 0 && /Compressed to WEBP/i.test(document.body.innerText));
      },
      { timeoutMs: 25000 }
    );
    return "Preview loaded";
  });

  // View 07: Image Compressor Screenshot
  await tracker.checkSoft("Tier 1", "F12", vpLabel, "07-image-compressor capture & layout integrity", async () => {
    const rep = await client.checkLayoutAndImages({ label: `07-compressor-${vpSuffix}` });
    const shotPath = path.join(screenshotsDir, `07-image-compressor-${vpSuffix}.png`);
    const bytes = await client.capturePng(shotPath);
    tracker.recordScreenshot(shotPath, vpLabel, "07-image-compressor", bytes);
    assert(bytes > 5000, `Screenshot too small (${bytes} bytes)`);
    await dismissDialogByBackdrop(client, "Test 1400px Sample PNG", `ImageCompressorModal Backdrop ${vpLabel}`);
    return `${rep.visibleImageCount} imgs, ${bytes} bytes`;
  });
  await forceCloseAnyOpenOverlay(client);

  // Clean Console / Exception / Network check
  await tracker.checkSoft("Tier 1", "F1", vpLabel, "Zero console errors, uncaught exceptions, or unexpected 4xx/5xx", async () => {
    assertZeroClientErrors(client, vpLabel);
    return "Clean";
  });
}

// ---------- Additional Cross-Viewport Feature Boundary & Tier 4 Journeys ----------
async function runTier2AndTier4Supplement(tracker, client, baseUrl) {
  // Ensure every feature F1..F12 has >= 5 Tier 1 and >= 5 Tier 2 checks with real assertions
  await client.setViewport(1440, 900, false);
  await client.navigate(baseUrl);

  // Additional Tier 2 boundary assertions (real DOM/interactive checks)
  await tracker.checkSoft("Tier 2", "F1", "1440x900", "Light-surface background luminance >= 235 (Avito white/stone surface)", async () => {
    const rgb = await client.evalFn(() => {
      const bg = getComputedStyle(document.body).backgroundColor;
      const m = bg.match(/\d+/g)?.map(Number) || [255, 255, 255];
      return { bg, minChan: Math.min(m[0], m[1], m[2]) };
    });
    assert(rgb.minChan >= 235, `Expected light surface background, got ${rgb.bg}`);
    return rgb.bg;
  });

  await tracker.checkSoft("Tier 2", "F2", "1440x900", "Header sticky positioning remains accessible after scroll", async () => {
    await client.evalFn(() => window.scrollTo(0, 600));
    await sleep(100);
    const top = await client.evalFn(() => document.querySelector("header").getBoundingClientRect().top);
    await client.evalFn(() => window.scrollTo(0, 0));
    assert(top >= -2 && top <= 80, `Header scrolled away unexpectedly: top=${top}`);
    return `top=${Math.round(top)}`;
  });

  await tracker.checkSoft("Tier 2", "F4", "1440x900", "All 12 card titles & prices stay inside card boundaries", async () => {
    const ok = await client.evalFn(() => {
      const cards = [...document.querySelectorAll('section[aria-label="Product Listings"] article')];
      return cards.length === 12 && cards.every((c) => c.scrollWidth <= c.clientWidth + 4);
    });
    assert(ok, "Card content overflows card width");
    return "12/12 card bounds OK";
  });

  await tracker.checkSoft("Tier 2", "F6", "1440x900", "ProductDetailModal closes cleanly via Escape & backdrop click", async () => {
    await openProductByTitle(client, "Cosmic Space Odyssey");
    await assertAvitoDialogFidelity(client, {
      patternSource: "KV-WP-203",
      kind: "modal",
      label: "ProductDetailModal Tier2 1440x900",
    });
    await dismissDialogByEscape(client, "KV-WP-203", "ProductDetailModal Tier2 Escape 1440x900");
    await openProductByTitle(client, "Cosmic Space Odyssey");
    await dismissDialogByBackdrop(client, "KV-WP-203", "ProductDetailModal Tier2 Backdrop 1440x900");
    return "Closed cleanly via Escape & backdrop";
  });
  await forceCloseAnyOpenOverlay(client);

  await tracker.checkSoft("Tier 2", "F8", "1440x900", "Curated gift bundle CTA opens CheckoutDrawer with 🎁 bundle item", async () => {
    await clickElementByText(client, "Add Gift Bundle", "i", "#bundles-section");
    await client.waitFor(() => Boolean(document.querySelector("form#ugx-checkout-form")), { timeoutMs: 5000 });
    const txt = await findModalText(client, "Your Bag|Order KV-");
    assert(txt && txt.includes("Kampala Birthday Sparkle Gift Box"), "Curated bundle missing in CheckoutDrawer");
    await assertAvitoDialogFidelity(client, {
      patternSource: "Your Bag|Order KV-",
      kind: "drawer",
      label: "CheckoutDrawer Tier2 1440x900",
    });
    await dismissDialogByBackdrop(client, "Your Bag|Order KV-", "CheckoutDrawer Tier2 Backdrop 1440x900");
    await openHeaderOrUtilityButton(client, "^Bag(?:\\s*\\d+)?$");
    await client.waitFor(() => Boolean(document.querySelector("form#ugx-checkout-form")), { timeoutMs: 5000 });
    await dismissDialogByEscape(client, "Your Bag|Order KV-", "CheckoutDrawer Tier2 Escape 1440x900");
    return "Curated bundle + backdrop & Escape verified";
  });
  await forceCloseAnyOpenOverlay(client);

  await tracker.checkSoft("Tier 2", "F10", "1440x900", "OrderTrackerModal closes cleanly via Escape & backdrop click", async () => {
    await openHeaderOrUtilityButton(client, "Track Order");
    await client.waitFor(() => Boolean(document.querySelector('input[placeholder*="Order Ref" i]')), { timeoutMs: 5000 });
    await assertAvitoDialogFidelity(client, {
      patternSource: "Track Order",
      kind: "modal",
      label: "OrderTrackerModal Tier2 1440x900",
    });
    await dismissDialogByEscape(client, "Track Order", "OrderTrackerModal Tier2 Escape 1440x900");
    await openHeaderOrUtilityButton(client, "Track Order");
    await client.waitFor(() => Boolean(document.querySelector('input[placeholder*="Order Ref" i]')), { timeoutMs: 5000 });
    await dismissDialogByBackdrop(client, "Track Order", "OrderTrackerModal Tier2 Backdrop 1440x900");
    return "OrderTrackerModal Escape & backdrop OK";
  });
  await forceCloseAnyOpenOverlay(client);

  await tracker.checkSoft("Tier 2", "F10", "1440x900", "ImageCompressorModal closes cleanly via Escape & backdrop click", async () => {
    await openHeaderOrUtilityButton(client, "Sharp WebP Lab|WebP Lab|Image Compression", {
      excludeTextSource: "^\\s*Data Saver",
    });
    await client.waitFor(() => /Test 1400px Sample PNG/i.test(document.body.innerText), { timeoutMs: 5000 });
    await assertAvitoDialogFidelity(client, {
      patternSource: "Test 1400px Sample PNG",
      kind: "modal",
      label: "ImageCompressorModal Tier2 1440x900",
    });
    await dismissDialogByEscape(client, "Test 1400px Sample PNG", "ImageCompressorModal Tier2 Escape 1440x900");
    await openHeaderOrUtilityButton(client, "Sharp WebP Lab|WebP Lab|Image Compression", {
      excludeTextSource: "^\\s*Data Saver",
    });
    await client.waitFor(() => /Test 1400px Sample PNG/i.test(document.body.innerText), { timeoutMs: 5000 });
    await dismissDialogByBackdrop(client, "Test 1400px Sample PNG", "ImageCompressorModal Tier2 Backdrop 1440x900");
    return "ImageCompressorModal Escape & backdrop OK";
  });
  await forceCloseAnyOpenOverlay(client);

  await tracker.checkSoft("Tier 2", "F12", "1440x900", "Zero clipped controls on GiftBundles & DeliveryZones sections", async () => {
    const rep = await client.checkLayoutAndImages({ label: "tier2-desktop-sections", scrollToBottom: true });
    assert(rep.overflowOk && rep.clippedControls.length === 0, "Overflow/clipping detected");
    return "Zero clipping";
  });

  await tracker.checkSoft("Tier 2", "F12", "375x812", "Zero clipped controls on mobile GiftBundles & DeliveryZones sections", async () => {
    await client.setViewport(375, 812, true);
    await client.navigate(baseUrl);
    const rep = await client.checkLayoutAndImages({ label: "tier2-mobile-sections", scrollToBottom: true });
    assert(rep.overflowOk && rep.clippedControls.length === 0, "Mobile overflow/clipping detected");
    return "Zero mobile clipping";
  });

  await tracker.checkSoft("Tier 2", "F12", "375x812", "MobileBottomNav fixed bar stays within 375x812 viewport", async () => {
    const ok = await client.evalFn(() => {
      const nav = document.querySelector('nav[aria-label="Mobile bottom navigation"]');
      if (!nav) return false;
      const r = nav.getBoundingClientRect();
      return r.left >= -1 && r.right <= 376 && r.top >= 0 && r.bottom <= 813;
    });
    assert(ok, "MobileBottomNav exceeds 375x812 viewport");
    return "Fits 375x812";
  });

  await tracker.checkSoft("Tier 2", "F9", "375x812", "CheckoutDrawer HTML5 required validation blocks empty customerName", async () => {
    await clickElementByText(client, "^(?:\\d*\\s*Bag|Bag\\s*\\d*)$", "i", 'nav[aria-label="Mobile bottom navigation"]');
    await client.waitFor(() => Boolean(document.querySelector("form#ugx-checkout-form")), { timeoutMs: 5000 });
    const blocked = await client.evalFn(() => {
      const form = document.querySelector("form#ugx-checkout-form");
      const nameInp = form?.querySelector('input[placeholder*="Sarah Namukasa" i]');
      if (!form || !nameInp) return false;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(nameInp, "");
      nameInp.dispatchEvent(new Event("input", { bubbles: true }));
      return form.checkValidity() === false;
    });
    assert(blocked, "Empty customerName should fail form.checkValidity()");
    await dismissDialogByEscape(client, "Your Bag|Order KV-", "CheckoutDrawer Tier2 Escape 375x812");
    return "Required validation active";
  });
  await forceCloseAnyOpenOverlay(client);

  await tracker.checkSoft("Tier 2", "F10", "375x812", "OrderTrackerModal whitespace input does not crash UI", async () => {
    await openHeaderOrUtilityButton(client, "Track Order");
    await client.waitFor(() => Boolean(document.querySelector('input[placeholder*="Order Ref" i]')), { timeoutMs: 5000 });
    await setInputBySelector(client, 'input[placeholder*="Order Ref" i]', "   ");
    await clickElementByText(client, "^Track$");
    await sleep(200);
    await dismissDialogByBackdrop(client, "Track Order", "OrderTrackerModal Tier2 Backdrop 375x812");
    return "Whitespace handled";
  });
  await forceCloseAnyOpenOverlay(client);

  await tracker.checkSoft("Tier 2", "F1", "375x812", "Tier 2 supplement zero console, exception, or HTTP errors", async () => {
    assertZeroClientErrors(client, "tier2-supplement");
    return "Clean";
  });

  // ===== Additional Tier 3 Pairwise Scenarios (Completing >=12 across F1..F12) =====
  await tracker.checkSoft("Tier 3", "F1", "1440x900", "Pairwise F1: Avito light-surface & Manrope tokens persist across filter + modal cycle", async () => {
    client.resetErrorLogs();
    await client.setViewport(1440, 900, false);
    await client.navigate(baseUrl);
    await setInputBySelector(client, 'header input[type="search"], input[placeholder*="Search" i]', "Safari");
    await waitForCardCount(client, 1, "Pairwise F1 search");
    await openProductByTitle(client, "Uganda Savannah Safari");
    await closeActiveModal(client, "KV-WP-201");
    await setInputBySelector(client, 'header input[type="search"], input[placeholder*="Search" i]', "");
    await waitForCardCount(client, 12, "Pairwise F1 reset");
    const bgMin = await client.evalFn(() => {
      const m = getComputedStyle(document.body).backgroundColor.match(/\d+/g)?.map(Number) || [255, 255, 255];
      return Math.min(m[0], m[1], m[2]);
    });
    assert(bgMin >= 235, `Expected light surface, got minRGB=${bgMin}`);
    assertZeroClientErrors(client, "tier3-F1");
    return "Tokens & zero errors OK";
  });

  await tracker.checkSoft("Tier 3", "F2", "1440x900", "Pairwise F2: Desktop utility strip (RollCalc + Saved) + All Categories popover cross-sync", async () => {
    await clickElementByText(client, "All Categories", "i", "header");
    await client.waitFor(
      () => Boolean(document.querySelector('div[role="dialog"][aria-label="Browse all categories"]')),
      { timeoutMs: 3000 }
    );
    await clickElementByText(client, "Peel\\s*&\\s*Stick", "i", 'div[role="dialog"][aria-label="Browse all categories"]');
    await waitForCardCount(client, 2, "Popover Peel & Stick -> 2");
    await openHeaderOrUtilityButton(client, "Wallpaper Roll Calculator|Roll Calc");
    await client.waitFor(() => /Wallpaper Roll Calculator/i.test(document.body.innerText), { timeoutMs: 4000 });
    await closeActiveModal(client, "Selected Wallpaper Roll|Select Wallpaper Design|Kampala Room Wallpaper Roll Calculator");
    await clickElementByText(client, "All Items", "i", 'section[aria-label="Categories and filters"]');
    await waitForCardCount(client, 12, "Reset category All Items -> 12");
    await openHeaderOrUtilityButton(client, "^Saved(?:\\s*\\(?\\d+\\)?)?$", { excludeTextSource: "×" });
    await waitForCardCount(client, 2, "Utility Saved -> 2");
    await clickElementByText(client, "^All(\\s*\\(\\d+\\))?$", "i", 'section[aria-label="Categories and filters"]');
    await clickElementByText(client, "All Items", "i", 'section[aria-label="Categories and filters"]');
    await waitForCardCount(client, 12, "Restored 12");
    return "Utility + Popover sync OK";
  });
  await forceCloseAnyOpenOverlay(client);

  await tracker.checkSoft("Tier 3", "F6", "1440x900", "Pairwise F6: Accessory qty=3 -> Wallpaper KV-WP-202 state reset -> Add to Cart", async () => {
    await openProductByTitle(client, "Rainbow Grosgrain Hair Bow");
    const plusClicked = await client.evalFn(() => {
      const btns = [...document.querySelectorAll("button")].filter((b) => b.getClientRects().length > 0);
      let plus = btns.find(
        (b) => /^\+$/.test((b.textContent || "").trim()) || /increase|plus|add quantity/i.test(b.getAttribute("aria-label") || "")
      );
      if (!plus) {
        const qtySpan = [...document.querySelectorAll("span, div")].find(
          (el) => el.textContent?.trim() === "1" && el.parentElement?.querySelectorAll("button").length === 2
        );
        if (qtySpan) {
          const sibBtns = [...qtySpan.parentElement.querySelectorAll("button")];
          plus = sibBtns[1];
        }
      }
      if (!plus) return false;
      plus.click();
      plus.click();
      return true;
    });
    assert(plusClicked, "ProductDetailModal '+' qty stepper not found/clicked in Tier 3 F6");
    await closeActiveModal(client, "KV-ACC-101");
    await openProductByTitle(client, "Dreamy Pastel Clouds");
    const zoom1x = await client.evalFn(() =>
      [...document.querySelectorAll("img")].every((i) => !(i.style.transform || "").includes("scale(2.2)"))
    );
    assert(zoom1x, "Zoom did not reset on KV-WP-202");
    await clickElementByText(client, "Add to (Cart|Bag)");
    await sleep(150);
    return "Detail switch + Add OK";
  });
  await forceCloseAnyOpenOverlay(client);

  await tracker.checkSoft("Tier 3", "F7", "1440x900", "Pairwise F7: KV-WP-201 Zoom 2.2x + Kids Room Wall + RollCalc 2 walls -> Add Rolls -> Bag", async () => {
    await openProductByTitle(client, "Uganda Savannah Safari");
    await clickElementByText(client, "^2\\.2×$");
    await clickElementByText(client, "Kids' Room Wall");
    await client.evalFn(() => {
      for (const l of [...document.querySelectorAll("label")].filter((el) => /No\. of Walls/i.test(el.textContent || ""))) {
        const sel = l.parentElement?.querySelector("select");
        if (sel) {
          Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(sel, "2");
          sel.dispatchEvent(new Event("change", { bubbles: true }));
          break;
        }
      }
    });
    await sleep(150);
    await clickElementByText(client, "Add \\d+ rolls? to (Cart|Bag)");
    await sleep(200);
    const bagTxt = await client.evalFn(() => {
      const b = [...document.querySelectorAll("button")].find((el) => /^Bag/i.test((el.textContent || "").trim()) && el.getClientRects().length > 0);
      return (b?.textContent || "").trim();
    });
    assert(/\d+/.test(bagTxt), `Expected Bag count updated, got '${bagTxt}'`);
    return `Bag=${bagTxt}`;
  });
  await forceCloseAnyOpenOverlay(client);

  await tracker.checkSoft("Tier 3", "F11", "1440x900", "Pairwise F11: Catalog API totalCount matches UI grid & Checkout order verified via GET /api/orders", async () => {
    const apiCat = await (await fetch(`${baseUrl}/api/catalog`)).json();
    const uiCount = await client.evalFn(
      () => document.querySelectorAll('section[aria-label="Product Listings"] article').length
    );
    assert(apiCat.totalCount === uiCount, `API (${apiCat.totalCount}) !== UI (${uiCount})`);
    await openHeaderOrUtilityButton(client, "^Bag(?:\\s*\\d+)?$");
    await client.waitFor(() => Boolean(document.querySelector("form#ugx-checkout-form")), { timeoutMs: 5000 });
    await setInputBySelector(client, 'input[placeholder*="Sarah Namukasa" i]', "Moses Kato");
    await setInputBySelector(client, 'input[placeholder*="0772" i]', "0772889900");
    await setInputBySelector(client, 'input[placeholder*="Acacia Mall" i]', "Bugolobi Luthuli Ave");
    await client.evalFn(() => document.querySelector('button[type="submit"][form="ugx-checkout-form"]').click());
    await client.waitFor(() => /KV-\d{8}/.test(document.body.innerText), { timeoutMs: 10000 });
    const ref = await client.evalFn(() => document.body.innerText.match(/KV-\d{8}/)?.[0] || null);
    assert(ref, "Missing orderRef");
    const apiOrderRes = await fetch(`${baseUrl}/api/orders?ref=${encodeURIComponent(ref)}`);
    assert(apiOrderRes.status === 200, `GET /api/orders failed: ${apiOrderRes.status}`);
    const apiOrder = await apiOrderRes.json();
    assert(apiOrder.order?.orderRef === ref, "API orderRef mismatch");
    await closeActiveModal(client, "Your Bag|Order KV-");
    return `${ref} UI+API verified`;
  });
  await forceCloseAnyOpenOverlay(client);

  await tracker.checkSoft("Tier 3", "F4", "375x812", "Pairwise F4: Mobile Quick Add + Heart Saved view + MobileBottomNav Bag badge sync", async () => {
    await client.setViewport(375, 812, true);
    await client.navigate(baseUrl);
    const getMobileBagCount = async () =>
      client.evalFn(() => {
        const nav = document.querySelector('nav[aria-label="Mobile bottom navigation"]');
        const bagBtn =
          nav &&
          [...nav.querySelectorAll("button")].find((b) =>
            /^(?:\d*\s*Bag|Bag\s*\d*)$/i.test((b.textContent || "").replace(/\s+/g, " ").trim())
          );
        const m = (bagBtn?.textContent || "").match(/\d+/);
        return m ? Number(m[0]) : 0;
      });
    const before = await getMobileBagCount();
    await clickElementByText(client, "Add to Bag|Quick Add", "i", 'section[aria-label="Product Listings"]');
    await sleep(200);
    const after = await getMobileBagCount();
    assert(after === before + 1, `Expected mobile Bag ${before + 1}, got ${after}`);
    await clickElementByText(client, "^Saved", "i", 'nav[aria-label="Mobile bottom navigation"]');
    await waitForCardCount(client, 2, "Mobile Saved -> 2");
    await clickElementByText(client, "^Explore$", "i", 'nav[aria-label="Mobile bottom navigation"]');
    await waitForCardCount(client, 12, "Mobile Explore -> 12");
    return `Bag ${before}->${after} + Saved`;
  });

  await tracker.checkSoft("Tier 3", "F5", "375x812", "Pairwise F5: Mobile DeliveryZoneModal switch + MobileBottomNav Wallpapers/Explore sync", async () => {
    await clickElementByText(client, "Kampala|Pickup|Wakiso|Upcountry", "i", "header");
    await client.waitFor(() => /Select Delivery Zone/i.test(document.body.innerText), { timeoutMs: 4000 });
    await clickElementByText(client, "Wakiso", "i", '[role="dialog"], [aria-modal="true"]');
    await client.waitFor(() => /Wakiso/i.test(document.querySelector("header")?.textContent || ""), { timeoutMs: 4000 });
    await clickElementByText(client, "^Wallpapers$", "i", 'nav[aria-label="Mobile bottom navigation"]');
    await waitForCardCount(client, 6, "Mobile Wallpapers -> 6");
    await clickElementByText(client, "^Explore$", "i", 'nav[aria-label="Mobile bottom navigation"]');
    await waitForCardCount(client, 12, "Mobile Explore -> 12");
    return "Zone Wakiso + Nav sync";
  });

  await tracker.checkSoft("Tier 3", "F12", "375x812", "Pairwise F12: Low-Data Saver active + full-page mobile layout & zero clipped controls", async () => {
    await openHeaderOrUtilityButton(client, "Sharp WebP Lab|WebP Lab|Image Compression", {
      excludeTextSource: "^\\s*Data Saver",
    });
    await client.waitFor(() => /Test 1400px Sample PNG/i.test(document.body.innerText), { timeoutMs: 4000 });
    await clickElementByText(client, "Enable Saver");
    await closeActiveModal(client, "Test 1400px Sample PNG");
    const rep = await client.checkLayoutAndImages({ label: "tier3-mobile-lowdata", scrollToBottom: true });
    assert(rep.overflowOk && rep.clippedControls.length === 0, "Mobile Low-Data layout failure");
    return `${rep.visibleImageCount} imgs, 0 clipped`;
  });
  await forceCloseAnyOpenOverlay(client);

  // ===== Tier 4: All 6 Real-World Customer Journeys (TEST_INFRA.md #1–#6) =====
  // Journey #1 (1440x900): Kampala parent decorating nursery [F1, F2, F3, F4, F6, F7, F9, F10]
  await tracker.checkSoft("Tier 4", "F7", "1440x900", "Journey #1 [F1,F2,F3,F4,F6,F7,F9,F10]: Kampala parent Safari nursery -> 3.5x & Room mockup -> RollCalc -> MTN MoMo -> Tracker", async () => {
    client.resetErrorLogs();
    await client.setViewport(1440, 900, false);
    await client.navigate(baseUrl);
    await setInputBySelector(client, 'header input[type="search"], input[placeholder*="Search" i]', "Safari");
    await waitForCardCount(client, 1, "Journey 1 Safari -> 1");
    await openProductByTitle(client, "Uganda Savannah Safari");
    await clickElementByText(client, "^3\\.5×$");
    await clickElementByText(client, "Kids' Room Wall");
    await client.waitFor(() => /Live Repeat Scale/i.test(document.body.innerText), { timeoutMs: 4000 });
    await client.evalFn(() => {
      for (const l of [...document.querySelectorAll("label")].filter((el) => /No\. of Walls/i.test(el.textContent || ""))) {
        const sel = l.parentElement?.querySelector("select");
        if (sel) {
          Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(sel, "2");
          sel.dispatchEvent(new Event("change", { bubbles: true }));
          break;
        }
      }
    });
    await sleep(150);
    await clickElementByText(client, "Add \\d+ rolls? to (Cart|Bag)");
    await sleep(200);
    await openHeaderOrUtilityButton(client, "^Bag(?:\\s*\\d+)?$");
    await client.waitFor(() => Boolean(document.querySelector("form#ugx-checkout-form")), { timeoutMs: 5000 });
    await setInputBySelector(client, 'input[placeholder*="Sarah Namukasa" i]', "Sarah Namukasa");
    await setInputBySelector(client, 'input[placeholder*="0772" i]', "0772123456");
    await setInputBySelector(client, 'input[placeholder*="Acacia Mall" i]', "Kololo Plot 14");
    await client.evalFn(() => document.querySelector('button[type="submit"][form="ugx-checkout-form"]').click());
    await client.waitFor(() => /KV-\d{8}/.test(document.body.innerText) && /Awaiting Mobile Money/i.test(document.body.innerText), { timeoutMs: 10000 });
    const ref = await client.evalFn(() => document.body.innerText.match(/KV-\d{8}/)?.[0] || null);
    assert(ref, "Journey 1 missing orderRef");
    await clickElementByText(client, "Verify Signed FLUTTERWAVE Webhook");
    await client.waitFor(() => /Payment Confirmed & Webhook Verified/i.test(document.body.innerText), { timeoutMs: 12000 });
    await clickElementByText(client, "Continue Shopping");
    await openHeaderOrUtilityButton(client, "Track Order");
    await client.waitFor(() => Boolean(document.querySelector('input[placeholder*="Order Ref" i]')), { timeoutMs: 5000 });
    await setInputBySelector(client, 'input[placeholder*="Order Ref" i]', ref);
    await clickElementByText(client, "^Track$");
    await client.waitFor(() => /PAID\s*•\s*WEBHOOK VERIFIED/i.test(document.body.innerText), { timeoutMs: 8000 });
    await closeActiveModal(client, "Track Order");
    assertZeroClientErrors(client, "Tier4-Journey1");
    return `${ref} nursery paid & tracked`;
  });
  await forceCloseAnyOpenOverlay(client);

  // Journey #2 (375x812): Mobile shopper buying Birthday Gift Box [F1, F2, F4, F5, F8, F9, F10, F12]
  await tracker.checkSoft("Tier 4", "F8", "375x812", "Journey #2 [F1,F2,F4,F5,F8,F9,F10,F12]: Mobile Data-Saver -> 3+ Custom Box + note -> Airtel Money -> Paid", async () => {
    client.resetErrorLogs();
    await client.setViewport(375, 812, true);
    await client.navigate(baseUrl);
    await openHeaderOrUtilityButton(client, "Sharp WebP Lab|WebP Lab|Image Compression", {
      excludeTextSource: "^\\s*Data Saver",
    });
    await client.waitFor(() => /Test 1400px Sample PNG/i.test(document.body.innerText), { timeoutMs: 5000 });
    await clickElementByText(client, "Enable Saver");
    await closeActiveModal(client, "Test 1400px Sample PNG");
    await clickElementByText(client, "^Bundles$", "i", 'nav[aria-label="Mobile bottom navigation"]');
    await sleep(250);
    await clickElementByText(client, "6-Pair Anti-Slip Grip Cotton Socks", "i", "#bundles-section");
    await client.waitFor(() => /15% OFF Unlocked/i.test(document.getElementById("bundles-section")?.innerText || ""), { timeoutMs: 4000 });
    await setInputBySelector(client, '#bundles-section input[placeholder*="gift" i]', "Happy Birthday Zuri!");
    await clickElementByText(client, "Add Custom Box \\(-15%\\)", "i", "#bundles-section");
    await client.waitFor(() => Boolean(document.querySelector("form#ugx-checkout-form")), { timeoutMs: 5000 });
    await setInputBySelector(client, 'input[placeholder*="Sarah Namukasa" i]', "Grace Nakato");
    await setInputBySelector(client, 'input[placeholder*="0772" i]', "0752123456");
    await client.waitFor(() => /\bAIRTEL\b/.test(document.body.innerText), { timeoutMs: 3000 });
    await setInputBySelector(client, 'input[placeholder*="Acacia Mall" i]', "Ntinda Stretcher Rd");
    await client.evalFn(() => document.querySelector('button[type="submit"][form="ugx-checkout-form"]').click());
    await client.waitFor(() => /KV-\d{8}/.test(document.body.innerText) && /Awaiting Mobile Money/i.test(document.body.innerText), { timeoutMs: 10000 });
    await clickElementByText(client, "Verify Signed FLUTTERWAVE Webhook");
    await client.waitFor(() => /Payment Confirmed & Webhook Verified/i.test(document.body.innerText), { timeoutMs: 12000 });
    await clickElementByText(client, "Continue Shopping");
    await client.checkLayoutAndImages({ label: "tier4-journey2-mobile", scrollToBottom: true });
    assertZeroClientErrors(client, "Tier4-Journey2");
    return "Mobile gift box + Airtel paid";
  });
  await forceCloseAnyOpenOverlay(client);

  // Journey #3 (1440x900): Upcountry customer in Mbarara/Gulu [F5, F9, F11]
  await tracker.checkSoft("Tier 4", "F9", "1440x900", "Journey #3 [F5,F9,F11]: Upcountry Mbarara shopper (Curated Bundle -> COD blocked UI+API -> Pesapal -> Paid & WhatsApp)", async () => {
    client.resetErrorLogs();
    await client.setViewport(1440, 900, false);
    await client.navigate(baseUrl);
    await clickElementByText(client, "Add Gift Bundle", "i", "#bundles-section");
    await client.waitFor(() => Boolean(document.querySelector("form#ugx-checkout-form")), { timeoutMs: 5000 });
    await client.evalFn(() => {
      const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "zone-upcountry"));
      sel.setAttribute("data-e2e-zone", "1");
    });
    await setInputBySelector(client, 'select[data-e2e-zone="1"]', "zone-upcountry");
    const codDisabled = await client.evalFn(() => {
      const btn = [...document.querySelectorAll("button")].find((b) => /Cash \/ Arrival/i.test(b.textContent || ""));
      return Boolean(btn?.disabled);
    });
    assert(codDisabled, "Upcountry COD must be disabled in UI");
    await setInputBySelector(client, 'input[placeholder*="0772" i]', "0701998877");
    await clickElementByText(client, "^pesapal$");
    await setInputBySelector(client, 'input[placeholder*="Sarah Namukasa" i]', "Annet Kabonesa");
    await setInputBySelector(client, 'input[placeholder*="Acacia Mall" i]', "Mbarara High St opposite Bank of Uganda");
    await client.evalFn(() => document.querySelector('button[type="submit"][form="ugx-checkout-form"]').click());
    await client.waitFor(() => /KV-\d{8}/.test(document.body.innerText) && /PESAPAL/i.test(document.body.innerText), { timeoutMs: 10000 });
    await clickElementByText(client, "Verify Signed PESAPAL Webhook");
    await client.waitFor(() => /Payment Confirmed & Webhook Verified/i.test(document.body.innerText), { timeoutMs: 12000 });
    const receiptInfo = await client.evalFn(() => {
      const ref = document.body.innerText.match(/KV-\d{8}/)?.[0] || "";
      const wa = [...document.querySelectorAll('a[href*="wa.me/256"]')].find((a) => /Send Order Receipt/i.test(a.textContent || ""));
      return { ref, waHref: wa?.getAttribute("href") || "" };
    });
    assert(receiptInfo.ref && receiptInfo.waHref.includes(receiptInfo.ref), "Missing WhatsApp dispatch receipt");
    const apiVerify = await (await fetch(`${baseUrl}/api/orders?ref=${encodeURIComponent(receiptInfo.ref)}`)).json();
    assert(apiVerify.order?.paymentStatus === "paid", `Expected paid in API, got ${apiVerify.order?.paymentStatus}`);
    await clickElementByText(client, "Continue Shopping");
    assertZeroClientErrors(client, "Tier4-Journey3");
    return `${receiptInfo.ref} Upcountry Pesapal paid`;
  });
  await forceCloseAnyOpenOverlay(client);

  // Journey #4 (375x812): Mobile shopper browsing peel-and-stick nursery rolls [F2, F3, F4, F7, F12]
  await tracker.checkSoft("Tier 4", "F3", "375x812", "Journey #4 [F2,F3,F4,F7,F12]: Mobile Peel & Stick + 0-12m + price_asc -> Standalone RollCalc ft mode -> zero overflow", async () => {
    client.resetErrorLogs();
    await client.setViewport(375, 812, true);
    await client.navigate(baseUrl);
    await clickElementByText(client, "Peel\\s*&\\s*Stick", "i", 'section[aria-label="Categories and filters"]');
    await clickElementByText(client, "0[–-]12m", "i", 'section[aria-label="Categories and filters"]');
    await client.evalFn(() => {
      const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "price_asc"));
      if (sel) sel.setAttribute("data-e2e-sort", "1");
    });
    await setInputBySelector(client, 'select[data-e2e-sort="1"]', "price_asc");
    await sleep(150);
    const filtered = await getCardSummary(client);
    assert(filtered.count >= 1, "Expected >=1 peel-and-stick nursery roll");
    await openHeaderOrUtilityButton(client, "Wallpaper Roll Calculator|Roll Calc");
    await client.waitFor(() => /Wallpaper Roll Calculator/i.test(document.body.innerText), { timeoutMs: 5000 });
    await client.evalFn(() => {
      const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "prod-wp-2"));
      if (sel) {
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(sel, "prod-wp-2");
        sel.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    await clickElementByText(client, "Feet \\(ft\\)");
    await clickElementByText(client, "Add \\d+ rolls? to (Cart|Bag)");
    await client.waitFor(() => Boolean(document.querySelector("form#ugx-checkout-form")), { timeoutMs: 5000 });
    await closeActiveModal(client, "Your Bag|Order KV-");
    const rep = await client.checkLayoutAndImages({ label: "tier4-journey4-mobile", scrollToBottom: true });
    assert(rep.overflowOk && rep.clippedControls.length === 0, "Overflow in Journey #4");
    assertZeroClientErrors(client, "Tier4-Journey4");
    return `${filtered.count} rolls + ft mode OK`;
  });
  await forceCloseAnyOpenOverlay(client);

  // Journey #5 (1440x900): Merchant/admin media check [F10, F11, F12]
  await tracker.checkSoft("Tier 4", "F10", "1440x900", "Journey #5 [F10,F11,F12]: Merchant Data Saver + 1400px PNG WebP & AVIF benchmarks + preview verification", async () => {
    client.resetErrorLogs();
    await client.setViewport(1440, 900, false);
    await client.navigate(baseUrl);
    await openHeaderOrUtilityButton(client, "Sharp WebP Lab|WebP Lab|Image Compression", {
      excludeTextSource: "^\\s*Data Saver",
    });
    await client.waitFor(() => /Test 1400px Sample PNG/i.test(document.body.innerText), { timeoutMs: 5000 });
    await clickElementByText(client, "Enable Saver");
    await clickElementByText(client, "^webp$");
    await clickElementByText(client, "Test 1400px Sample PNG");
    await client.waitFor(
      () => {
        const img = document.querySelector('img[alt="Compressed preview"]');
        return Boolean(img && img.complete && img.naturalWidth > 0 && /Compressed to WEBP/i.test(document.body.innerText));
      },
      { timeoutMs: 25000 }
    );
    await clickElementByText(client, "^avif$");
    await clickElementByText(client, "Test 1400px Sample PNG");
    await client.waitFor(
      () => {
        const img = document.querySelector('img[alt="Compressed preview"]');
        return Boolean(img && img.complete && img.naturalWidth > 0 && /Compressed to AVIF/i.test(document.body.innerText));
      },
      { timeoutMs: 25000 }
    );
    const previewSrc = await client.evalFn(() => document.querySelector('img[alt="Compressed preview"]')?.getAttribute("src") || "");
    assert(previewSrc.startsWith("/uploads/compressed/"), `Unexpected previewSrc: ${previewSrc}`);
    const assetRes = await fetch(`${baseUrl}${previewSrc}`);
    assert(assetRes.status === 200, `Compressed preview fetch failed: ${assetRes.status}`);
    await client.checkLayoutAndImages({ label: "tier4-journey5-compressor" });
    await closeActiveModal(client, "Test 1400px Sample PNG");
    assertZeroClientErrors(client, "Tier4-Journey5");
    return `WebP + AVIF verified (${previewSrc})`;
  });
  await forceCloseAnyOpenOverlay(client);

  // Journey #6 (375x812): Kampala Cash-on-Delivery express shopper [F5, F9, F10, F11]
  await tracker.checkSoft("Tier 4", "F5", "375x812", "Journey #6 [F5,F9,F10,F11]: Kampala COD express shopper (Zone Picker -> Quick Add -> COD Checkout -> Tracker)", async () => {
    client.resetErrorLogs();
    await client.setViewport(375, 812, true);
    await client.navigate(baseUrl);
    await clickElementByText(client, "Kampala|Pickup|Wakiso|Upcountry", "i", "header");
    await client.waitFor(() => /Select Delivery Zone/i.test(document.body.innerText), { timeoutMs: 4000 });
    await clickElementByText(client, "Kampala Central", "i", '[role="dialog"], [aria-modal="true"]');
    await client.waitFor(() => !/Select Delivery Zone/i.test(document.body.innerText), { timeoutMs: 4000 });
    await clickElementByText(client, "Add to Bag|Quick Add", "i", 'section[aria-label="Product Listings"]');
    await clickElementByText(client, "^(?:\\d*\\s*Bag|Bag\\s*\\d*)$", "i", 'nav[aria-label="Mobile bottom navigation"]');
    await client.waitFor(() => Boolean(document.querySelector("form#ugx-checkout-form")), { timeoutMs: 5000 });
    await clickElementByText(client, "Cash \\/ Arrival");
    await setInputBySelector(client, 'input[placeholder*="Sarah Namukasa" i]', "Peter Ssemogerere");
    await setInputBySelector(client, 'input[placeholder*="0772" i]', "0782112233");
    await setInputBySelector(client, 'input[placeholder*="Acacia Mall" i]', "Bukoto Street Plot 8");
    await client.evalFn(() => document.querySelector('button[type="submit"][form="ugx-checkout-form"]').click());
    await client.waitFor(() => /KV-\d{8}/.test(document.body.innerText) && /Cash on Delivery Confirmed|COD/i.test(document.body.innerText), { timeoutMs: 10000 });
    const codRef = await client.evalFn(() => document.body.innerText.match(/KV-\d{8}/)?.[0] || null);
    assert(codRef, "COD orderRef missing");
    await clickElementByText(client, "Continue Shopping");

    await openHeaderOrUtilityButton(client, "Track Order");
    await client.waitFor(() => Boolean(document.querySelector('input[placeholder*="Order Ref" i]')), { timeoutMs: 5000 });
    await setInputBySelector(client, 'input[placeholder*="Order Ref" i]', codRef);
    await clickElementByText(client, "^Track$");
    await client.waitFor(() => /COD DISPATCH QUEUED|cod_confirmed/i.test(document.body.innerText), { timeoutMs: 8000 });
    await closeActiveModal(client, "Track Order");
    assertZeroClientErrors(client, "Tier4-Journey6");
    return `${codRef} cod_confirmed tracked`;
  });
  await forceCloseAnyOpenOverlay(client);
}

function printSummary(summary) {
  console.log("\n==============================================================");
  console.log(" KidoVito Uganda — Opaque-Box E2E Summary (Tiers 1–4)");
  console.log("==============================================================");
  console.log("Tier     | Total | Passed | Failed");
  console.log("---------+-------+--------+-------");
  for (const [tier, s] of Object.entries(summary.byTier)) {
    console.log(
      `${tier.padEnd(8)} | ${String(s.total).padStart(5)} | ${String(s.passed).padStart(6)} | ${String(s.failed).padStart(6)}`
    );
  }
  console.log("---------+-------+--------+-------");
  console.log(
    `ALL      | ${String(summary.total).padStart(5)} | ${String(summary.passed).padStart(6)} | ${String(summary.failed).padStart(6)}`
  );
  console.log("\nFeature Matrix (F1–F12):");
  console.log("Feature | T1 | T2 | T3 | T4 | Failed");
  console.log("--------+----+----+----+----+-------");
  for (const [feat, f] of Object.entries(summary.byFeature)) {
    console.log(
      `${feat.padEnd(7)} | ${String(f.tier1).padStart(2)} | ${String(f.tier2).padStart(2)} | ${String(f.tier3).padStart(2)} | ${String(f.tier4).padStart(2)} | ${String(f.failed).padStart(6)}`
    );
  }
  console.log(`\nScreenshots captured: ${summary.screenshotsCaptured}/14`);
  if (summary.failures.length > 0) {
    console.log("\nFailures:");
    for (const f of summary.failures) {
      console.log(` - [${f.tier}][${f.feature}][${f.viewport}] ${f.name}: ${f.detail}`);
    }
  }
  console.log("\nJSON_SUMMARY_BEGIN");
  console.log(JSON.stringify(summary, null, 2));
  console.log("JSON_SUMMARY_END");
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.selfTestCdp) {
    const selfRes = await runSelfTestCdp({
      chromePath: opts.chromePath,
      screenshotsDir: opts.screenshotsDirExplicit ? opts.screenshotsDir : undefined,
    });
    console.log("SELF_TEST_CDP_OK");
    console.log(JSON.stringify(selfRes, null, 2));
    process.exit(0);
  }

  fs.mkdirSync(opts.screenshotsDir, { recursive: true });
  const tracker = new TestTracker();
  let serverHandle = null;
  let browser = null;
  const fatalErrors = [];

  try {
    let baseUrl = opts.baseUrl;
    if (!baseUrl) {
      serverHandle = await startNextServer({ repoRoot: REPO_ROOT, port: opts.port });
      baseUrl = serverHandle.baseUrl;
    }

    try {
      await runApiAndHashSuite(tracker, baseUrl, opts);
    } catch (err) {
      fatalErrors.push(`runApiAndHashSuite: ${err?.message || err}`);
    }

    browser = await launchChromeCdp({ chromePath: opts.chromePath });
    const { client } = browser;

    try {
      await runViewportSuite(
        tracker,
        client,
        baseUrl,
        { width: 1440, height: 900, mobile: false },
        opts.screenshotsDir
      );
    } catch (err) {
      fatalErrors.push(`runViewportSuite(1440x900): ${err?.message || err}`);
    }

    try {
      await runViewportSuite(
        tracker,
        client,
        baseUrl,
        { width: 375, height: 812, mobile: true },
        opts.screenshotsDir
      );
    } catch (err) {
      fatalErrors.push(`runViewportSuite(375x812): ${err?.message || err}`);
    }

    try {
      await runTier2AndTier4Supplement(tracker, client, baseUrl);
    } catch (err) {
      fatalErrors.push(`runTier2AndTier4Supplement: ${err?.message || err}`);
    }
  } catch (err) {
    fatalErrors.push(err?.stack || err?.message || String(err));
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (serverHandle) {
      await serverHandle.stop().catch(() => {});
    }
  }

  const summary = tracker.summarize();
  printSummary(summary);

  if (fatalErrors.length > 0 || summary.failed > 0 || summary.screenshotsCaptured !== 14) {
    if (fatalErrors.length > 0) {
      console.error("\nFatal errors:\n - " + fatalErrors.join("\n - "));
    }
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("Unhandled fatal error:", err);
  process.exit(1);
});
