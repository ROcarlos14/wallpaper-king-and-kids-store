import { CartItem, DeliveryZone, GiftBundle, PaymentMethod, Product } from "./types";

function formatMerchantWaDigits(raw?: string): string {
  const digits = (raw || "256708272385").replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 10) {
    return `256${digits.slice(1)}`;
  }
  if (digits.length === 9 && digits.startsWith("7")) {
    return `256${digits}`;
  }
  return digits || "256708272385";
}

// +256 708 272385 -> 256708272385 for wa.me international links
export const MERCHANT_WHATSAPP = formatMerchantWaDigits(
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER
);

export const MERCHANT_PHONE_DISPLAY = "+256 708 272385";

export function getStoreBaseUrl(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function toAbsoluteAssetUrl(relativeOrAbs: string, baseUrl = getStoreBaseUrl()): string {
  if (!relativeOrAbs) return baseUrl;
  if (/^https?:\/\//i.test(relativeOrAbs)) return relativeOrAbs;
  return `${baseUrl}${relativeOrAbs.startsWith("/") ? "" : "/"}${relativeOrAbs}`;
}

export function buildProductShareUrl(product: Pick<Product, "id" | "slug">, baseUrl = getStoreBaseUrl()): string {
  return `${baseUrl}/?item=${encodeURIComponent(product.slug || product.id)}`;
}

export function formatUgx(amount: number): string {
  const rounded = Math.round(amount);
  return `UGX ${rounded.toLocaleString("en-US")}`;
}

export function normalizeUgPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("256") && digits.length === 12) return `+${digits}`;
  if (digits.startsWith("0") && digits.length === 10) return `+256${digits.slice(1)}`;
  if (digits.length === 9 && digits.startsWith("7")) return `+256${digits}`;
  return raw.trim();
}

export function detectTelco(phone: string): "MTN" | "AIRTEL" | "OTHER" {
  const norm = normalizeUgPhone(phone).replace(/\D/g, "");
  const prefix = norm.startsWith("256") ? norm.slice(3, 5) : "";
  if (["77", "78", "76", "39"].includes(prefix)) return "MTN";
  if (["70", "75", "74", "20"].includes(prefix)) return "AIRTEL";
  return "OTHER";
}

export function computeDeliveryFee(
  zone: DeliveryZone,
  subtotalUgx: number
): {
  feeUgx: number;
  isFreeUnlocked: boolean;
  amountToFreeUgx: number | null;
} {
  if (zone.feeUgx === 0) {
    return { feeUgx: 0, isFreeUnlocked: true, amountToFreeUgx: null };
  }
  if (zone.freeAboveUgx !== null && subtotalUgx >= zone.freeAboveUgx) {
    return { feeUgx: 0, isFreeUnlocked: true, amountToFreeUgx: 0 };
  }
  const amountToFreeUgx =
    zone.freeAboveUgx !== null ? Math.max(0, zone.freeAboveUgx - subtotalUgx) : null;
  return {
    feeUgx: zone.feeUgx,
    isFreeUnlocked: false,
    amountToFreeUgx,
  };
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  mtn_momo: "MTN Mobile Money (MoMo)",
  airtel_money: "Airtel Money Uganda",
  card: "Visa / Mastercard (UGX)",
  cod: "Cash on Delivery (Inspect & Pay)",
};

