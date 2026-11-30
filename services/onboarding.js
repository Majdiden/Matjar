/**
 * Guided onboarding state (PBI 10-17 — "first sale" checklist).
 *
 * Most checklist steps are inferred from existing data (products, payment
 * methods). Two are not: the merchant shared their store link, and the
 * merchant looked at how customers pay. The dashboard reports those with a
 * one-word event; we stamp the FIRST time each happened on
 * `tenant.onboarding` and never move or clear it, so the timestamps double
 * as the "time to share" metric for the merchant validation rounds (10-18).
 */
import { getATenantRepo, updateATenantRepo } from "../repositories/tenant.js";
import { APIError } from "../middlewares/errorHandler.js";
import { DASHBOARD_TOOL_KEYS } from "../config/dashboardTools.js";

/** Checklist event → the tenant field it stamps. */
export const ONBOARDING_EVENTS = Object.freeze({
  shared: "sharedAt",
  payments_reviewed: "paymentsReviewedAt",
});

export const ONBOARDING_EVENT_NAMES = Object.freeze(Object.keys(ONBOARDING_EVENTS));

export { DASHBOARD_TOOL_KEYS };

/** Most suggestions a store can hide; bounds the stored list. */
export const MAX_DISMISSED_SUGGESTIONS = 50;

const toIso = (d) => (d ? new Date(d).toISOString() : null);

/** The onboarding state the dashboard reads; every key always present. */
export function toOnboardingState(tenant) {
  const o = tenant?.onboarding || {};
  return {
    flow: o.flow || null,
    sharedAt: toIso(o.sharedAt),
    paymentsReviewedAt: toIso(o.paymentsReviewedAt),
    dashboard: toDashboardPrefs(tenant?.dashboardPrefs),
  };
}

/** Simple-mode dashboard preferences; every key always present. */
export function toDashboardPrefs(p) {
  return {
    allTools: p?.allTools === true,
    tools: Array.isArray(p?.tools) ? p.tools.filter((t) => DASHBOARD_TOOL_KEYS.includes(t)) : [],
    dismissed: Array.isArray(p?.dismissed) ? [...p.dismissed] : [],
  };
}

export async function getOnboardingStateService(tenantId) {
  const tenant = await getATenantRepo({ onboarding: 1, dashboardPrefs: 1 }, { _id: tenantId });
  if (!tenant) throw new APIError("Tenant not found", 404);
  return toOnboardingState(tenant);
}

/**
 * Record a checklist event. Idempotent: only the first occurrence is stored
 * (the filter matches only while the field is unset), so repeated taps and
 * retries on a weak connection are harmless.
 */
export async function recordOnboardingEventService(tenantId, event, at = new Date()) {
  const field = ONBOARDING_EVENTS[event];
  if (!field) throw new APIError(`Unknown onboarding event: ${event}`, 400);
  const path = `onboarding.${field}`;
  await updateATenantRepo({ _id: tenantId, [path]: { $exists: false } }, { $set: { [path]: at } });
  return getOnboardingStateService(tenantId);
}

/**
 * Update the simple-mode dashboard preferences (PBI 12). Only the keys sent
 * change. Tools are de-duplicated and limited to DASHBOARD_TOOL_KEYS; a
 * dismissed suggestion is added to the stored list (never removed), so a
 * retry on a weak connection is harmless.
 */
export async function updateDashboardPrefsService(tenantId, { allTools, tools, dismiss } = {}) {
  const set = {};
  const update = {};
  if (typeof allTools === "boolean") set["dashboardPrefs.allTools"] = allTools;
  if (Array.isArray(tools)) {
    set["dashboardPrefs.tools"] = [...new Set(tools)].filter((t) => DASHBOARD_TOOL_KEYS.includes(t));
  }
  if (Object.keys(set).length) update.$set = set;
  if (typeof dismiss === "string" && dismiss) {
    update.$addToSet = { "dashboardPrefs.dismissed": dismiss };
  }
  if (Object.keys(update).length) {
    const tenant = await getATenantRepo({ dashboardPrefs: 1 }, { _id: tenantId });
    if (!tenant) throw new APIError("Tenant not found", 404);
    if (dismiss && (tenant.dashboardPrefs?.dismissed?.length || 0) >= MAX_DISMISSED_SUGGESTIONS) {
      delete update.$addToSet;
    }
    if (Object.keys(update).length) await updateATenantRepo({ _id: tenantId }, update);
  }
  return getOnboardingStateService(tenantId);
}
