import fs from "fs";
import os from "os";
import path from "path";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import {
  INITIAL_CATEGORIES,
  INITIAL_DELIVERY_ZONES,
  INITIAL_GIFT_BUNDLES,
  INITIAL_PRODUCTS,
} from "./seed-data";
import {
  AuthProvider,
  CategoryRecord,
  DeliveryZone,
  GiftBundle,
  OrderRecord,
  PaymentGateway,
  PaymentMethod,
  PaymentStatus,
  Product,
  UserAccount,
  UserPreferences,
  UserRole,
} from "./types";

interface QueryResultRow {
  [key: string]: unknown;
}

interface SqlExecutor {
  query: (text: string, params?: unknown[]) => Promise<{ rows: QueryResultRow[] }>;
  execMulti: (sql: string) => Promise<void>;
  engineLabel: string;
  isEmbedded: boolean;
}

interface StoreSnapshot {
  version: number;
  updatedAt: string;
  deletedProductIds: string[];
  categories: QueryResultRow[];
  products: QueryResultRow[];
  orders: QueryResultRow[];
  paymentEvents: QueryResultRow[];
  users?: QueryResultRow[];
  verificationChallenges?: QueryResultRow[];
}

declare global {
  // eslint-disable-next-line no-var
  var __kidovitoDbPromise: Promise<SqlExecutor> | undefined;
  // eslint-disable-next-line no-var
  var __kidovitoSeedPromise: Promise<void> | undefined;
  // eslint-disable-next-line no-var
  var __kidovitoSeededVersion: string | undefined;
  // eslint-disable-next-line no-var
  var __kidovitoSnapshotMtimeMs: number | undefined;
  // eslint-disable-next-line no-var
  var __kidovitoDeletedSeedIds: Set<string> | undefined;
}

const CATALOG_SEED_VERSION = "v8_wallpaper_king_store_demo_2026";
const SNAPSHOT_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "wk-store-data")
  : path.join(process.cwd(), ".store-data");
const SNAPSHOT_PATH = path.join(SNAPSHOT_DIR, "store-snapshot.json");

function getDeletedSeedIds(): Set<string> {
  if (!global.__kidovitoDeletedSeedIds) {
    global.__kidovitoDeletedSeedIds = new Set<string>();
  }
  return global.__kidovitoDeletedSeedIds;
}

function readSnapshotFromDisk(): { snapshot: StoreSnapshot | null; mtimeMs: number } {
  try {
    if (!fs.existsSync(SNAPSHOT_PATH)) {
      return { snapshot: null, mtimeMs: 0 };
    }
    const stat = fs.statSync(SNAPSHOT_PATH);
    const raw = fs.readFileSync(SNAPSHOT_PATH, "utf-8");
    const parsed = JSON.parse(raw) as StoreSnapshot;
    return { snapshot: parsed, mtimeMs: stat.mtimeMs };
  } catch (err) {
    console.warn("Could not read store snapshot:", err);
    return { snapshot: null, mtimeMs: 0 };
  }
}