export function buildProductWhatsAppUrl(params: {
  product: Product;
  quantity: number;
  zone: DeliveryZone;
  extraNote?: string;
}): string {
  const { product, quantity, zone, extraNote } = params;
  const baseUrl = getStoreBaseUrl();
  const itemLink = buildProductShareUrl(product, baseUrl);
  const photoLink = product.images[0] ? toAbsoluteAssetUrl(product.images[0], baseUrl) : null;
  const lineTotal = product.priceUgx * quantity;
  const { feeUgx } = computeDeliveryFee(zone, lineTotal);
  const grandTotal = lineTotal + feeUgx;

  const lines = [
    `Hello Wallpaper King and Kids Store, I would like to place an order:`,
    ``,
    `*${product.title}*`,
    `Item ID: ${product.id} | SKU: ${product.sku}`,
    `Quantity: ${quantity} ${product.unitLabel}${quantity > 1 ? "s" : ""} × ${formatUgx(product.priceUgx)} = *${formatUgx(lineTotal)}*`,
    extraNote ? `Specifications: ${extraNote}` : null,
    `Item Link: ${itemLink}`,
    photoLink ? `Product Photo: ${photoLink}` : null,
    ``,
    `Delivery Zone: ${zone.name} (${feeUgx === 0 ? "FREE" : formatUgx(feeUgx)})`,
    `Estimated Total: *${formatUgx(grandTotal)}*`,
  ].filter(Boolean);

  return `https://wa.me/${MERCHANT_WHATSAPP}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export function buildBundleWhatsAppUrl(params: {
  bundle: GiftBundle;
  zone: DeliveryZone;
  giftNote?: string;
}): string {
  const { bundle, zone, giftNote } = params;
  const baseUrl = getStoreBaseUrl();
  const bundleLink = `${baseUrl}/?bundle=${encodeURIComponent(bundle.slug || bundle.id)}`;
  const photoLink = bundle.image ? toAbsoluteAssetUrl(bundle.image, baseUrl) : null;
  const { feeUgx } = computeDeliveryFee(zone, bundle.bundlePriceUgx);

  const lines = [
    `Hello Wallpaper King and Kids Store, I would like to order this Gift Bundle:`,
    ``,
    `*${bundle.title}*`,
    `Bundle ID: ${bundle.id}`,
    ...bundle.itemSummary.map((i) => `• ${i}`),
    giftNote ? `Gift Card Note: "${giftNote}"` : null,
    `Bundle Link: ${bundleLink}`,
    photoLink ? `Bundle Photo: ${photoLink}` : null,
    ``,
    `Delivery Zone: ${zone.name} (${feeUgx === 0 ? "FREE" : formatUgx(feeUgx)})`,
    `Estimated Total: *${formatUgx(bundle.bundlePriceUgx + feeUgx)}*`,
  ].filter(Boolean);

  return `https://wa.me/${MERCHANT_WHATSAPP}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export function buildCustomBoxWhatsAppUrl(params: {
  products: Product[];
  zone: DeliveryZone;
  discountUgx: number;
  finalBoxUgx: number;
  giftNote?: string;
}): string {
  const { products, zone, discountUgx, finalBoxUgx, giftNote } = params;
  const baseUrl = getStoreBaseUrl();
  const { feeUgx } = computeDeliveryFee(zone, finalBoxUgx);

  const itemLines = products.map(
    (p, idx) =>
      `${idx + 1}. *${p.title}* (ID: ${p.id} | SKU: ${p.sku}) — ${formatUgx(p.priceUgx)}\n   Link: ${buildProductShareUrl(p, baseUrl)}`
  );

  const lines = [
    `Hello Wallpaper King and Kids Store, I would like to order a Custom Gift Box (${products.length} items):`,
    ``,
    ...itemLines,
    ``,
    discountUgx > 0 ? `15% Custom Box Discount: -${formatUgx(discountUgx)}` : null,
    giftNote ? `Gift Card Note: "${giftNote}"` : null,
    `Delivery Zone: ${zone.name} (${feeUgx === 0 ? "FREE" : formatUgx(feeUgx)})`,
    `Estimated Total: *${formatUgx(finalBoxUgx + feeUgx)}*`,
  ].filter(Boolean);

  return `https://wa.me/${MERCHANT_WHATSAPP}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export function buildCartWhatsAppUrl(params: {
  items: CartItem[];
  zone: DeliveryZone;
  subtotalUgx: number;
  discountUgx: number;
  deliveryFeeUgx: number;
  totalUgx: number;
  customerName?: string;
  deliveryAddress?: string;
  paymentMethod?: PaymentMethod;
  orderRef?: string;
  giftNote?: string;
}): string {
  const baseUrl = getStoreBaseUrl();

  const itemLines = params.items.map((item, idx) => {
    const itemUrl = item.isBundle
      ? `${baseUrl}/#bundles-section`
      : `${baseUrl}/?item=${encodeURIComponent(item.productId)}`;
    const photoUrl = item.image ? toAbsoluteAssetUrl(item.image, baseUrl) : null;
    return [
      `${idx + 1}. *${item.title}* (ID: ${item.productId} | SKU: ${item.sku})`,
      `   Qty: ${item.quantity} ${item.unitLabel}${item.quantity > 1 ? "s" : ""} = ${formatUgx(
        item.unitPriceUgx * item.quantity
      )}${item.metaNote ? ` [${item.metaNote}]` : ""}`,
      `   Item Link: ${itemUrl}`,
      photoUrl ? `   Photo: ${photoUrl}` : null,
    ]
      .filter(Boolean)
      .join("\n");
  });

  const lines = [
    `Hello Wallpaper King and Kids Store, here is my order${params.orderRef ? ` (*Ref: ${params.orderRef}*)` : ""}:`,
    ``,
    ...itemLines,
    ``,
    `Subtotal: ${formatUgx(params.subtotalUgx)}`,
    params.discountUgx > 0 ? `Bundle Savings: -${formatUgx(params.discountUgx)}` : null,
    `Delivery (${params.zone.name}): ${params.deliveryFeeUgx === 0 ? "FREE" : formatUgx(params.deliveryFeeUgx)}`,
    `*TOTAL: ${formatUgx(params.totalUgx)}*`,
    ``,
    params.customerName ? `Customer: ${params.customerName}` : null,
    params.deliveryAddress ? `Address / Landmark: ${params.deliveryAddress}` : null,
    params.paymentMethod ? `Payment Method: ${PAYMENT_METHOD_LABELS[params.paymentMethod]}` : null,
    params.giftNote ? `Gift Note: "${params.giftNote}"` : null,
  ].filter(Boolean);

  return `https://wa.me/${MERCHANT_WHATSAPP}?text=${encodeURIComponent(lines.join("\n"))}`;
}
