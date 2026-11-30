/**
 * Simple-mode dashboard rules (dashboard/src/lib/simpleMode.ts, PBI 12):
 * when simple mode applies, which pages the short menu shows, extra tools,
 * and which suggestions the home screen offers. Dependency-free TypeScript,
 * imported directly via Node's built-in type stripping.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  EXTRA_TOOL_KEYS,
  HOME_TILES,
  enabledTools,
  homeSuggestions,
  isInSimpleMenu,
  isSimpleModeActive,
  toggleTool,
} from "../../dashboard/src/lib/simpleMode.ts";
import { DASHBOARD_TOOL_KEYS } from "../../config/dashboardTools.js";

const signals = (over = {}) => ({ productCount: 0, orderCount: 0, customerCount: 0, setupSteps: [], ...over });

describe("isSimpleModeActive", () => {
  it("needs the flag and is turned off by 'all tools'", () => {
    assert.equal(isSimpleModeActive(true, null), true);
    assert.equal(isSimpleModeActive(true, { allTools: false }), true);
    assert.equal(isSimpleModeActive(true, { allTools: true }), false);
    assert.equal(isSimpleModeActive(false, null), false);
  });
});

describe("home tiles", () => {
  it("are the eight agreed tiles, in order, without 'add product'", () => {
    assert.deepEqual([...HOME_TILES], ["orders", "products", "delivery", "payments", "analytics", "look", "share", "tools"]);
  });
});

describe("extra tools", () => {
  it("match the keys the server accepts", () => {
    assert.deepEqual([...EXTRA_TOOL_KEYS], [...DASHBOARD_TOOL_KEYS]);
  });

  it("toggle keeps the catalogue order and ignores duplicates", () => {
    assert.deepEqual(toggleTool([], "reviews", true), ["reviews"]);
    assert.deepEqual(toggleTool(["reviews"], "categories", true), ["categories", "reviews"]);
    assert.deepEqual(toggleTool(["categories", "reviews"], "categories", false), ["reviews"]);
    assert.deepEqual(toggleTool(["reviews"], "reviews", true), ["reviews"]);
  });

  it("only known tools count as on", () => {
    assert.deepEqual(enabledTools({ tools: ["webhooks", "staff"] }).map((t) => t.key), ["staff"]);
  });
});

describe("isInSimpleMenu", () => {
  it("shows the base pages and the pages of tools that are on", () => {
    assert.equal(isInSimpleMenu("/dashboard/orders", null), true);
    assert.equal(isInSimpleMenu("/dashboard/settings", null), true);
    assert.equal(isInSimpleMenu("/dashboard/gift-cards", null), false);
    assert.equal(isInSimpleMenu("/dashboard/companies", { tools: ["customers"] }), true);
    assert.equal(isInSimpleMenu("/dashboard/webhooks", { tools: ["customers"] }), false);
    assert.equal(isInSimpleMenu(undefined, null), false);
  });
});

describe("homeSuggestions", () => {
  it("leads with the setup steps not done yet, in order", () => {
    const out = homeSuggestions(signals({ setupSteps: ["brand", "share"], productCount: 12 }), null);
    assert.deepEqual(out.map((s) => s.key), ["setup.brand", "setup.share", "tool.categories"]);
  });

  it("suggests tools once the store grows into them, at most four", () => {
    assert.deepEqual(homeSuggestions(signals({ productCount: 9 }), null), []);
    const out = homeSuggestions(signals({ productCount: 10, orderCount: 12, customerCount: 6 }), null);
    assert.deepEqual(out.map((s) => s.key), ["tool.categories", "tool.discounts", "tool.customers", "tool.reviews"]);
    const two = homeSuggestions(signals({ productCount: 10, orderCount: 12, customerCount: 6 }), null, 2);
    assert.deepEqual(two.map((s) => s.key), ["tool.categories", "tool.discounts"]);
  });

  it("leaves out tools already on and suggestions hidden for good", () => {
    const out = homeSuggestions(
      signals({ productCount: 10, orderCount: 12, customerCount: 6 }),
      { tools: ["categories"], dismissed: ["tool.discounts"] },
    );
    assert.equal(out.some((s) => s.key === "tool.categories" || s.key === "tool.discounts"), false);
    assert.deepEqual(out.map((s) => s.key), ["tool.customers", "tool.reviews"]);
  });

  it("never hides the setup step: the essentials stay until they are done", () => {
    const out = homeSuggestions(signals({ setupSteps: ["share"] }), { dismissed: ["setup.share"] });
    assert.deepEqual(out.map((s) => s.key), ["setup.share"]);
  });
});