async function persistSnapshotToDisk(executor: SqlExecutor): Promise<void> {
  if (!executor.isEmbedded) return;
  try {
    fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
    const [catRes, prodRes, ordRes, evtRes, userRes, chalRes] = await Promise.all([
      executor.query("SELECT * FROM categories ORDER BY sort_order ASC, created_at ASC"),
      executor.query("SELECT * FROM products ORDER BY created_at DESC"),
      executor.query("SELECT * FROM orders ORDER BY created_at DESC"),
      executor.query("SELECT * FROM payment_events"),
      executor.query("SELECT * FROM users ORDER BY created_at DESC"),
      executor.query("SELECT * FROM verification_challenges WHERE expires_at > NOW()"),
    ]);

    const snapshot: StoreSnapshot = {
      version: 2,
      updatedAt: new Date().toISOString(),
      deletedProductIds: Array.from(getDeletedSeedIds()),
      categories: catRes.rows,
      products: prodRes.rows,
      orders: ordRes.rows,
      paymentEvents: evtRes.rows,
      users: userRes.rows,
      verificationChallenges: chalRes.rows,
    };

    const tmpPath = `${SNAPSHOT_PATH}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(snapshot, null, 2), "utf-8");
    fs.renameSync(tmpPath, SNAPSHOT_PATH);
    const stat = fs.statSync(SNAPSHOT_PATH);
    global.__kidovitoSnapshotMtimeMs = stat.mtimeMs;
  } catch (err) {
    console.error("Failed to persist store snapshot:", err);
  }
}

async function hydrateSnapshotIntoExecutor(
  executor: SqlExecutor,
  snapshot: StoreSnapshot
): Promise<void> {
  const deletedSet = getDeletedSeedIds();
  for (const delId of snapshot.deletedProductIds || []) {
    deletedSet.add(delId);
  }

  // Upsert saved categories (preserving any custom categories or edits made in Admin)
  for (const c of snapshot.categories || []) {
    await executor.query(
      `INSERT INTO categories
        (id, slug, name, short_label, subtitle, kind, thumb_url, sort_order, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (slug) DO UPDATE SET
         name = EXCLUDED.name,
         short_label = EXCLUDED.short_label,
         subtitle = EXCLUDED.subtitle,
         kind = EXCLUDED.kind,
         thumb_url = EXCLUDED.thumb_url,
         sort_order = EXCLUDED.sort_order,
         is_active = EXCLUDED.is_active`,
      [
        String(c.id),
        String(c.slug),
        String(c.name),
        String(c.short_label),
        String(c.subtitle || ""),
        c.kind === "wallpaper" ? "wallpaper" : "accessory",
        String(c.thumb_url || ""),
        Number(c.sort_order ?? 0),
        Boolean(c.is_active),
      ]
    );
  }

  // Upsert saved products (both admin-created `prod_*` and any admin-edited built-in products)
  for (const r of snapshot.products || []) {
    const pid = String(r.id);
    if (deletedSet.has(pid)) continue;

    const ageGroups =
      typeof r.age_groups === "string" ? r.age_groups : JSON.stringify(r.age_groups || []);
    const badges = typeof r.badges === "string" ? r.badges : JSON.stringify(r.badges || []);
    const images = typeof r.images === "string" ? r.images : JSON.stringify(r.images || []);
    const wpSpecs = r.wallpaper_specs
      ? typeof r.wallpaper_specs === "string"
        ? r.wallpaper_specs
        : JSON.stringify(r.wallpaper_specs)
      : null;

    await executor.query(
      `INSERT INTO products
        (id, slug, sku, title, subtitle, description, kind, category, age_groups, price_ugx, compare_at_ugx,
         unit_label, stock_qty, location_tag, posted_ago, rating, review_count, badges, images,
         compressed_kb, original_kb, wallpaper_specs, is_featured, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14,$15,$16,$17,$18::jsonb,$19::jsonb,$20,$21,$22::jsonb,$23,$24::timestamptz)
       ON CONFLICT (id) DO UPDATE SET
         title = EXCLUDED.title,
         subtitle = EXCLUDED.subtitle,
         description = EXCLUDED.description,
         sku = EXCLUDED.sku,
         kind = EXCLUDED.kind,
         category = EXCLUDED.category,
         age_groups = EXCLUDED.age_groups,
         price_ugx = EXCLUDED.price_ugx,
         compare_at_ugx = EXCLUDED.compare_at_ugx,
         unit_label = EXCLUDED.unit_label,
         stock_qty = EXCLUDED.stock_qty,
         location_tag = EXCLUDED.location_tag,
         badges = EXCLUDED.badges,
         images = EXCLUDED.images,
         wallpaper_specs = EXCLUDED.wallpaper_specs,
         is_featured = EXCLUDED.is_featured`,
      [
        pid,
        String(r.slug),
        String(r.sku),
        String(r.title),
        String(r.subtitle || ""),
        String(r.description || ""),
        r.kind === "wallpaper" ? "wallpaper" : "accessory",
        String(r.category),
        ageGroups,
        Number(r.price_ugx ?? 0),
        r.compare_at_ugx !== null && r.compare_at_ugx !== undefined ? Number(r.compare_at_ugx) : null,
        String(r.unit_label || "piece"),
        Number(r.stock_qty ?? 0),
        String(r.location_tag || "Kampala • French Plaza"),
        String(r.posted_ago || "Today"),
        Number(r.rating ?? 4.95),
        Number(r.review_count ?? 12),
        badges,
        images,
        Number(r.compressed_kb ?? 24),
        Number(r.original_kb ?? 90),
        wpSpecs,
        Boolean(r.is_featured),
        r.created_at ? new Date(String(r.created_at)).toISOString() : new Date().toISOString(),
      ]
    );
  }

  if (deletedSet.size > 0) {
    for (const delId of deletedSet) {
      await executor.query("DELETE FROM products WHERE id = $1", [delId]);
    }
  }

  // Upsert saved orders
  for (const o of snapshot.orders || []) {
    const itemsJson =
      typeof o.items_json === "string" ? o.items_json : JSON.stringify(o.items_json || []);
    await executor.query(
      `INSERT INTO orders
        (id, order_ref, customer_name, customer_phone, momo_phone, delivery_zone_id, delivery_zone_name,
         delivery_address, subtotal_ugx, delivery_fee_ugx, discount_ugx, total_ugx,
         payment_method, payment_gateway, payment_status, gateway_reference, gift_note, items_json, created_at, verified_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::jsonb,$19::timestamptz,$20::timestamptz)
       ON CONFLICT (order_ref) DO UPDATE SET
         payment_status = EXCLUDED.payment_status,
         gateway_reference = EXCLUDED.gateway_reference,
         verified_at = EXCLUDED.verified_at`,
      [
        String(o.id),
        String(o.order_ref),
        String(o.customer_name),
        String(o.customer_phone),
        o.momo_phone ? String(o.momo_phone) : null,
        String(o.delivery_zone_id),
        String(o.delivery_zone_name),
        String(o.delivery_address),
        Number(o.subtotal_ugx ?? 0),
        Number(o.delivery_fee_ugx ?? 0),
        Number(o.discount_ugx ?? 0),
        Number(o.total_ugx ?? 0),
        String(o.payment_method),
        String(o.payment_gateway),
        String(o.payment_status),
        o.gateway_reference ? String(o.gateway_reference) : null,
        o.gift_note ? String(o.gift_note) : null,
        itemsJson,
        o.created_at ? new Date(String(o.created_at)).toISOString() : new Date().toISOString(),
        o.verified_at ? new Date(String(o.verified_at)).toISOString() : null,
      ]
    );
  }

  for (const ev of snapshot.paymentEvents || []) {
    const rawPayload =
      typeof ev.raw_payload === "string" ? ev.raw_payload : JSON.stringify(ev.raw_payload || {});
    await executor.query(
      `INSERT INTO payment_events
        (id, order_ref, gateway, event_type, gateway_tx_id, amount_ugx, currency, signature_valid, raw_payload)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)
       ON CONFLICT (gateway_tx_id) DO NOTHING`,
      [
        String(ev.id),
        String(ev.order_ref),
        String(ev.gateway),
        String(ev.event_type),
        String(ev.gateway_tx_id),
        Number(ev.amount_ugx ?? 0),
        String(ev.currency || "UGX"),
        Boolean(ev.signature_valid),
        rawPayload,
      ]
    );
  }

  for (const u of snapshot.users || []) {
    const prefsJson =
      typeof u.preferences === "string" ? u.preferences : JSON.stringify(u.preferences || {});
    await executor.query(
      `INSERT INTO users
        (id, name, email, phone, password_hash, role, auth_provider, email_verified, phone_verified, avatar_url, preferences, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::timestamptz)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         phone = EXCLUDED.phone,
         password_hash = COALESCE(EXCLUDED.password_hash, users.password_hash),
         email_verified = EXCLUDED.email_verified,
         phone_verified = EXCLUDED.phone_verified,
         avatar_url = EXCLUDED.avatar_url,
         preferences = EXCLUDED.preferences`,
      [
        String(u.id),
        String(u.name),
        String(u.email).toLowerCase(),
        u.phone ? String(u.phone) : null,
        u.password_hash ? String(u.password_hash) : null,
        u.role === "admin" ? "admin" : "customer",
        u.auth_provider ? String(u.auth_provider) : "credentials",
        Boolean(u.email_verified),
        Boolean(u.phone_verified),
        u.avatar_url ? String(u.avatar_url) : null,
        prefsJson,
        u.created_at ? new Date(String(u.created_at)).toISOString() : new Date().toISOString(),
      ]
    );
  }

  for (const ch of snapshot.verificationChallenges || []) {
    await executor.query(
      `INSERT INTO verification_challenges
        (id, email, phone, email_code_hash, phone_code_hash, email_verified, phone_verified, attempts, expires_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::timestamptz,$10::timestamptz)
       ON CONFLICT (id) DO UPDATE SET
         email_verified = EXCLUDED.email_verified,
         phone_verified = EXCLUDED.phone_verified,
         attempts = EXCLUDED.attempts`,
      [
        String(ch.id),
        String(ch.email).toLowerCase(),
        String(ch.phone),
        String(ch.email_code_hash),
        String(ch.phone_code_hash),
        Boolean(ch.email_verified),
        Boolean(ch.phone_verified),
        Number(ch.attempts ?? 0),
        new Date(String(ch.expires_at)).toISOString(),
        ch.created_at ? new Date(String(ch.created_at)).toISOString() : new Date().toISOString(),
      ]
    );
  }
}

async function seedCatalogIfNeeded(executor: SqlExecutor): Promise<void> {
  for (let i = 0; i < INITIAL_DELIVERY_ZONES.length; i++) {
    const z = INITIAL_DELIVERY_ZONES[i];
    await executor.query(
      `INSERT INTO delivery_zones
        (id, tier, name, areas, fee_ugx, free_above_ugx, eta_label, transport_mode, cod_allowed, cod_note, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         areas = EXCLUDED.areas,
         transport_mode = EXCLUDED.transport_mode,
         cod_note = EXCLUDED.cod_note,
         sort_order = EXCLUDED.sort_order`,
      [
        z.id,
        z.tier,
        z.name,
        z.areas,
        z.feeUgx,
        z.freeAboveUgx,
        z.etaLabel,
        z.transportMode,
        z.codAllowed,
        z.codNote,
        i,
      ]
    );
  }

  const metaRes = await executor.query(
    "SELECT value FROM app_meta WHERE key = 'catalog_seed_version' LIMIT 1"
  );
  const currentVersion = metaRes.rows[0]?.value ? String(metaRes.rows[0].value) : "";

  if (currentVersion !== CATALOG_SEED_VERSION) {
    await executor.query(
      "DELETE FROM products WHERE id LIKE 'prod-acc-%' OR id LIKE 'prod-wp-%'"
    );
    await executor.query(
      "DELETE FROM gift_bundles WHERE id IN ('bundle-princess-box', 'bundle-school-hero', 'bundle-nursery-makeover')"
    );

    for (const c of INITIAL_CATEGORIES) {
      await executor.query(
        `INSERT INTO categories
          (id, slug, name, short_label, subtitle, kind, thumb_url, sort_order, is_active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (slug) DO UPDATE SET
           name = EXCLUDED.name,
           short_label = EXCLUDED.short_label,
           subtitle = EXCLUDED.subtitle,
           kind = EXCLUDED.kind,
           thumb_url = EXCLUDED.thumb_url,
           sort_order = EXCLUDED.sort_order`,
        [
          c.id,
          c.slug,
          c.name,
          c.shortLabel,
          c.subtitle,
          c.kind,
          c.thumbUrl,
          c.sortOrder,
          c.isActive,
        ]
      );
    }

    const deletedSet = getDeletedSeedIds();
    const baseNowMs = Date.now();
    for (let idx = 0; idx < INITIAL_PRODUCTS.length; idx++) {
      const p = INITIAL_PRODUCTS[idx];
      if (deletedSet.has(p.id)) continue;

      const isNewBatch = p.images.some((img) =>
        /\/(18[4-9]|19\d|2[01]\d|22[0-2])\.jpeg$/.test(img)
      );
      const itemTimestamp = new Date(
        baseNowMs + (isNewBatch ? 3600_000 : 0) - idx * 1000
      ).toISOString();

      await executor.query(
        `INSERT INTO products
          (id, slug, sku, title, subtitle, description, kind, category, age_groups, price_ugx, compare_at_ugx,
           unit_label, stock_qty, location_tag, posted_ago, rating, review_count, badges, images,
           compressed_kb, original_kb, wallpaper_specs, is_featured, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14,$15,$16,$17,$18::jsonb,$19::jsonb,$20,$21,$22::jsonb,$23,$24::timestamptz)
         ON CONFLICT (id) DO UPDATE SET
           slug = EXCLUDED.slug,
           sku = EXCLUDED.sku,
           category = EXCLUDED.category,
           images = EXCLUDED.images,
           title = EXCLUDED.title,
           subtitle = EXCLUDED.subtitle,
           description = EXCLUDED.description,
           badges = EXCLUDED.badges,
           price_ugx = EXCLUDED.price_ugx,
           compare_at_ugx = EXCLUDED.compare_at_ugx,
           unit_label = EXCLUDED.unit_label,
           stock_qty = EXCLUDED.stock_qty,
           location_tag = EXCLUDED.location_tag,
           posted_ago = EXCLUDED.posted_ago,
           is_featured = EXCLUDED.is_featured,
           created_at = EXCLUDED.created_at`,
        [
          p.id,
          p.slug,
          p.sku,
          p.title,
          p.subtitle,
          p.description,
          p.kind,
          p.category,
          JSON.stringify(p.ageGroups),
          p.priceUgx,
          p.compareAtUgx,
          p.unitLabel,
          p.stockQty,
          p.locationTag,
          p.postedAgo,
          p.rating,
          p.reviewCount,
          JSON.stringify(p.badges),
          JSON.stringify(p.images),
          p.compressedKb,
          p.originalKb,
          p.wallpaperSpecs ? JSON.stringify(p.wallpaperSpecs) : null,
          p.isFeatured,
          itemTimestamp,
        ]
      );
    }

    for (const b of INITIAL_GIFT_BUNDLES) {
      await executor.query(
        `INSERT INTO gift_bundles
          (id, slug, title, tagline, age_range_label, product_ids, item_summary,
           bundle_price_ugx, regular_price_ugx, savings_ugx, includes_gift_box, image, badge)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (id) DO NOTHING`,
        [
          b.id,
          b.slug,
          b.title,
          b.tagline,
          b.ageRangeLabel,
          JSON.stringify(b.productIds),
          JSON.stringify(b.itemSummary),
          b.bundlePriceUgx,
          b.regularPriceUgx,
          b.savingsUgx,
          b.includesGiftBox,
          b.image,
          b.badge,
        ]
      );
    }

    await executor.query(
      `INSERT INTO app_meta (key, value, updated_at)
       VALUES ('catalog_seed_version', $1, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [CATALOG_SEED_VERSION]
    );
  }
}

async function createExecutor(): Promise<SqlExecutor> {
  const databaseUrl = process.env.DATABASE_URL?.trim();

  let executor: SqlExecutor;

  if (databaseUrl) {
    const pool = new Pool({
      connectionString: databaseUrl,
      max: 3,
      connectionTimeoutMillis: 7000,
      idleTimeoutMillis: 15000,
      query_timeout: 10000,
      keepAlive: true,
      allowExitOnIdle: true,
      ssl:
        databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1")
          ? false
          : { rejectUnauthorized: false },
    });

    // Prevent idle socket disconnects (e.g. Supavisor overnight pool shutdown) from crashing warm functions
    pool.on("error", (err) => {
      console.warn("Idle PostgreSQL pool client error (auto-recovering):", err.message);
    });

    executor = {
      engineLabel: "PostgreSQL (pg Pool)",
      isEmbedded: false,
      query: async (text: string, params?: unknown[]) => {
        const res = await pool.query(text, params);
        return { rows: res.rows as QueryResultRow[] };
      },
      execMulti: async (sql: string) => {
        await pool.query(sql);
      },
    };
  } else {
    // Crash-proof in-memory PostgreSQL 16 (PGlite) serialized via FIFO mutex + atomic disk persistence
    const pglite = new PGlite();
    await pglite.waitReady;

    let queue: Promise<unknown> = Promise.resolve();
    const serialize = <T>(fn: () => Promise<T>): Promise<T> => {
      const next = queue.then(fn, fn);
      queue = next.then(
        () => undefined,
        () => undefined
      );
      return next;
    };

    executor = {
      engineLabel: "PostgreSQL 16 (Embedded PGlite)",
      isEmbedded: true,
      query: (text: string, params?: unknown[]) =>
        serialize(async () => {
          const res = await pglite.query(text, params);
          return { rows: res.rows as QueryResultRow[] };
        }),
      execMulti: (sql: string) =>
        serialize(async () => {
          await pglite.exec(sql);
        }),
    };
  }

  let alreadyInitialized = false;
  if (!executor.isEmbedded) {
    try {
      const metaCheck = await executor.query(
        "SELECT value FROM app_meta WHERE key = 'catalog_seed_version' LIMIT 1"
      );
      if (metaCheck.rows[0]?.value === CATALOG_SEED_VERSION) {
        alreadyInitialized = true;
      }
    } catch {
      alreadyInitialized = false;
    }
  }

  if (!alreadyInitialized) {
    const schemaPath = path.join(process.cwd(), "src", "lib", "schema.sql");
    const schemaSql = fs.readFileSync(schemaPath, "utf-8");
    await executor.execMulti(schemaSql);

    await seedCatalogIfNeeded(executor);
  }
  global.__kidovitoSeededVersion = CATALOG_SEED_VERSION;

  if (executor.isEmbedded) {
    const { snapshot, mtimeMs } = readSnapshotFromDisk();
    if (snapshot) {
      await hydrateSnapshotIntoExecutor(executor, snapshot);
      global.__kidovitoSnapshotMtimeMs = mtimeMs;
    }
  }

  return executor;
}

export async function getDb(): Promise<SqlExecutor> {
  if (!global.__kidovitoDbPromise) {
    global.__kidovitoDbPromise = createExecutor().catch((err) => {
      global.__kidovitoDbPromise = undefined;
      throw err;
    });
  }
  const executor = await global.__kidovitoDbPromise;

  if (global.__kidovitoSeededVersion !== CATALOG_SEED_VERSION) {
    if (!global.__kidovitoSeedPromise) {
      global.__kidovitoSeedPromise = (async () => {
        await seedCatalogIfNeeded(executor);
        if (executor.isEmbedded) {
          const { snapshot, mtimeMs } = readSnapshotFromDisk();
          if (snapshot) {
            await hydrateSnapshotIntoExecutor(executor, snapshot);
            global.__kidovitoSnapshotMtimeMs = mtimeMs;
          }
        }
        global.__kidovitoSeededVersion = CATALOG_SEED_VERSION;
      })().finally(() => {
        global.__kidovitoSeedPromise = undefined;
      });
    }
    await global.__kidovitoSeedPromise;
  } else if (executor.isEmbedded) {
    // Sync snapshot if modified externally on disk
    try {
      if (fs.existsSync(SNAPSHOT_PATH)) {
        const stat = fs.statSync(SNAPSHOT_PATH);
        if (stat.mtimeMs > (global.__kidovitoSnapshotMtimeMs || 0) + 1) {
          const { snapshot, mtimeMs } = readSnapshotFromDisk();
          if (snapshot) {
            await hydrateSnapshotIntoExecutor(executor, snapshot);
            global.__kidovitoSnapshotMtimeMs = mtimeMs;
          }
        }
      }
    } catch {
      // Ignore transient stat race
    }
  }

  return executor;
}

function mapCategoryRow(r: QueryResultRow): CategoryRecord {
  return {
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    shortLabel: String(r.short_label),
    subtitle: String(r.subtitle || ""),
    kind: (r.kind === "wallpaper" ? "wallpaper" : "accessory") as CategoryRecord["kind"],
    thumbUrl: String(r.thumb_url || ""),
    sortOrder: Number(r.sort_order ?? 0),
    isActive: Boolean(r.is_active),
  };
}

function mapProductRow(r: QueryResultRow): Product {
  return {
    id: String(r.id),
    slug: String(r.slug),
    sku: String(r.sku),
    title: String(r.title),
    subtitle: String(r.subtitle),
    description: String(r.description),
    kind: r.kind as Product["kind"],
    category: String(r.category),
    ageGroups: (typeof r.age_groups === "string"
      ? JSON.parse(r.age_groups)
      : r.age_groups) as Product["ageGroups"],
    priceUgx: Number(r.price_ugx),
    compareAtUgx:
      r.compare_at_ugx !== null && r.compare_at_ugx !== undefined
        ? Number(r.compare_at_ugx)
        : null,
    unitLabel: String(r.unit_label),
    stockQty: Number(r.stock_qty),
    locationTag: String(r.location_tag),
    postedAgo: String(r.posted_ago),
    rating: Number(r.rating),
    reviewCount: Number(r.review_count),
    badges: (typeof r.badges === "string" ? JSON.parse(r.badges) : r.badges) as string[],
    images: (typeof r.images === "string" ? JSON.parse(r.images) : r.images) as string[],
    compressedKb: Number(r.compressed_kb),
    originalKb: Number(r.original_kb),
    wallpaperSpecs: r.wallpaper_specs
      ? typeof r.wallpaper_specs === "string"
        ? JSON.parse(r.wallpaper_specs)
        : (r.wallpaper_specs as Product["wallpaperSpecs"])
      : null,
    isFeatured: Boolean(r.is_featured),
  };
}

function mapOrderRow(row: QueryResultRow): OrderRecord {
  return {
    id: String(row.id),
    orderRef: String(row.order_ref),
    customerName: String(row.customer_name),
    customerPhone: String(row.customer_phone),
    momoPhone: row.momo_phone ? String(row.momo_phone) : undefined,
    deliveryZoneId: String(row.delivery_zone_id),
    deliveryZoneName: String(row.delivery_zone_name),
    deliveryAddress: String(row.delivery_address),
    subtotalUgx: Number(row.subtotal_ugx),
    deliveryFeeUgx: Number(row.delivery_fee_ugx),
    discountUgx: Number(row.discount_ugx),
    totalUgx: Number(row.total_ugx),
    paymentMethod: row.payment_method as PaymentMethod,
    paymentGateway: row.payment_gateway as PaymentGateway,
    paymentStatus: row.payment_status as PaymentStatus,
    gatewayReference: row.gateway_reference ? String(row.gateway_reference) : undefined,
    giftNote: row.gift_note ? String(row.gift_note) : undefined,
    items:
      typeof row.items_json === "string"
        ? JSON.parse(row.items_json)
        : (row.items_json as OrderRecord["items"]),
    createdAt: new Date(String(row.created_at)).toISOString(),
    verifiedAt: row.verified_at ? new Date(String(row.verified_at)).toISOString() : undefined,
  };
}

export async function listCatalogData(options?: { includeInactiveCategories?: boolean }): Promise<{
  categories: CategoryRecord[];
  products: Product[];
  bundles: GiftBundle[];
  zones: DeliveryZone[];
  engine: string;
}> {
  try {
    const db = await getDb();
    const catQuery = options?.includeInactiveCategories
      ? "SELECT * FROM categories ORDER BY sort_order ASC, created_at ASC"
      : "SELECT * FROM categories WHERE is_active = true ORDER BY sort_order ASC, created_at ASC";

    const [catRes, prodRes, bundleRes, zoneRes] = await Promise.all([
      db.query(catQuery),
      db.query("SELECT * FROM products ORDER BY is_featured DESC, created_at DESC"),
      db.query("SELECT * FROM gift_bundles ORDER BY created_at ASC"),
      db.query("SELECT * FROM delivery_zones ORDER BY sort_order ASC"),
    ]);

    const categories = catRes.rows.map(mapCategoryRow);
    const products = prodRes.rows.map(mapProductRow);
    const bundles: GiftBundle[] = bundleRes.rows.map((r) => ({
      id: String(r.id),
      slug: String(r.slug),
      title: String(r.title),
      tagline: String(r.tagline),
      ageRangeLabel: String(r.age_range_label),
      productIds:
        typeof r.product_ids === "string"
          ? JSON.parse(r.product_ids)
          : (r.product_ids as string[]),
      itemSummary:
        typeof r.item_summary === "string"
          ? JSON.parse(r.item_summary)
          : (r.item_summary as string[]),
      bundlePriceUgx: Number(r.bundle_price_ugx),
      regularPriceUgx: Number(r.regular_price_ugx),
      savingsUgx: Number(r.savings_ugx),
      includesGiftBox: Boolean(r.includes_gift_box),
      image: String(r.image),
      badge: String(r.badge),
    }));

    const zones: DeliveryZone[] = zoneRes.rows.map((r) => ({
      id: String(r.id),
      tier: r.tier as DeliveryZone["tier"],
      name: String(r.name),
      areas: String(r.areas),
      feeUgx: Number(r.fee_ugx),
      freeAboveUgx:
        r.free_above_ugx !== null && r.free_above_ugx !== undefined
          ? Number(r.free_above_ugx)
          : null,
      etaLabel: String(r.eta_label),
      transportMode: String(r.transport_mode),
      codAllowed: Boolean(r.cod_allowed),
      codNote: String(r.cod_note),
    }));

    return { categories, products, bundles, zones, engine: db.engineLabel };
  } catch (err) {
    console.warn("Falling back to static seed catalog:", err);
    return {
      categories: INITIAL_CATEGORIES,
      products: INITIAL_PRODUCTS,
      bundles: INITIAL_GIFT_BUNDLES,
      zones: INITIAL_DELIVERY_ZONES,
      engine: "PostgreSQL Seed Fallback",
    };
  }
}

// ================= ADMIN CRUD OPERATIONS =================

function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
}

export async function createProductRecord(input: {
  title: string;
  subtitle?: string;
  description?: string;
  sku?: string;
  kind: Product["kind"];
  category: string;
  ageGroups?: Product["ageGroups"];
  priceUgx: number;
  compareAtUgx?: number | null;
  unitLabel?: string;
  stockQty?: number;
  locationTag?: string;
  badges?: string[];
  images: string[];
  wallpaperSpecs?: Product["wallpaperSpecs"];
  isFeatured?: boolean;
}): Promise<Product> {
  const db = await getDb();
  const id = `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const baseSlug = slugify(input.title) || `item-${Date.now()}`;
  const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

  let sku =
    input.sku?.trim() ||
    `WK-${input.kind === "wallpaper" ? "WP" : "KP"}-${Math.floor(1000 + Math.random() * 9000)}`;

  // Prevent SKU unique constraint collisions
  const existingSku = await db.query("SELECT id FROM products WHERE sku = $1 LIMIT 1", [sku]);
  if (existingSku.rows[0]) {
    sku = `${sku}-${Math.floor(10 + Math.random() * 90)}`;
  }

  // Place newly created product ahead of all existing items so it shows up first immediately
  const topTs = new Date(Date.now() + 7200_000).toISOString();

  const res = await db.query(
    `INSERT INTO products
      (id, slug, sku, title, subtitle, description, kind, category, age_groups, price_ugx, compare_at_ugx,
       unit_label, stock_qty, location_tag, posted_ago, rating, review_count, badges, images,
       compressed_kb, original_kb, wallpaper_specs, is_featured, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14,$15,$16,$17,$18::jsonb,$19::jsonb,$20,$21,$22::jsonb,$23,$24::timestamptz)
     RETURNING *`,
    [
      id,
      slug,
      sku,
      input.title.trim(),
      input.subtitle?.trim() || input.title.trim(),
      input.description?.trim() || input.subtitle?.trim() || input.title.trim(),
      input.kind === "wallpaper" ? "wallpaper" : "accessory",
      input.category.trim(),
      JSON.stringify(input.ageGroups?.length ? input.ageGroups : ["0-12m", "1-3y", "4-6y"]),
      Math.max(0, Math.round(Number(input.priceUgx) || 0)),
      input.compareAtUgx ? Math.max(0, Math.round(Number(input.compareAtUgx))) : null,
      input.unitLabel?.trim() || (input.kind === "wallpaper" ? "roll" : "piece"),
      Math.max(0, Math.round(Number(input.stockQty ?? 20))),
      input.locationTag?.trim() || "Kampala • French Plaza",
      "Just now",
      4.95,
      12,
      JSON.stringify(input.badges?.length ? input.badges : ["Verified", "COD Ready"]),
      JSON.stringify(input.images),
      25,
      120,
      input.kind === "wallpaper" && input.wallpaperSpecs
        ? JSON.stringify(input.wallpaperSpecs)
        : null,
      Boolean(input.isFeatured),
      topTs,
    ]
  );

  await persistSnapshotToDisk(db);
  return mapProductRow(res.rows[0]);
}

export async function updateProductRecord(
  id: string,
  patch: Partial<{
    title: string;
    subtitle: string;
    description: string;
    sku: string;
    kind: Product["kind"];
    category: string;
    ageGroups: Product["ageGroups"];
    priceUgx: number;
    compareAtUgx: number | null;
    unitLabel: string;
    stockQty: number;
    locationTag: string;
    badges: string[];
    images: string[];
    wallpaperSpecs: Product["wallpaperSpecs"];
    isFeatured: boolean;
  }>
): Promise<Product | null> {
  const db = await getDb();
  const existingRes = await db.query("SELECT * FROM products WHERE id = $1 LIMIT 1", [id]);
  if (!existingRes.rows[0]) return null;
  const cur = mapProductRow(existingRes.rows[0]);

  const nextKind = patch.kind ?? cur.kind;
  const nextSpecs =
    nextKind === "wallpaper"
      ? patch.wallpaperSpecs !== undefined
        ? patch.wallpaperSpecs
        : cur.wallpaperSpecs
      : null;

  // Keep current SKU if blank, and avoid unique constraint collisions with other products
  let nextSku = patch.sku !== undefined && patch.sku.trim() ? patch.sku.trim() : cur.sku;
  if (nextSku !== cur.sku) {
    const skuCollision = await db.query(
      "SELECT id FROM products WHERE sku = $1 AND id <> $2 LIMIT 1",
      [nextSku, id]
    );
    if (skuCollision.rows[0]) {
      nextSku = `${nextSku}-${Math.floor(10 + Math.random() * 90)}`;
    }
  }

  const nextPrice =
    patch.priceUgx !== undefined && Number.isFinite(Number(patch.priceUgx))
      ? Math.max(0, Math.round(Number(patch.priceUgx)))
      : cur.priceUgx;

  const nextStock =
    patch.stockQty !== undefined && Number.isFinite(Number(patch.stockQty))
      ? Math.max(0, Math.round(Number(patch.stockQty)))
      : cur.stockQty;

  const res = await db.query(
    `UPDATE products SET
      title = $1,
      subtitle = $2,
      description = $3,
      sku = $4,
      kind = $5,
      category = $6,
      age_groups = $7::jsonb,
      price_ugx = $8,
      compare_at_ugx = $9,
      unit_label = $10,
      stock_qty = $11,
      location_tag = $12,
      badges = $13::jsonb,
      images = $14::jsonb,
      wallpaper_specs = $15::jsonb,
      is_featured = $16
     WHERE id = $17
     RETURNING *`,
    [
      patch.title !== undefined && patch.title.trim() ? patch.title.trim() : cur.title,
      patch.subtitle !== undefined ? patch.subtitle.trim() : cur.subtitle,
      patch.description !== undefined ? patch.description.trim() : cur.description,
      nextSku,
      nextKind,
      patch.category !== undefined && patch.category.trim() ? patch.category.trim() : cur.category,
      JSON.stringify(patch.ageGroups !== undefined ? patch.ageGroups : cur.ageGroups),
      nextPrice,
      patch.compareAtUgx !== undefined
        ? patch.compareAtUgx !== null && Number(patch.compareAtUgx) > 0
          ? Math.round(Number(patch.compareAtUgx))
          : null
        : cur.compareAtUgx,
      patch.unitLabel !== undefined && patch.unitLabel.trim() ? patch.unitLabel.trim() : cur.unitLabel,
      nextStock,
      patch.locationTag !== undefined && patch.locationTag.trim()
        ? patch.locationTag.trim()
        : cur.locationTag,
      JSON.stringify(patch.badges !== undefined ? patch.badges : cur.badges),
      JSON.stringify(
        patch.images !== undefined && patch.images.length > 0 ? patch.images : cur.images
      ),
      nextSpecs ? JSON.stringify(nextSpecs) : null,
      patch.isFeatured !== undefined ? Boolean(patch.isFeatured) : cur.isFeatured,
      id,
    ]
  );

  await persistSnapshotToDisk(db);
  return res.rows[0] ? mapProductRow(res.rows[0]) : null;
}

export async function deleteProductRecord(id: string): Promise<boolean> {
  const db = await getDb();
  const res = await db.query("DELETE FROM products WHERE id = $1 RETURNING id", [id]);
  if (res.rows[0]) {
    getDeletedSeedIds().add(id);
    await persistSnapshotToDisk(db);
    return true;
  }
  return false;
}

export async function createCategoryRecord(input: {
  name: string;
  shortLabel?: string;
  slug?: string;
  subtitle?: string;
  kind: CategoryRecord["kind"];
  thumbUrl?: string;
  sortOrder?: number;
  isActive?: boolean;
}): Promise<CategoryRecord> {
  const db = await getDb();
  let slug = slugify(input.slug || input.shortLabel || input.name) || `cat-${Date.now()}`;
  const existingSlug = await db.query("SELECT id FROM categories WHERE slug = $1 LIMIT 1", [slug]);
  if (existingSlug.rows[0]) {
    slug = `${slug}-${Math.floor(10 + Math.random() * 90)}`;
  }
  const id = `cat_${slug}_${Date.now().toString(36).slice(-4)}`;

  const res = await db.query(
    `INSERT INTO categories
      (id, slug, name, short_label, subtitle, kind, thumb_url, sort_order, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING *`,
    [
      id,
      slug,
      input.name.trim(),
      (input.shortLabel || input.name).trim().slice(0, 26),
      (input.subtitle || "").trim(),
      input.kind === "wallpaper" ? "wallpaper" : "accessory",
      (input.thumbUrl || "").trim(),
      Number.isFinite(input.sortOrder) ? Number(input.sortOrder) : 99,
      input.isActive !== undefined ? Boolean(input.isActive) : true,
    ]
  );

  await persistSnapshotToDisk(db);
  return mapCategoryRow(res.rows[0]);
}

export async function updateCategoryRecord(
  id: string,
  patch: Partial<{
    name: string;
    shortLabel: string;
    subtitle: string;
    kind: CategoryRecord["kind"];
    thumbUrl: string;
    sortOrder: number;
    isActive: boolean;
  }>
): Promise<CategoryRecord | null> {
  const db = await getDb();
  const curRes = await db.query("SELECT * FROM categories WHERE id = $1 LIMIT 1", [id]);
  if (!curRes.rows[0]) return null;
  const cur = mapCategoryRow(curRes.rows[0]);

  const res = await db.query(
    `UPDATE categories SET
      name = $1,
      short_label = $2,
      subtitle = $3,
      kind = $4,
      thumb_url = $5,
      sort_order = $6,
      is_active = $7
     WHERE id = $8
     RETURNING *`,
    [
      patch.name !== undefined && patch.name.trim() ? patch.name.trim() : cur.name,
      patch.shortLabel !== undefined && patch.shortLabel.trim()
        ? patch.shortLabel.trim()
        : cur.shortLabel,
      patch.subtitle !== undefined ? patch.subtitle.trim() : cur.subtitle,
      patch.kind !== undefined ? patch.kind : cur.kind,
      patch.thumbUrl !== undefined ? patch.thumbUrl.trim() : cur.thumbUrl,
      patch.sortOrder !== undefined ? Number(patch.sortOrder) : cur.sortOrder,
      patch.isActive !== undefined ? Boolean(patch.isActive) : cur.isActive,
      id,
    ]
  );

  await persistSnapshotToDisk(db);
  return res.rows[0] ? mapCategoryRow(res.rows[0]) : null;
}

export async function deleteCategoryRecord(id: string): Promise<{ deleted: boolean; reason?: string }> {
  const db = await getDb();
  const catRes = await db.query("SELECT slug FROM categories WHERE id = $1 LIMIT 1", [id]);
  if (!catRes.rows[0]) return { deleted: false, reason: "Category not found" };
  const slug = String(catRes.rows[0].slug);

  const inUseRes = await db.query(
    "SELECT COUNT(*)::int AS cnt FROM products WHERE category = $1",
    [slug]
  );
  const inUse = Number(inUseRes.rows[0]?.cnt ?? 0);
  if (inUse > 0) {
    return {
      deleted: false,
      reason: `Cannot delete category "${slug}" while ${inUse} product(s) are assigned to it. Reassign those products or hide the category instead.`,
    };
  }

  await db.query("DELETE FROM categories WHERE id = $1", [id]);
  await persistSnapshotToDisk(db);
  return { deleted: true };
}

export async function listAllOrders(): Promise<OrderRecord[]> {
  try {
    const db = await getDb();
    const res = await db.query("SELECT * FROM orders ORDER BY created_at DESC LIMIT 200");
    return res.rows.map(mapOrderRow);
  } catch (err) {
    console.warn("Could not load orders:", err);
    return [];
  }
}

export async function updateOrderStatusRecord(
  orderRef: string,
  paymentStatus: PaymentStatus
): Promise<OrderRecord | null> {
  const db = await getDb();
  const res = await db.query(
    `UPDATE orders
     SET payment_status = $1,
         verified_at = CASE WHEN $1 = 'paid' THEN COALESCE(verified_at, NOW()) ELSE verified_at END
     WHERE UPPER(order_ref) = UPPER($2)
     RETURNING *`,
    [paymentStatus, orderRef.trim()]
  );
  await persistSnapshotToDisk(db);
  return res.rows[0] ? mapOrderRow(res.rows[0]) : null;
}

// ================= STOREFRONT ORDER & WEBHOOK HELPERS =================

export async function createOrderRecord(order: Omit<OrderRecord, "createdAt">): Promise<OrderRecord> {
  const db = await getDb();
  const res = await db.query(
    `INSERT INTO orders
      (id, order_ref, customer_name, customer_phone, momo_phone, delivery_zone_id, delivery_zone_name,
       delivery_address, subtotal_ugx, delivery_fee_ugx, discount_ugx, total_ugx,
       payment_method, payment_gateway, payment_status, gateway_reference, gift_note, items_json)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::jsonb)
     RETURNING *`,
    [
      order.id,
      order.orderRef,
      order.customerName,
      order.customerPhone,
      order.momoPhone ?? null,
      order.deliveryZoneId,
      order.deliveryZoneName,
      order.deliveryAddress,
      order.subtotalUgx,
      order.deliveryFeeUgx,
      order.discountUgx,
      order.totalUgx,
      order.paymentMethod,
      order.paymentGateway,
      order.paymentStatus,
      order.gatewayReference ?? null,
      order.giftNote ?? null,
      JSON.stringify(order.items),
    ]
  );

  await persistSnapshotToDisk(db);
  return mapOrderRow(res.rows[0]);
}

export async function getOrderByRef(orderRef: string): Promise<OrderRecord | null> {
  const db = await getDb();
  const res = await db.query(
    "SELECT * FROM orders WHERE UPPER(order_ref) = UPPER($1) LIMIT 1",
    [orderRef.trim()]
  );
  if (!res.rows[0]) return null;
  return mapOrderRow(res.rows[0]);
}

export async function markOrderPaymentVerified(params: {
  orderRef: string;
  gateway: PaymentGateway;
  gatewayTxId: string;
  amountUgx: number;
  currency: string;
  signatureValid: boolean;
  status: PaymentStatus;
  rawPayload: unknown;
}): Promise<{ updated: boolean; order: OrderRecord | null; idempotentDuplicate?: boolean }> {
  const db = await getDb();

  const existingEvt = await db.query(
    "SELECT id FROM payment_events WHERE gateway_tx_id = $1 LIMIT 1",
    [params.gatewayTxId]
  );
  if (existingEvt.rows[0]) {
    const existingOrder = await getOrderByRef(params.orderRef);
    return { updated: false, order: existingOrder, idempotentDuplicate: true };
  }

  await db.query(
    `INSERT INTO payment_events
      (id, order_ref, gateway, event_type, gateway_tx_id, amount_ugx, currency, signature_valid, raw_payload)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`,
    [
      `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      params.orderRef,
      params.gateway,
      params.status === "paid" ? "charge.completed" : "charge.failed",
      params.gatewayTxId,
      params.amountUgx,
      params.currency,
      params.signatureValid,
      JSON.stringify(params.rawPayload ?? {}),
    ]
  );

  const existingOrder = await getOrderByRef(params.orderRef);
  if (!existingOrder) {
    await persistSnapshotToDisk(db);
    return { updated: false, order: null };
  }

  const amountMatches =
    params.currency.toUpperCase() === "UGX" && params.amountUgx >= existingOrder.totalUgx;
  const nextStatus: PaymentStatus =
    params.status === "paid" && params.signatureValid && amountMatches ? "paid" : "failed";

  const upd = await db.query(
    `UPDATE orders
     SET payment_status = $1,
         gateway_reference = $2,
         verified_at = CASE WHEN $1 = 'paid' THEN NOW() ELSE verified_at END
     WHERE order_ref = $3
     RETURNING *`,
    [nextStatus, params.gatewayTxId, existingOrder.orderRef]
  );

  await persistSnapshotToDisk(db);
  return {
    updated: true,
    order: upd.rows[0] ? mapOrderRow(upd.rows[0]) : existingOrder,
  };
}

