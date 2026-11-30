/**
 * Extra tools a merchant can turn on in the simple-mode dashboard (PBI 12).
 * Mirrors EXTRA_TOOLS in dashboard/src/lib/simpleMode.ts — keep in sync
 * (pinned by tests/unit/simpleMode.test.js). Dependency-free on purpose.
 */
export const DASHBOARD_TOOL_KEYS = Object.freeze([
  "categories",
  "discounts",
  "customers",
  "reviews",
  "staff",
  "domains",
  "collections",
  "gift_cards",
]);
