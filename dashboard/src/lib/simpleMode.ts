// =============================================================================
// Simple-mode dashboard rules (PBI 12). Pure and dependency-free so they are
// unit-tested directly (tests/unit/simpleMode.test.js, via Node's type
// stripping), like ./onboarding.ts.
//
// Simple mode starts every merchant with what they need to sell this week:
// a home screen of large tiles and a short menu. Other tools wait under
// "Extra tools" until the merchant turns them on, or switches to all tools.
// =============================================================================

import type { FirstSaleStepKey } from './onboarding';

/** Home tiles, in the order they are shown (two per row). */
export type HomeTileKey =
  | 'orders'
  | 'products'
  | 'delivery'
  | 'payments'
  | 'analytics'
  | 'look'
  | 'share'
  | 'tools';

export const HOME_TILES: readonly HomeTileKey[] = [
  'orders',
  'products',
  'delivery',
  'payments',
  'analytics',
  'look',
  'share',
  'tools',
];

export const EXTRA_TOOLS_ROUTE = '/dashboard/tools';

/**
 * Extra tools a merchant can turn on. Mirrors DASHBOARD_TOOL_KEYS in
 * config/dashboardTools.js — keep in sync.
 */
export type ExtraToolKey =
  | 'categories'
  | 'discounts'
  | 'customers'
  | 'reviews'
  | 'staff'
  | 'domains'
  | 'collections'
  | 'gift_cards';

export interface ExtraTool {
  key: ExtraToolKey;
  /** Where the tool lives. */
  href: string;
  /** Other pages that belong to the tool (shown in the menu with it). */
  alsoHrefs?: readonly string[];
}

export const EXTRA_TOOLS: readonly ExtraTool[] = [
  { key: 'categories', href: '/dashboard/categories' },
  { key: 'discounts', href: '/dashboard/marketing/discounts' },
  { key: 'customers', href: '/dashboard/customers', alsoHrefs: ['/dashboard/customers/segments', '/dashboard/companies'] },
  { key: 'reviews', href: '/dashboard/reviews' },
  { key: 'staff', href: '/dashboard/staff' },
  { key: 'domains', href: '/dashboard/domains' },
  { key: 'collections', href: '/dashboard/collections' },
  { key: 'gift_cards', href: '/dashboard/gift-cards' },
];

export const EXTRA_TOOL_KEYS: readonly ExtraToolKey[] = EXTRA_TOOLS.map((t) => t.key);

export interface DashboardPrefsLike {
  allTools?: boolean;
  tools?: readonly string[];
  dismissed?: readonly string[];
}

/** Simple mode applies when the store has the flag and has not chosen all tools. */
export function isSimpleModeActive(flagOn: boolean, prefs: DashboardPrefsLike | null | undefined): boolean {
  return flagOn && prefs?.allTools !== true;
}

/** Extra tools the merchant turned on (unknown keys ignored). */
export function enabledTools(prefs: DashboardPrefsLike | null | undefined): ExtraTool[] {
  const on = new Set(prefs?.tools ?? []);
  return EXTRA_TOOLS.filter((t) => on.has(t.key));
}

/** Turn one tool on or off, keeping the order of EXTRA_TOOLS. */
export function toggleTool(current: readonly string[], key: ExtraToolKey, on: boolean): ExtraToolKey[] {
  const set = new Set(current);
  if (on) set.add(key);
  else set.delete(key);
  return EXTRA_TOOL_KEYS.filter((k) => set.has(k));
}

/**
 * Pages always in the simple menu. Settings stays so delivery prices, the
 * account and security remain reachable; payments and "My store" are added
 * by the layout when their own flags allow.
 */
export const SIMPLE_MENU_HREFS: readonly string[] = [
  '/dashboard/store',
  '/dashboard',
  '/dashboard/analytics',
  '/dashboard/notifications',
  '/dashboard/orders',
  '/dashboard/products',
  '/dashboard/payments/methods',
  '/dashboard/settings',
];

/** Whether a menu page shows in simple mode: a base page or part of a tool that is on. */
export function isInSimpleMenu(href: string | undefined, prefs: DashboardPrefsLike | null | undefined): boolean {
  if (!href) return false;
  if (SIMPLE_MENU_HREFS.includes(href)) return true;
  return enabledTools(prefs).some((t) => t.href === href || (t.alsoHrefs ?? []).includes(href));
}

// ---------------------------------------------------------------------------
// Home suggestions
// ---------------------------------------------------------------------------

export interface SuggestionSignals {
  productCount: number;
  /** Orders placed (all time, drafts excluded). */
  orderCount: number;
  /** Registered customers. */
  customerCount: number;
  /** The "first sale" steps not done yet, in order (empty when all are done). */
  setupSteps: readonly FirstSaleStepKey[];
}

export type SuggestionKey = `setup.${FirstSaleStepKey}` | `tool.${ExtraToolKey}`;

export interface Suggestion {
  key: SuggestionKey;
  kind: 'setup' | 'tool';
  /** The setup step or tool it leads to. */
  target: FirstSaleStepKey | ExtraToolKey;
}

/** When a tool is suggested: once the store reaches these numbers. */
export const TOOL_SUGGESTION_RULES: Readonly<Partial<Record<ExtraToolKey, (s: SuggestionSignals) => boolean>>> = {
  categories: (s) => s.productCount >= 10,
  discounts: (s) => s.orderCount >= 10,
  customers: (s) => s.customerCount >= 5,
  reviews: (s) => s.orderCount >= 5,
};

/** Most suggestions in the home carousel. */
export const MAX_HOME_SUGGESTIONS = 4;

/**
 * Suggestions for the home carousel, most important first: the setup steps
 * not done yet (in order), then tools the store has grown into. Tools already
 * on and suggestions hidden for good are left out; setup steps can't be hidden.
 */
export function homeSuggestions(
  signals: SuggestionSignals,
  prefs: DashboardPrefsLike | null | undefined,
  limit: number = MAX_HOME_SUGGESTIONS,
): Suggestion[] {
  const dismissed = new Set(prefs?.dismissed ?? []);
  const on = new Set(prefs?.tools ?? []);
  const out: Suggestion[] = [];
  for (const step of signals.setupSteps) {
    out.push({ key: `setup.${step}`, kind: 'setup', target: step });
  }
  for (const key of EXTRA_TOOL_KEYS) {
    const rule = TOOL_SUGGESTION_RULES[key];
    if (!rule || on.has(key) || !rule(signals)) continue;
    const s: Suggestion = { key: `tool.${key}`, kind: 'tool', target: key };
    if (!dismissed.has(s.key)) out.push(s);
  }
  return out.slice(0, Math.max(0, limit));
}