// ================= USER ACCOUNTS, DUAL OTP CHALLENGES & PERSONAL PREFERENCES =================

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  preferredZoneId: "zone-kla-central",
  defaultAddress: "",
  preferredPaymentMethod: "mtn_momo",
  favoriteCategories: [],
  interiorStyle: "modern-luxury",
  whatsappUpdates: true,
  emailUpdates: true,
  savedProductIds: [],
};

function parseUserPreferences(raw: unknown): UserPreferences {
  let obj: Record<string, unknown> = {};
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      obj = {};
    }
  } else if (raw && typeof raw === "object") {
    obj = raw as Record<string, unknown>;
  }

  return {
    preferredZoneId:
      typeof obj.preferredZoneId === "string" && obj.preferredZoneId
        ? obj.preferredZoneId
        : DEFAULT_USER_PREFERENCES.preferredZoneId,
    defaultAddress: typeof obj.defaultAddress === "string" ? obj.defaultAddress : "",
    preferredPaymentMethod:
      obj.preferredPaymentMethod === "mtn_momo" ||
      obj.preferredPaymentMethod === "airtel_money" ||
      obj.preferredPaymentMethod === "card" ||
      obj.preferredPaymentMethod === "cod"
        ? obj.preferredPaymentMethod
        : "mtn_momo",
    favoriteCategories: Array.isArray(obj.favoriteCategories)
      ? obj.favoriteCategories.map(String)
      : [],
    interiorStyle:
      obj.interiorStyle === "modern-luxury" ||
      obj.interiorStyle === "kids-nursery" ||
      obj.interiorStyle === "natural-wood-brick" ||
      obj.interiorStyle === "outdoor-turf"
        ? obj.interiorStyle
        : "modern-luxury",
    whatsappUpdates:
      typeof obj.whatsappUpdates === "boolean" ? obj.whatsappUpdates : true,
    emailUpdates: typeof obj.emailUpdates === "boolean" ? obj.emailUpdates : true,
    savedProductIds: Array.isArray(obj.savedProductIds)
      ? obj.savedProductIds.map(String)
      : [],
  };
}

