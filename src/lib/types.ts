export type ProductKind = "accessory" | "wallpaper";

export type AgeGroup = "0-12m" | "1-3y" | "4-6y" | "7-9y" | "10-12y";

// Dynamic string slug so admin-created categories work seamlessly alongside built-in categories
export type CategorySlug = string;

export interface CategoryRecord {
  id: string;
  slug: CategorySlug;
  name: string;
  shortLabel: string;
  subtitle: string;
  kind: ProductKind;
  thumbUrl: string;
  sortOrder: number;
  isActive: boolean;
}

export interface WallpaperSpecs {
  rollWidthM: number;       // e.g. 0.53, 0.60, 0.70, 1.06, 2.0
  rollLengthM: number;      // e.g. 0.77, 5, 10, 15.6
  patternRepeatCm: number;  // 0 for free match, 26.5, 53, 64
  application: "peel-and-stick" | "paste-the-wall";
  washability: "Washable" | "Scrubbable Waterproof" | "Extra-Washable";
  finish: string;           // e.g. "Matte Non-Woven", "3D Soft PE Foam"
  roomPalette: string[];    // Hex swatches for room preview inspector
}

export interface Product {
  id: string;
  slug: string;
  sku: string;
  title: string;
  subtitle: string;
  description: string;
  kind: ProductKind;
  category: CategorySlug;
  ageGroups: AgeGroup[];
  priceUgx: number;
  compareAtUgx: number | null;
  unitLabel: string; // "piece", "set", "pack", "roll", "sheet", "m²"
  stockQty: number;
  locationTag: string; // e.g. "Kampala • Acacia Mall Pickup / Boda"
  postedAgo: string;   // Avito style timestamp e.g. "Today, 11:20"
  rating: number;
  reviewCount: number;
  badges: string[];
  images: string[];
  compressedKb: number;
  originalKb: number;
  wallpaperSpecs: WallpaperSpecs | null;
  isFeatured: boolean;
}

export interface GiftBundle {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  ageRangeLabel: string;
  productIds: string[];
  itemSummary: string[];
  bundlePriceUgx: number;
  regularPriceUgx: number;
  savingsUgx: number;
  includesGiftBox: boolean;
  image: string;
  badge: string;
}

export type DeliveryTier = "pickup" | "kampala_central" | "kampala_greater" | "wakiso_metro" | "upcountry";

export interface DeliveryZone {
  id: string;
  tier: DeliveryTier;
  name: string;
  areas: string;
  feeUgx: number;
  freeAboveUgx: number | null;
  etaLabel: string;
  transportMode: string;
  codAllowed: boolean;
  codNote: string;
}

export type PaymentMethod = "mtn_momo" | "airtel_money" | "card" | "cod";
export type PaymentGateway = "flutterwave" | "pesapal" | "manual_cod";
export type PaymentStatus = "pending" | "awaiting_webhook" | "paid" | "cod_confirmed" | "failed";

export interface CartItem {
  id: string; // unique cart line id
  productId: string;
  title: string;
  sku: string;
  kind: ProductKind;
  unitPriceUgx: number;
  quantity: number;
  unitLabel: string;
  image: string;
  metaNote?: string;
  isBundle?: boolean;
}

export interface OrderRecord {
  id: string;
  orderRef: string;
  customerName: string;
  customerPhone: string;
  momoPhone?: string;
  deliveryZoneId: string;
  deliveryZoneName: string;
  deliveryAddress: string;
  subtotalUgx: number;
  deliveryFeeUgx: number;
  discountUgx: number;
  totalUgx: number;
  paymentMethod: PaymentMethod;
  paymentGateway: PaymentGateway;
  paymentStatus: PaymentStatus;
  gatewayReference?: string;
  giftNote?: string;
  items: CartItem[];
  createdAt: string;
  verifiedAt?: string;
}

export type UserRole = "customer" | "admin";
export type AuthProvider = "credentials" | "google" | "admin";
export type InteriorStylePreference =
  | "modern-luxury"
  | "kids-nursery"
  | "natural-wood-brick"
  | "outdoor-turf";

export interface UserPreferences {
  preferredZoneId: string;
  defaultAddress: string;
  preferredPaymentMethod: PaymentMethod;
  favoriteCategories: CategorySlug[];
  interiorStyle: InteriorStylePreference;
  whatsappUpdates: boolean;
  emailUpdates: boolean;
  savedProductIds: string[];
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  authProvider: AuthProvider;
  emailVerified: boolean;
  phoneVerified: boolean;
  avatarUrl?: string;
  preferences: UserPreferences;
  createdAt: string;
}
