import { Schema } from "mongoose";
import config from "../config/index.js";

const tenantSchema = new Schema({
  name: { type: String, required: true },
  slug: { type: String, required: true, unique: true, lowercase: true }, // Unique slug for subdomain
  email: { type: String, required: true },
  // Owner/account contact phone captured at signup, stored in E.164
  // (e.g. "+249912345678") with the ISO-3166 alpha-2 country it was entered
  // for. Distinct from `settings.contact.phone`, which is the STORE's public
  // contact number shown on the storefront.
  phone: { type: String, default: null, trim: true },
  phoneCountry: { type: String, default: null, uppercase: true, trim: true },

  // Domain Configuration
  domains: {
    // Subdomain (e.g., mystore.matjar.to)
    subdomain: {
      name: { type: String, required: true, unique: true, lowercase: true }, // e.g., "mystore"
      fullDomain: { type: String }, // Auto-generated: mystore.matjar.to
      isActive: { type: Boolean, default: true },
    },

    // Custom Domain (e.g., mystore.com) - Only for Pro/Enterprise plans
    customDomain: {
      name: { type: String, sparse: true, unique: true, lowercase: true }, // e.g., "mystore.com"
      isVerified: { type: Boolean, default: false },
      verificationCode: { type: String },
      verificationMethod: {
        type: String,
        enum: ["dns", "cname", "txt"],
      },
      verifiedAt: { type: Date },
      sslEnabled: { type: Boolean, default: false },
      sslIssuedAt: { type: Date },
    },

    // Primary domain (which one to use)
    primaryDomain: {
      type: String,
      enum: ["subdomain", "custom"],
      default: "subdomain",
    },
  },

  // Legacy domain field (for backward compatibility)
  domain: { type: String }, // Will be deprecated

  // Subscription & Billing
  //
  // References a SubscriptionPlan catalog row by its `key` slug. Kept as
  // a free lowercase string (not an enum) so platform operators can
  // create/rename plans in the catalog without a schema migration. The
  // plan-change endpoint validates the key against the catalog on write.
  subscriptionPlan: {
    type: String,
    lowercase: true,
    trim: true,
    default: "trial",
  },
  subscriptionStatus: {
    type: String,
    enum: ["active", "inactive", "cancelled", "suspended"],
    default: "active",
  },
  subscriptionStartDate: { type: Date, default: Date.now },
  subscriptionEndDate: Date,
  // Platform billing summary (services/platform/billing). `trialUsedAt` is
  // stamped the first time a trial is granted and never cleared, so a
  // tenant can never restart a free trial by switching plans (M3).
  billing: {
    trialUsedAt: { type: Date, default: null },
    // trialUsedAt + the plan's trialDays at the time it was granted. The
    // resolver reads ONLY this stored value to decide inTrial (N5).
    trialEndsAt: { type: Date, default: null },
  },

  // Access-program memberships (program keys). Programs carry feature and
  // limit overrides that apply between the plan and tenant layers — see
  // services/featureFlags.js resolveTenantFeatures / services/platform/usage.js.
  accessPrograms: { type: [String], default: [] },

  // Operator-set explicit limit overrides (last rung of the limits ladder:
  // plan → program → tenant). `null` = not overridden. `limits` below is the
  // legacy field kept for older readers; never mutate it for overrides.
  limitOverrides: {
    maxProducts: { type: Number, default: null },
    maxStaff: { type: Number, default: null },
    maxOrdersPerMonth: { type: Number, default: null },
    maxStorageMB: { type: Number, default: null },
  },
  limitOverridesReason: { type: String, default: null },

  // Limits
  limits: {
    maxProducts: { type: Number, default: 100 },
    maxOrders: { type: Number, default: 1000 },
    maxUsers: { type: Number, default: 5 },
    maxStorageGB: { type: Number, default: 1 },
  },

  // Usage tracking
  usage: {
    products: { type: Number, default: 0 },
    orders: { type: Number, default: 0 },
    users: { type: Number, default: 0 },
    storageGB: { type: Number, default: 0 },
  },

  // Store settings
  settings: {
    currency: { type: String, default: "SDG" },
    timezone: { type: String, default: "Africa/Khartoum" },
    // Store language: the storefront opens in it. Arabic unless the merchant
    // chose English (services/tenant.js DEFAULT_STORE_LANGUAGE).
    language: { type: String, default: "ar" },
    taxIncluded: { type: Boolean, default: false },
    activeTheme: { type: String, default: null }, // Theme slug
    // What the store sells, picked at signup: a theme category key
    // (services/themeCategories.js; legacy ids in config/storeNiches.js). Picks
    // the theme's per-niche starting homepage at store creation (PBI 10).
    // null for stores created before it was recorded or without a pick.
    niche: { type: String, default: null },
    storeName: { type: String, default: null },
    storeDescription: { type: String, default: null },
    logo: { type: String, default: null },
    favicon: { type: String, default: null },
    // Store contact / company info — shown in the storefront footer and on the
    // policy pages. Plain strings (address may contain newlines).
    contact: {
      email: { type: String, default: null },
      phone: { type: String, default: null },
      address: { type: String, default: null },
    },
    // Store social pages, rendered as footer links by every theme. Written
    // only through utils/socialLinks.js (https-only, per-platform host
    // allowlist). No defaults on purpose: absent keys stay absent so themes
    // never receive empty entries.
    socialLinks: {
      facebook: { type: String },
      instagram: { type: String },
      tiktok: { type: String },
      telegram: { type: String },
      x: { type: String },
    },
    // Brand kit (PBI 10) — facts about the business the merchant fills in
    // once, independent of the active theme, so switching theme keeps them.
    // Written only through services/storeProfile.js (utils/brandKit.js rules:
    // https/"/uploads/" images, "#rrggbb" colour, E.164 WhatsApp). Bilingual
    // text is `{ ar, en }` with Arabic primary and English optional. No
    // defaults on purpose: absent stays absent so themes can tell "not set".
    brand: {
      tagline: { ar: { type: String }, en: { type: String } },
      coverImage: { type: String },
      color: { type: String },
      whatsapp: { type: String },
      city: { ar: { type: String }, en: { type: String } },
      hours: { ar: { type: String }, en: { type: String } },
    },
    // Store policies. Each has a merchant-authored title + a rich-text (HTML)
    // body, surfaced in the storefront footer, on dedicated policy pages, and
    // in checkout. Bodies are sanitised on write (controllers/settings.js).
    // Generated policies (PBI 10-11) also keep a copy per storefront
    // language in `translations` (title + body); the storefront shows the
    // shopper's language while the generated text is untouched, and the
    // merchant's own edited body (title/body) in every language after.
    policies: {
      privacy: { title: { type: String, default: null }, body: { type: String, default: null } },
      returns: { title: { type: String, default: null }, body: { type: String, default: null }, translations: { type: Schema.Types.Mixed, default: undefined } },
      delivery: { title: { type: String, default: null }, body: { type: String, default: null }, translations: { type: Schema.Types.Mixed, default: undefined } },
      cod: { title: { type: String, default: null }, body: { type: String, default: null }, translations: { type: Schema.Types.Mixed, default: undefined } },
    },
    // Answers behind the generated delivery / returns / payment policies
    // (PBI 10-11, services/storePages.js), kept so the text can be rebuilt.
    // `generatedHash.<key>` fingerprints the body we wrote: when the stored
    // body no longer matches, the merchant edited it and we ask before
    // overwriting. Also drives the storefront trust badges. No defaults:
    // absent means the merchant never used the questions.
    // `deliveryAreas` is shared with signup v2 (PBI 10-16), which collects
    // the free-text delivery areas first; the policies questionnaire
    // prefills from it and writes it back.
    policyAnswers: {
      deliveryAreas: { ar: { type: String }, en: { type: String } },
      delivery: {
        fee: { ar: { type: String }, en: { type: String } },
        time: { ar: { type: String }, en: { type: String } },
      },
      returns: {
        accepted: { type: Boolean },
        days: { type: Number },
        conditions: { ar: { type: String }, en: { type: String } },
      },
      language: { type: String },
      generatedAt: { type: Date },
      generatedHash: {
        delivery: { type: String },
        returns: { type: String },
        cod: { type: String },
      },
    },
    // Pages the storefront builds from store data instead of Page content
    // (PBI 10-10). `contact: true` renders /contact and /pages/contact from
    // the brand kit. No default: absent keeps the page as it is today.
    generatedPages: {
      contact: { type: Boolean },
    },
    // Stable per-store secret for the owner draft-preview link.
    previewToken: { type: String, default: null },
    shipping: {
      type: { type: String, enum: ["flat", "weight", "zone", "free"], default: "flat" },
      rate: { type: Number, default: 0 },
      freeShippingThreshold: { type: Number, default: null },
      baseRate: { type: Number, default: 0 },
      perKgRate: { type: Number, default: 0 },
      zones: [{
        name: String,
        countries: [String],
        // The currency the zone's prices are written in: the currency
        // customers there pay in (their market's), else the pricing currency
        // (null). Converted to the pricing currency at checkout.
        currency: { type: String, default: null, uppercase: true, trim: true },
        rates: [{
          name: String,
          price: Number,
          minWeight: Number,
          maxWeight: Number,
          estimatedDays: String,
        }],
      }],
    },
    // Markets — Shopify-style geographic groupings. Each market binds a set
    // of countries to a presentment currency, language, and optional price
    // adjustment. The storefront resolves a customer's market by their
    // shipping country and the checkout uses the market's currency for the
    // presentment total. The base currency in `currencies.base` is what the
    // store actually charges and reports against; the presentment currency
    // is purely for display + receipt clarity.
    markets: [
      {
        code: { type: String, required: true, lowercase: true, trim: true },
        name: { type: String, required: true, trim: true },
        countries: { type: [String], default: [] },
        currency: { type: String, required: true, uppercase: true, trim: true },
        language: { type: String, default: "en", lowercase: true, trim: true },
        // Pct in decimal form: 0.10 → +10%, -0.05 → -5%. Applied to the
        // base-currency subtotal BEFORE conversion so the merchant can
        // dial in regional pricing without juggling FX rounding.
        priceAdjustmentPct: { type: Number, default: 0 },
        // How the merchant prices this market: "convert" (pricing-currency
        // prices × the currency's rate) or "fixed" (their own price per
        // product, the converted price where none is set yet).
        pricing: { type: String, enum: ["convert", "fixed"], default: "convert" },
        // How converted prices are rounded up (services/regionalPricing.js
        // ROUNDING_RULES): "none", a step ("1", "5", … "1000") or "0.99".
        rounding: { type: String, default: "none" },
        // Payment method codes offered in this region; empty = all.
        paymentMethods: { type: [String], default: [] },
        enabled: { type: Boolean, default: true },
        // Exactly one market may be flagged default; the controller
        // enforces this on write. Used as the fallback when a customer's
        // country isn't in any explicit market.
        isDefault: { type: Boolean, default: false },
      },
    ],
    currencies: {
      // The currency the store actually charges in. Quotes/orders are
      // recorded in base; presentment is computed at quote time using the
      // FX rate from `rates`. Defaults to settings.currency for back-compat
      // — the controller seeds it from settings.currency on first write.
      base: { type: String, default: "SDG", uppercase: true, trim: true },
      // Map of currency-code → multiplier vs base. e.g. when base=USD,
      // rates = { EUR: 0.92, GBP: 0.79 } means 1 USD = 0.92 EUR.
      // Mixed because the dashboard set varies per merchant.
      rates: { type: Schema.Types.Mixed, default: {} },
      // ISO timestamp of the last manual or automated FX refresh — surfaces
      // staleness warnings in the dashboard. Server-managed.
      ratesUpdatedAt: { type: Date, default: null },
      // The website currency: what visitors see prices in and pay in,
      // converted from `base` (the currency product prices are entered in)
      // with `rates`. Null = the same as `base`. Must be `base` or a code in
      // `rates`. Orders keep `base` amounts plus the presentment in this one.
      display: { type: String, default: null, uppercase: true, trim: true },
      // Let visitors switch between `display`, `base` and the other rated
      // currencies (language menu). Off = everyone sees `display` only.
      showSwitcher: { type: Boolean, default: false },
      // Rounding of prices converted to the website currency (see markets[].rounding).
      rounding: { type: String, default: "none" },
      // Currencies whose rate follows the platform's exchange rates plus a
      // margin (0.02 = 2% above). Their entry in `rates` is recomputed on
      // save and whenever the platform updates its rates.
      auto: [
        {
          code: { type: String, required: true, uppercase: true, trim: true },
          margin: { type: Number, default: 0 },
          _id: false,
        },
      ],
    },
    // Order status notifications — per-status email templates the merchant
     // can enable/disable and customise. When a status transition occurs,
     // the order notification service renders the matching template (if
     // enabled) and sends it to the customer's email. Templates support
     // {{customerName}}, {{orderNumber}}, {{status}}, {{total}},
     // {{trackingNumber}}, {{storeName}} via {{var}} substitution.
     //
     // Defaults live in `services/orderNotifications.js` so a brand-new
     // store sends sensible emails out of the box without forcing the
     // merchant to author six templates before their first order.
    notifications: {
      fromName: { type: String, default: null },
      fromEmail: { type: String, default: null },
      templates: {
        Pending:    { enabled: { type: Boolean, default: true }, subject: { type: String, default: null }, body: { type: String, default: null } },
        Processing: { enabled: { type: Boolean, default: true }, subject: { type: String, default: null }, body: { type: String, default: null } },
        Shipped:    { enabled: { type: Boolean, default: true }, subject: { type: String, default: null }, body: { type: String, default: null } },
        Delivered:  { enabled: { type: Boolean, default: true }, subject: { type: String, default: null }, body: { type: String, default: null } },
        Cancelled:  { enabled: { type: Boolean, default: true }, subject: { type: String, default: null }, body: { type: String, default: null } },
        Refunded:   { enabled: { type: Boolean, default: true }, subject: { type: String, default: null }, body: { type: String, default: null } },
      },
    },
    giftCards: {
      enabled: { type: Boolean, default: true },
    },
    tax: {
      enabled: { type: Boolean, default: false },
      // When true, line prices already contain tax — the calculator
      // backs out the included portion for the receipt instead of
      // adding it on top of the subtotal. Aliased to `pricesIncludeTax`
      // for clarity in newer API surfaces.
      includeInPrice: { type: Boolean, default: false },
      // Apply tax to shipping cost as well as line items. Required by
      // many EU/UK jurisdictions; opt-in because US merchants typically
      // don't tax shipping.
      taxShipping: { type: Boolean, default: false },
      rates: [
        {
          country: { type: String, default: "default" },
          state: { type: String, default: "*" },
          rate: { type: Number, default: 0 },
          name: String,
          // Optional product tax class this rate applies to. `null` or
          // missing means the rate applies to ALL products in the
          // jurisdiction. A class-specific rate (e.g. "food", "books")
          // wins over the generic rate when both match.
          productClass: { type: String, default: null },
        },
      ],
    },
  },

  // Theme Customization (per-tenant overrides)
  themeCustomization: {
    themeId: { type: Schema.Types.ObjectId, ref: "Theme", default: null },
    isDraft: { type: Boolean, default: false }, // True if changes not yet published

    // Setting Overrides (override theme defaults)
    // Mixed types so themes can register arbitrary color/typography/layout tokens
    // without being constrained by the schema.
    settings: {
      colors: { type: Schema.Types.Mixed, default: {} },
      typography: { type: Schema.Types.Mixed, default: {} },
      layout: { type: Schema.Types.Mixed, default: {} },
      // Manifest-level global settings (Shopify-style theme.settings).
      // Each theme declares its own shape in manifest.settings[] — e.g.
      // "show_announcement_bar" (checkbox), "announcement_text" (text),
      // "brand_accent" (color). Values here are strictly validated
      // against that manifest on every write and on publish; unknown
      // keys and out-of-range values fail loudly instead of being
      // silently stripped. Mixed is the right type for the bag itself
      // because different themes declare different keys.
      theme: { type: Schema.Types.Mixed, default: {} },
    },

    // Section Configuration (control visibility and order)
    // Section settings/elements use Mixed because each theme/section type
    // declares its own arbitrary settings schema in its manifest.
    //
    // DEPRECATED (audit 1.3): `sections` (flat array) was the legacy
    // duplicate of the Home ("index") template sections. Migration 006
    // folded its data into `sectionsByTemplate.index`, which is now the
    // ONLY canonical store — no code path writes this field any more
    // (install/uninstall/reset actively $unset it). The definition is
    // kept for one release so pre-migration documents still validate;
    // a follow-up migration removes it entirely.
    sections: [
      {
        id: { type: String, required: true }, // Unique ID e.g., "hero-1", "featured-products-2"
        type: { type: String, required: true }, // Section type (hero, featured-products, categories, etc.)
        enabled: { type: Boolean, default: true },
        order: { type: Number, required: true },
        layout: { type: String, default: "full-width" },
        settings: { type: Schema.Types.Mixed, default: {} },
        elements: { type: [Schema.Types.Mixed], default: [] },
        blocks: { type: [Schema.Types.Mixed], default: [] },
      },
    ],

    // Per-template section lists. Keys are template ids (index, product,
    // collection, cart, search, page). Stored as Mixed so we can lazily
    // add new templates without altering the schema.
    sectionsByTemplate: { type: Schema.Types.Mixed, default: () => ({}) },

    // Custom CSS (tenant-specific styling)
    customCSS: { type: String, default: "" },

    // Customization of themes the store used before, keyed by theme slug:
    // `{ savedAt, isDraft, draft: { settings, sectionsByTemplate, customCSS },
    // published: {...} | null }`. Written when the merchant switches away
    // from a theme and restored (if it still validates) when they switch
    // back — services/theme.js → installThemeService (PBI 10-15). Never sent
    // to the storefront or the editor.
    savedByTheme: { type: Schema.Types.Mixed, default: undefined },

    // Preview token for draft changes
    previewToken: { type: String, default: null },
    previewTokenExpiry: { type: Date, default: null },

    // Published snapshot.
    //
    // The fields above (settings/sections/customCSS) are the *draft* — the
    // working copy a merchant edits in the dashboard. The fields here are
    // the *published* version that the storefront actually serves to
    // shoppers. Without this split, every dashboard tweak would leak
    // straight into the live store the moment it was saved, which is
    // exactly the kind of "I broke prod by accident" experience we're
    // trying to prevent.
    //
    // Storefront reads `published`. Dashboard edits mutate the draft and
    // flip `isDraft` true. `publishCustomization` snapshots the draft into
    // here AND into the `ThemeCustomizationVersion` collection so that
    // every published state is recoverable via rollback.
    published: {
      themeSlug: { type: String, default: null },
      settings: {
        colors: { type: Schema.Types.Mixed, default: {} },
        typography: { type: Schema.Types.Mixed, default: {} },
        layout: { type: Schema.Types.Mixed, default: {} },
        // Published snapshot of manifest-level global settings. Must be
        // kept in lockstep with the draft `settings.theme` bucket above
        // so publishCustomization's snapshot is a faithful copy.
        theme: { type: Schema.Types.Mixed, default: {} },
      },
      // DEPRECATED (audit 1.3): flat mirror of the published index
      // template — no longer written; kept one release for
      // pre-migration documents. See the draft-side `sections` note.
      sections: { type: [Schema.Types.Mixed], default: [] },
      // Per-template published snapshot — mirrors the draft
      // `sectionsByTemplate`. Keys: index, product, collection, cart,
      // search, page. Storefront reads this on each route. CANONICAL.
      sectionsByTemplate: { type: Schema.Types.Mixed, default: () => ({}) },
      customCSS: { type: String, default: "" },
      version: { type: Number, default: 0 },
      publishedAt: { type: Date, default: null },
      publishedBy: { type: Schema.Types.ObjectId, default: null },
    },

    // Timestamps
    lastPublishedAt: { type: Date, default: null },
    updatedAt: { type: Date, default: Date.now },
  },

  // Payment provider configuration
  paymentProviders: {
    stripe: {
      enabled: { type: Boolean, default: false },
      publicKey: String,
      secretKey: String, // Should be encrypted in production
    },
    paypal: {
      enabled: { type: Boolean, default: false },
      clientId: String,
      clientSecret: String, // Should be encrypted in production
    },
  },

  // Store setup status (persisted instead of in-memory).
  // `setupToken` is a one-time secret minted at registration and returned
  // to the dashboard as `setupToken` in the register response. The
  // unauthenticated /store-setup/status/:tenantId endpoint requires this
  // token as a query string (`?token=…`) so a third party who happens to
  // know the tenantId can't poll or clear another tenant's setup state.
  // The token is cleared when setup completes or is explicitly cleared.
  setupStatus: {
    status: { type: String, enum: ["pending", "in_progress", "completed", "failed"], default: "pending" },
    currentStep: String,
    steps: Schema.Types.Mixed,
    startedAt: Date,
    completedAt: Date,
    error: String,
    setupToken: { type: String, select: false },
    // When the setup token was exchanged for the merchant's first dashboard
    // session (services/storeSetup.js exchangeSetupTokenForSession). Set
    // once; a second exchange is refused.
    sessionIssuedAt: { type: Date },
  },

  isActive: { type: Boolean, default: true },

  // Last merchant dashboard sign-in to this store (any staff member) and
  // who it was — services/auth.js recordMerchantLogin. Platform
  // impersonation doesn't count. Shown in the platform console.
  lastLoginAt: { type: Date, default: null, index: true },
  lastLoginBy: { type: String, default: null },

  // The signup invitation / referral code this store registered with
  // (PBI 10-47), and the promoter who created it. Null for stores that
  // signed up without one, or were added from an existing account.
  inviteCode: {
    type: new Schema(
      {
        codeId: { type: Schema.Types.ObjectId, ref: "InviteCode" },
        code: String,
        promoterId: { type: Schema.Types.ObjectId, ref: "TenantUser", index: true },
        usedAt: Date,
      },
      { _id: false }
    ),
    default: null,
  },

  // Whether the merchant actively PICKED a theme during onboarding (true) or
  // skipped the theme step and got the default look applied (false). Consumed
  // by the dashboard onboarding checklist to nudge "choose a theme". Default
  // true so pre-existing stores (and API callers that don't send the flag)
  // aren't shown as incomplete.
  themeSelected: { type: Boolean, default: true },

  // Guided onboarding (PBI 10-16/10-17). `flow` is "v2" for stores created
  // through the new signup (absent for every other store). The timestamps
  // record the first time the merchant did a "first sale" checklist step the
  // server can't infer from other data; written only through
  // services/onboarding.js and never cleared. No defaults: absent = not yet.
  onboarding: {
    flow: { type: String },
    sharedAt: { type: Date },
    paymentsReviewedAt: { type: Date },
  },

  // Simple-mode dashboard preferences (PBI 12). Written only through
  // services/onboarding.js. `allTools` switches the merchant to the full
  // dashboard; `tools` lists extra tools turned on from "أدوات إضافية";
  // `dismissed` lists home suggestions hidden for good. No defaults: absent =
  // simple mode with no extra tools and nothing dismissed.
  dashboardPrefs: {
    allTools: { type: Boolean },
    tools: { type: [String], default: undefined },
    dismissed: { type: [String], default: undefined },
  },

  // Publish lifecycle. `draft` until the merchant takes the store live
  // (publishStarterContent flips it to `live`). A DRAFT store is visible
  // only to its owner via the stable preview token (settings.previewToken);
  // the public sees a branded "coming soon" page instead of the storefront.
  //
  // NOTE: this flag is a fast-path hint, not the sole source of truth — the
  // storefront also treats any store that has live (`status: "active"`)
  // products as live regardless of this value, so stores created before this
  // field existed are never mis-classified as draft. See isStoreDraft() in
  // services/storeSetup.js.
  storeStatus: { type: String, enum: ["draft", "live"], default: "draft" },

  // Data lifecycle.
  //
  // `suspendedAt` — set when a platform admin or billing event flips
  //   subscriptionStatus → "suspended". The subscription gate middleware
  //   reads this to block writes while still allowing storefront reads
  //   so shoppers see an empty/read-only store rather than a 404.
  // `suspensionReason` — free-text audit trail surfaced in the admin
  //   dashboard. Distinct from the audit log so support staff can see
  //   it without joining another collection.
  // `deletionScheduledAt` — soft-delete. Merchant/platform requests
  //   wipe; tenant stays intact for a grace window so the user can
  //   change their mind, then the lifecycle worker purges.
  // `deletedAt` — set by the purge job after data is wiped. Tenant row
  //   is kept for compliance audit trail but carries no exploitable data.
  suspendedAt: { type: Date, default: null },
  suspensionReason: { type: String, default: null },
  deletionScheduledAt: { type: Date, default: null },
  deletedAt: { type: Date, default: null },

  // Explicit store lifecycle (PBI platform-admin OS, Phase A). The legacy
  // flags above are kept in sync by services/tenantLifecycle.js so every
  // existing check (subscriptionGate, resolvers) keeps working; this block
  // is the source of truth for the operator-facing state + its history.
  //   pending → onboarding → active ⇄ suspended → closed → archived
  lifecycle: {
    state: {
      type: String,
      enum: ["pending", "onboarding", "active", "suspended", "closed", "archived"],
      // No default: legacy rows have no state and are derived from their
      // flags (deriveLifecycleState) until the first transition / migration 008.
      index: true,
    },
    reason: { type: String, default: null },
    changedAt: { type: Date, default: null },
    changedBy: { type: String, default: null }, // operator email or "system"
    history: {
      type: [
        {
          _id: false,
          state: { type: String },
          reason: { type: String, default: null },
          changedAt: { type: Date },
          changedBy: { type: String, default: null },
        },
      ],
      default: [],
    },
  },

  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

// Indexes for fast domain lookup
tenantSchema.index({ domain: 1 }); // Legacy
tenantSchema.index({ email: 1 });
tenantSchema.index({ slug: 1 });
tenantSchema.index({ "domains.subdomain.name": 1 });
tenantSchema.index({ accessPrograms: 1 }); // program membership lookups (Phase B)
tenantSchema.index({ createdAt: -1 }); // overview/analytics: new-store windows
tenantSchema.index({ "domains.subdomain.fullDomain": 1 });
tenantSchema.index(
  { "domains.customDomain.name": 1 },
  { unique: true, sparse: true }
); // Sparse index to allow null values

// Instance Methods

/**
 * Get the active domain for this tenant
 */
tenantSchema.methods.getActiveDomain = function () {
  if (
    this.domains.primaryDomain === "custom" &&
    this.domains.customDomain.name &&
    this.domains.customDomain.isVerified
  ) {
    return this.domains.customDomain.name;
  }
  return (
    this.domains.subdomain.fullDomain ||
    `${this.domains.subdomain.name}.${config.platformDomain}`
  );
};

/**
 * Get all domains (subdomain + custom if exists)
 */
tenantSchema.methods.getAllDomains = function () {
  const domains = [
    this.domains.subdomain.fullDomain ||
      `${this.domains.subdomain.name}.${config.platformDomain}`,
  ];

  if (this.domains.customDomain.name && this.domains.customDomain.isVerified) {
    domains.push(this.domains.customDomain.name);
  }

  return domains;
};

/**
 * Check if custom domain is allowed for current subscription plan
 */
tenantSchema.methods.canUseCustomDomain = function () {
  return ["pro", "enterprise"].includes(this.subscriptionPlan);
};

/**
 * Check if domain matches this tenant
 */
tenantSchema.methods.matchesDomain = function (domain) {
  const normalizedDomain = domain.toLowerCase();

  // Check subdomain
  const subdomainFull =
    this.domains.subdomain.fullDomain ||
    `${this.domains.subdomain.name}.${config.platformDomain}`;
  if (normalizedDomain === subdomainFull.toLowerCase()) {
    return true;
  }

  // Check custom domain
  if (this.domains.customDomain.name && this.domains.customDomain.isVerified) {
    if (normalizedDomain === this.domains.customDomain.name.toLowerCase()) {
      return true;
    }
  }

  // Check legacy domain
  if (this.domain && normalizedDomain === this.domain.toLowerCase()) {
    return true;
  }

  return false;
};

/**
 * Generate verification code for custom domain
 */
tenantSchema.methods.generateDomainVerificationCode = function () {
  const crypto = require("crypto");
  return crypto.randomBytes(32).toString("hex");
};

// Static Methods

/**
 * Find tenant by domain (subdomain or custom)
 */
tenantSchema.statics.findByDomain = async function (domain) {
  const normalizedDomain = domain.toLowerCase();

  // Try to find by subdomain full domain
  let tenant = await this.findOne({
    "domains.subdomain.fullDomain": normalizedDomain,
    isActive: true,
  });

  if (tenant) return tenant;

  // Try to find by subdomain name pattern for .localhost (development)
  // e.g., "mystore" from "mystore.localhost"
  const localhostPattern = /^([^.]+)\.localhost(?::\d+)?$/;
  const localhostMatch = normalizedDomain.match(localhostPattern);
  if (localhostMatch) {
    tenant = await this.findOne({
      "domains.subdomain.name": localhostMatch[1],
      isActive: true,
    });
    if (tenant) return tenant;
  }

  // Try to find by subdomain name pattern (e.g., "mystore" from "mystore.matjar.local")
  const domainSuffix = config.platformDomain.replace(/\./g, "\\.");
  const subdomainPattern = new RegExp(`^([^.]+)\\.${domainSuffix}$`);
  const subdomainMatch = normalizedDomain.match(subdomainPattern);
  if (subdomainMatch) {
    tenant = await this.findOne({
      "domains.subdomain.name": subdomainMatch[1],
      isActive: true,
    });
    if (tenant) return tenant;
  }

  // Custom domains: resolve through the Domain registry ONLY. The
  // legacy `customDomain.isVerified` flag only proves TXT ownership
  // and can persist on migrated tenants whose registry row isn't
  // yet ACTIVE. Trusting it here would let login/asset resolution
  // return a tenant whose storefront can't actually serve traffic.
  try {
    const Domain = mongoose.model("Domain");
    const domainRow = await Domain.findOne({
      hostname: normalizedDomain,
      status: "active",
    }).lean();
    if (domainRow) {
      tenant = await this.findOne({
        _id: domainRow.tenantId,
        isActive: true,
      });
      if (tenant) return tenant;
    }
  } catch {
    // Domain model not registered (boot before init, migration
    // scripts) — fall through to legacy lookup rather than crash.
  }

  // Fallback to legacy domain field
  tenant = await this.findOne({
    domain: normalizedDomain,
    isActive: true,
  });

  return tenant;
};

/**
 * Find tenant by slug
 */
tenantSchema.statics.findBySlug = async function (slug) {
  return await this.findOne({ slug: slug.toLowerCase(), isActive: true });
};

/**
 * Check if subdomain is available
 */
tenantSchema.statics.isSubdomainAvailable = async function (subdomain) {
  const count = await this.countDocuments({
    "domains.subdomain.name": subdomain.toLowerCase(),
  });
  return count === 0;
};

/**
 * Check if custom domain is available
 */
tenantSchema.statics.isCustomDomainAvailable = async function (domain) {
  const count = await this.countDocuments({
    "domains.customDomain.name": domain.toLowerCase(),
  });
  return count === 0;
};

// Pre-save middleware
tenantSchema.pre("save", function (next) {
  // Auto-generate full subdomain if not set
  if (this.domains && this.domains.subdomain && this.domains.subdomain.name) {
    if (!this.domains.subdomain.fullDomain) {
      this.domains.subdomain.fullDomain = `${this.domains.subdomain.name}.${config.platformDomain}`;
    }
  }

  // Update legacy domain field for backward compatibility
  if (this.domains) {
    this.domain = this.getActiveDomain();
  }

  this.updatedAt = Date.now();
  next();
});

export default tenantSchema;