function mapUserRow(r: QueryResultRow): UserAccount & { passwordHash: string | null } {
  return {
    id: String(r.id),
    name: String(r.name),
    email: String(r.email),
    phone: r.phone ? String(r.phone) : "",
    role: (r.role === "admin" ? "admin" : "customer") as UserRole,
    authProvider: (
      r.auth_provider === "google" || r.auth_provider === "admin"
        ? r.auth_provider
        : "credentials"
    ) as AuthProvider,
    emailVerified: Boolean(r.email_verified),
    phoneVerified: Boolean(r.phone_verified),
    avatarUrl: r.avatar_url ? String(r.avatar_url) : undefined,
    preferences: parseUserPreferences(r.preferences),
    createdAt: r.created_at ? new Date(String(r.created_at)).toISOString() : new Date().toISOString(),
    passwordHash: r.password_hash ? String(r.password_hash) : null,
  };
}

export function stripPasswordHash(
  u: UserAccount & { passwordHash?: string | null }
): UserAccount {
  const { passwordHash: _unused, ...clean } = u;
  void _unused;
  return clean;
}

export async function findUserById(id: string): Promise<UserAccount | null> {
  try {
    const db = await getDb();
    const res = await db.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [id]);
    if (!res.rows[0]) return null;
    return stripPasswordHash(mapUserRow(res.rows[0]));
  } catch {
    return null;
  }
}

