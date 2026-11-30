/**
 * Merchant activation (admin console → Analytics → Activation, PBI 12-5).
 *
 * For stores created in the range: how long each took from signup to its
 * first product, first share of the store link and first order, and whether
 * the simple dashboard (`dashboard.simpleMode`) is on for it — so the pilot
 * can compare simple and full dashboards. Read-only.
 *
 * Per-store rows carry the store name and slug only (no owner contact
 * details). Every metric group is fail-soft: one broken query blanks that
 * column and lands in `errors[]`, never the whole page.
 */
import mongoose from "mongoose";
import { AGG_OPTS, EXCLUDED_ORDER_STATUSES, hasModel, safe as safeMetric } from "./metrics.js";
import { resolveTenantFeatures } from "../featureFlags.js";

/** Most stores listed in one response (newest first). */
export const MAX_ACTIVATION_STORES = 500;
const HOUR_MS = 3_600_000;
export const ACTIVATION_MILESTONES = Object.freeze(["product", "share", "order"]);
/** "Within" thresholds reported in the summary, in hours. */
export const ACTIVATION_WINDOWS_H = Object.freeze([24, 24 * 7]);

const safe = (errors, key, fn, fallback) => safeMetric(errors, key, fn, fallback, "activation");

/** Hours from `start` to `end`, one decimal; null when either is missing or end is before start. */
export function hoursBetween(start, end) {
  if (!start || !end) return null;
  const h = (new Date(end).getTime() - new Date(start).getTime()) / HOUR_MS;
  return Number.isFinite(h) && h >= 0 ? Math.round(h * 10) / 10 : null;
}

/** Median of the non-null numbers, or null. */
export function median(values) {
  const v = values.filter((x) => typeof x === "number").sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : Math.round(((v[mid - 1] + v[mid]) / 2) * 10) / 10;
}

/**
 * Summary for a group of rows: for each milestone, how many stores reached
 * it, how many within each window, and the median hours to reach it.
 */
export function summarizeActivation(rows) {
  const out = { stores: rows.length };
  for (const m of ACTIVATION_MILESTONES) {
    const hours = rows.map((r) => r.hours[m]).filter((h) => h != null);
    out[m] = {
      reached: hours.length,
      within: Object.fromEntries(ACTIVATION_WINDOWS_H.map((w) => [w, hours.filter((h) => h <= w).length])),
      medianHours: median(hours),
    };
  }
  return out;
}

/** min(createdAt) per tenant for `Model`, as a Map tenantId → Date. */
async function firstByTenant(Model, ids, extraMatch = {}) {
  const rows = await Model.aggregate(
    [
      { $match: { tenantId: { $in: ids }, ...extraMatch } },
      { $group: { _id: "$tenantId", at: { $min: "$createdAt" } } },
    ],
    AGG_OPTS
  );
  return new Map(rows.map((r) => [String(r._id), r.at]));
}

export async function getActivationAnalytics(q) {
  const errors = [];
  const Tenant = mongoose.model("Tenant");
  const tenants = await Tenant.find({ createdAt: { $gte: q.from, $lte: q.to }, deletedAt: null })
    .select("name slug createdAt lastLoginAt onboarding subscriptionPlan accessPrograms")
    .sort({ createdAt: -1 })
    .limit(MAX_ACTIVATION_STORES + 1)
    .lean();
  const truncated = tenants.length > MAX_ACTIVATION_STORES;
  if (truncated) tenants.length = MAX_ACTIVATION_STORES;
  const ids = tenants.map((t) => t._id);

  const [products, orders, simple] = await Promise.all([
    safe(errors, "activation.products", () => (hasModel("Product") ? firstByTenant(mongoose.model("Product"), ids) : new Map()), new Map()),
    safe(
      errors,
      "activation.orders",
      () => (hasModel("Order") ? firstByTenant(mongoose.model("Order"), ids, { status: { $nin: EXCLUDED_ORDER_STATUSES } }) : new Map()),
      new Map()
    ),
    safe(
      errors,
      "activation.simpleMode",
      async () => {
        const out = new Map();
        for (const t of tenants) {
          const { flags } = await resolveTenantFeatures(t);
          out.set(String(t._id), flags?.["dashboard.simpleMode"] === true);
        }
        return out;
      },
      new Map()
    ),
  ]);

  const rows = tenants.map((t) => {
    const id = String(t._id);
    const at = {
      product: products.get(id) || null,
      share: t.onboarding?.sharedAt || null,
      order: orders.get(id) || null,
    };
    return {
      tenantId: id,
      name: t.name || "—",
      slug: t.slug || null,
      createdAt: t.createdAt,
      lastLoginAt: t.lastLoginAt || null,
      simpleMode: simple.get(id) === true,
      firstProductAt: at.product,
      sharedAt: at.share,
      firstOrderAt: at.order,
      hours: Object.fromEntries(ACTIVATION_MILESTONES.map((m) => [m, hoursBetween(t.createdAt, at[m])])),
    };
  });

  return {
    range: { from: q.from, to: q.to },
    windowsHours: [...ACTIVATION_WINDOWS_H],
    summary: {
      all: summarizeActivation(rows),
      simple: summarizeActivation(rows.filter((r) => r.simpleMode)),
      full: summarizeActivation(rows.filter((r) => !r.simpleMode)),
    },
    stores: rows,
    truncated,
    errors,
    generatedAt: new Date().toISOString(),
  };
}
