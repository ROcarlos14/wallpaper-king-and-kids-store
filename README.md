# Wallpaper King and Kids Store

Production-ready Ugandan e-commerce marketplace & Store Manager CMS for **Wallpaper King and Kids Store** (**French Plaza, Kampala**), built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS v4**, **Sharp**, and **PostgreSQL**.

---

## Highlights

- **High-Density Marketplace Storefront**:
  - Modular Swatch Grid brand identity, pill-curved `#00AAFF` search bar, transparent-cutout category tiles, 2-column mobile-first UGX product grid, and sticky mobile navigation.
  - Pre-loaded with **89 catalog products** across **9 categories** (`3D Luxury Wallpapers`, `Kids' Wallpapers`, `Peel & Stick Panels`, `Grass & Wall Decor`, `Kids' Bikes & Ride-Ons`, `Baby & Kids' Clothing`, `Feeding & Nursery Gear`, `School Bags & Study`, `Toys & Gift Sets`).
- **Interactive Wallpaper Tools & Custom Gift Builder**:
  - **Wallpaper Roll Calculator** supporting meters (`m`) and feet (`ft`), multi-wall sizing, door/window deductions, pattern repeat alignment, wastage buffer, paste calculation, and 1-tap cart/WhatsApp ordering.
  - **Zoomable Texture Loupe (`1×` → `2.2×` → `3.5×`)** & **Tiled Room Wall Preview**.
  - **Custom Kampala Gift Box Builder** (automatic 15% bundle discount on 3+ items + gift note).
- **Unified Authentication, Dual OTP Verification & Personal Accounts**:
  - Customer registration verifies **both Email OTP and Phone OTP** before creating an account.
  - Sign in via **Email or Phone + Password**, or **Continue with Google** (OAuth 2.0).
  - Personal accounts persist delivery zone, address, preferred payment method, favorite categories, interior style, and saved wishlists to personalize homepage recommendations and pre-fill checkout.
  - **Store Manager Admin Sign-In** directly through the header **Sign in & Register** modal (`admin` / `ADMIN_PASSCODE`, default `admin1234`) redirecting straight to `/admin` for full product, image, category, and order management.
- **Uganda Delivery Tiers, UGX Payments & WhatsApp Ordering**:
  - 5 delivery tiers anchored at **French Plaza, Kampala** (Free Shop Pickup, Kampala Central Boda, Greater Kampala Suburbs, Wakiso/Entebbe, and Upcountry Bus/Courier).
  - **MTN Mobile Money**, **Airtel Money**, **Visa/Mastercard (UGX)**, and **Cash on Delivery** with signed **Flutterwave v3** (`/api/webhooks/flutterwave`) and **Pesapal v3** (`/api/webhooks/pesapal`) webhook handlers.
  - Itemized **WhatsApp Ordering (`+256 708 272385`)** including Item ID, SKU, direct product link, and photo URL.

---

## Local Development

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`.

- **Zero-Config Local Database**: When `DATABASE_URL` is empty, the app automatically runs an embedded PostgreSQL 16 engine (`@electric-sql/pglite`) with atomic disk snapshots in `.store-data/store-snapshot.json` and seeds the schema (`src/lib/schema.sql`) + catalog on first request.
- **Admin Access**: Click **Sign in & Register** in the top-right header and sign in with **`admin`** and **`admin1234`** (or set custom `ADMIN_USERNAME` / `ADMIN_PASSCODE` in `.env.local`).

---

## Production Launch Checklist

### 1. Provision PostgreSQL (`DATABASE_URL`)
Create a managed PostgreSQL database on **Neon**, **Supabase**, **Railway**, or **Render** and copy the connection string:
```env
DATABASE_URL="postgresql://user:password@ep-example.region.aws.neon.tech/neondb?sslmode=require"
```
All tables (`categories`, `products`, `delivery_zones`, `gift_bundles`, `orders`, `payment_events`, `users`, `verification_challenges`) are created and seeded automatically on first boot.

### 2. Configure Production Environment Variables
Set the following environment variables in your hosting dashboard (**Vercel**, **Railway**, **Render**, or VPS `.env`):

| Variable | Required | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | **Yes** | Your live domain (e.g. `https://wallpaperkingug.com`) |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | **Yes** | Store WhatsApp number (`256708272385`) |
| `DATABASE_URL` | **Yes (Prod)** | Managed PostgreSQL connection URI |
| `AUTH_SECRET` | **Yes** | Strong random secret (32+ chars) for HMAC session cookies |
| `ADMIN_USERNAME` | Optional | Defaults to `admin` |
| `ADMIN_PASSCODE` | **Yes** | Strong admin password (replace default `admin1234` before public launch) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional | Google Cloud Console OAuth 2.0 credentials (`${NEXT_PUBLIC_APP_URL}/api/auth/google/callback`) |
| `RESEND_API_KEY` / `EMAIL_FROM` | Optional | Resend API key & verified sender for live customer Email OTPs |
| `AFRICASTALKING_API_KEY` / `AFRICASTALKING_USERNAME` | Optional | Africa's Talking credentials for live Ugandan SMS OTPs |
| `FLUTTERWAVE_PUBLIC_KEY` / `FLUTTERWAVE_SECRET_KEY` / `FLUTTERWAVE_WEBHOOK_SECRET_HASH` | Optional | Live Flutterwave UGX Mobile Money & Card keys |
| `PESAPAL_CONSUMER_KEY` / `PESAPAL_CONSUMER_SECRET` / `PESAPAL_IPN_ID` | Optional | Live Pesapal v3 UGX keys (`PESAPAL_ENV="live"`) |

### 3. Deploy
- **Vercel (Recommended)**:
  1. Import the GitHub repository at `https://vercel.com/new`.
  2. Add the environment variables from `.env.example`.
  3. Click **Deploy** (`npm run build` runs automatically).
- **Railway / Render / Self-Hosted VPS**:
  ```bash
  npm ci
  npm run build
  npm run start
  ```