export async function findUserWithHashByIdentifier(
  emailLower: string,
  normalizedPhone: string
): Promise<(UserAccount & { passwordHash: string | null }) | null> {
  const db = await getDb();
  const res = await db.query(
    `SELECT * FROM users
     WHERE LOWER(email) = $1
        OR ($2 <> '' AND phone = $2)
     LIMIT 1`,
    [emailLower, normalizedPhone]
  );
  if (!res.rows[0]) return null;
  return mapUserRow(res.rows[0]);
}

export async function checkEmailOrPhoneTaken(
  emailLower: string,
  normalizedPhone: string
): Promise<{ emailTaken: boolean; phoneTaken: boolean }> {
  const db = await getDb();
  const [eRes, pRes] = await Promise.all([
    db.query("SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1", [emailLower]),
    normalizedPhone
      ? db.query("SELECT id FROM users WHERE phone = $1 LIMIT 1", [normalizedPhone])
      : Promise.resolve({ rows: [] as QueryResultRow[] }),
  ]);
  return {
    emailTaken: Boolean(eRes.rows[0]),
    phoneTaken: Boolean(pRes.rows[0]),
  };
}

export async function createVerificationChallengeRecord(params: {
  emailLower: string;
  normalizedPhone: string;
  emailCodeHash: string;
  phoneCodeHash: string;
  ttlMinutes?: number;
}): Promise<{ id: string; expiresAt: string }> {
  const db = await getDb();
  // Clean expired challenges
  await db.query("DELETE FROM verification_challenges WHERE expires_at < NOW()");
  const id = `vfy_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const expiresAt = new Date(
    Date.now() + (params.ttlMinutes ?? 15) * 60_000
  ).toISOString();

  await db.query(
    `INSERT INTO verification_challenges
      (id, email, phone, email_code_hash, phone_code_hash, email_verified, phone_verified, attempts, expires_at)
     VALUES ($1,$2,$3,$4,$5,false,false,0,$6::timestamptz)`,
    [
      id,
      params.emailLower,
      params.normalizedPhone,
      params.emailCodeHash,
      params.phoneCodeHash,
      expiresAt,
    ]
  );
  await persistSnapshotToDisk(db);
  return { id, expiresAt };
}

export async function getVerificationChallengeById(id: string): Promise<{
  id: string;
  email: string;
  phone: string;
  emailCodeHash: string;
  phoneCodeHash: string;
  attempts: number;
  expiresAt: string;
} | null> {
  const db = await getDb();
  const res = await db.query(
    "SELECT * FROM verification_challenges WHERE id = $1 LIMIT 1",
    [id]
  );
  if (!res.rows[0]) return null;
  const r = res.rows[0];
  return {
    id: String(r.id),
    email: String(r.email),
    phone: String(r.phone),
    emailCodeHash: String(r.email_code_hash),
    phoneCodeHash: String(r.phone_code_hash),
    attempts: Number(r.attempts ?? 0),
    expiresAt: new Date(String(r.expires_at)).toISOString(),
  };
}

export async function incrementChallengeAttempts(id: string): Promise<void> {
  const db = await getDb();
  await db.query(
    "UPDATE verification_challenges SET attempts = attempts + 1 WHERE id = $1",
    [id]
  );
  await persistSnapshotToDisk(db);
}

export async function consumeVerificationChallenge(id: string): Promise<void> {
  const db = await getDb();
  await db.query("DELETE FROM verification_challenges WHERE id = $1", [id]);
  await persistSnapshotToDisk(db);
}

export async function createCustomerUserRecord(params: {
  name: string;
  emailLower: string;
  normalizedPhone: string | null;
  passwordHash: string | null;
  authProvider: AuthProvider;
  emailVerified: boolean;
  phoneVerified: boolean;
  avatarUrl?: string;
  preferences?: Partial<UserPreferences>;
}): Promise<UserAccount> {
  const db = await getDb();
  const id = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const prefs: UserPreferences = {
    ...DEFAULT_USER_PREFERENCES,
    ...params.preferences,
  };

  const res = await db.query(
    `INSERT INTO users
      (id, name, email, phone, password_hash, role, auth_provider, email_verified, phone_verified, avatar_url, preferences)
     VALUES ($1,$2,$3,$4,$5,'customer',$6,$7,$8,$9,$10::jsonb)
     RETURNING *`,
    [
      id,
      params.name.trim(),
      params.emailLower,
      params.normalizedPhone || null,
      params.passwordHash,
      params.authProvider,
      params.emailVerified,
      params.phoneVerified,
      params.avatarUrl || null,
      JSON.stringify(prefs),
    ]
  );

  await persistSnapshotToDisk(db);
  return stripPasswordHash(mapUserRow(res.rows[0]));
}

export async function upsertGoogleUserRecord(params: {
  emailLower: string;
  name: string;
  avatarUrl?: string;
  normalizedPhone?: string | null;
}): Promise<UserAccount> {
  const db = await getDb();
  const existing = await db.query(
    "SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1",
    [params.emailLower]
  );

  if (existing.rows[0]) {
    const cur = mapUserRow(existing.rows[0]);
    const upd = await db.query(
      `UPDATE users SET
         name = COALESCE(NULLIF($1, ''), name),
         avatar_url = COALESCE($2, avatar_url),
         email_verified = true
       WHERE id = $3
       RETURNING *`,
      [params.name.trim(), params.avatarUrl || null, cur.id]
    );
    await persistSnapshotToDisk(db);
    return stripPasswordHash(mapUserRow(upd.rows[0]));
  }

  return createCustomerUserRecord({
    name: params.name.trim() || params.emailLower.split("@")[0],
    emailLower: params.emailLower,
    normalizedPhone: params.normalizedPhone || null,
    passwordHash: null,
    authProvider: "google",
    emailVerified: true,
    phoneVerified: false,
    avatarUrl: params.avatarUrl,
  });
}

export async function updateUserAccountRecord(
  userId: string,
  patch: {
    name?: string;
    phone?: string;
    phoneVerified?: boolean;
    preferences?: Partial<UserPreferences>;
  }
): Promise<UserAccount | null> {
  const db = await getDb();
  const curRes = await db.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [userId]);
  if (!curRes.rows[0]) return null;
  const cur = mapUserRow(curRes.rows[0]);

  const nextPrefs: UserPreferences = {
    ...cur.preferences,
    ...(patch.preferences || {}),
  };

  let nextPhone: string | null = cur.phone || null;
  if (patch.phone !== undefined) {
    const trimmed = patch.phone.trim();
    if (trimmed && trimmed !== cur.phone) {
      const collision = await db.query(
        "SELECT id FROM users WHERE phone = $1 AND id <> $2 LIMIT 1",
        [trimmed, userId]
      );
      if (collision.rows[0]) {
        throw new Error("That phone number is already linked to another account.");
      }
      nextPhone = trimmed;
    } else if (!trimmed) {
      nextPhone = null;
    }
  }

  const res = await db.query(
    `UPDATE users SET
       name = $1,
       phone = $2,
       phone_verified = $3,
       preferences = $4::jsonb
     WHERE id = $5
     RETURNING *`,
    [
      patch.name?.trim() ? patch.name.trim() : cur.name,
      nextPhone,
      patch.phoneVerified !== undefined ? patch.phoneVerified : cur.phoneVerified,
      JSON.stringify(nextPrefs),
      userId,
    ]
  );

  await persistSnapshotToDisk(db);
  return res.rows[0] ? stripPasswordHash(mapUserRow(res.rows[0])) : null;
}

export async function listOrdersForUser(phone?: string): Promise<OrderRecord[]> {
  if (!phone) return [];
  try {
    const db = await getDb();
    const digits = phone.replace(/\D/g, "").slice(-9);
    if (!digits) return [];
    const res = await db.query(
      `SELECT * FROM orders
       WHERE REGEXP_REPLACE(customer_phone, '\\D', '', 'g') LIKE '%' || $1
       ORDER BY created_at DESC
       LIMIT 25`,
      [digits]
    );
    return res.rows.map(mapOrderRow);
  } catch {
    return [];
  }
}
