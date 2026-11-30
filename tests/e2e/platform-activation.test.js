/**
 * Merchant activation (PBI 12-5): GET /api/platform/analytics/activation.
 *
 * Pins: stores created in the range, hours from signup to first product,
 * first share and first order (drafts ignored), whether the simple dashboard
 * is on per store, the summary split, support.read access, and no owner
 * contact details in the rows.
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import { startTestDb, stopTestDb, clearAllCollections } from "../helpers/db.js";
import { buildTestApp } from "../helpers/app.js";
import { generateHash } from "../../utils/misc.js";
import { throwawayPassword } from "../helpers/credentials.js";
import { invalidateTenantFeatureCache } from "../../services/featureFlags.js";
import { hoursBetween, median, summarizeActivation } from "../../services/platform/activation.js";

const PLATFORM_PASSWORD = "PlatformPass2025!!";
const PASSWORD = throwawayPassword();
const HOUR = 3_600_000;

async function register(app, slug) {
  const res = await request(app)
    .post("/api/auth/register")
    .send({ name: `${slug} owner`, storeName: `${slug} store`, email: `owner@${slug}.test`, password: PASSWORD, subdomain: slug })
    .expect(201);
  return res.body.responseObject.tenantId;
}

async function login(app, slug) {
  const host = `${slug}.localhost`;
  const res = await request(app).post("/api/auth/login").set("Host", host)
    .send({ email: `owner@${slug}.test`, password: PASSWORD, domain: host }).expect(200);
  return res.body.responseObject.accessToken;
}

async function platformUser(app, { role = null, scopes = [] } = {}) {
  const email = `op-${Math.random().toString(36).slice(2, 8)}@matjar.test`;
  await mongoose.model("TenantUser").create({
    tenantId: null, name: "Operator", email, platformAdmin: true,
    platformRole: role, platformScopes: scopes, platformPasswordHash: await generateHash(PLATFORM_PASSWORD),
  });
  const res = await request(app).post("/api/platform/login").send({ email, password: PLATFORM_PASSWORD }).expect(200);
  return { Authorization: `Bearer ${res.body.data.token}` };
}

describe("activation helpers", () => {
  it("measures hours and medians", () => {
    assert.equal(hoursBetween(new Date(0), new Date(90 * 60_000)), 1.5);
    assert.equal(hoursBetween(new Date(10), new Date(0)), null);
    assert.equal(hoursBetween(null, new Date()), null);
    assert.equal(median([3, null, 1, 2]), 2);
    assert.equal(median([1, 2]), 1.5);
    assert.equal(median([]), null);
  });

  it("summarizes reached, within windows and median per milestone", () => {
    const s = summarizeActivation([
      { hours: { product: 2, share: 30, order: null } },
      { hours: { product: 200, share: null, order: null } },
    ]);
    assert.equal(s.stores, 2);
    assert.deepEqual(s.product, { reached: 2, within: { 24: 1, 168: 1 }, medianHours: 101 });
    assert.deepEqual(s.share, { reached: 1, within: { 24: 0, 168: 1 }, medianHours: 30 });
    assert.deepEqual(s.order, { reached: 0, within: { 24: 0, 168: 0 }, medianHours: null });
  });
});

describe("E2E platform merchant activation", () => {
  let app;
  before(async () => { await startTestDb(); app = buildTestApp(); });
  after(async () => { await stopTestDb(); });
  beforeEach(async () => { await clearAllCollections(); });

  it("reports each store's first product, share and order, split by simple mode", async () => {
    const nile = await register(app, "nile");
    const sand = await register(app, "sand");
    const Tenant = mongoose.model("Tenant");
    const created = new Date(Date.now() - 10 * HOUR);
    await Tenant.updateMany({}, { $set: { createdAt: created } });

    // nile: simple mode on, a product, a share and an order (plus an older draft).
    await mongoose.model("FeatureOverride").create({ scopeId: nile, key: "dashboard.simpleMode", value: true, reason: "pilot" });
    invalidateTenantFeatureCache(nile);
    const token = await login(app, "nile");
    await request(app).post("/api/products/quick").set("Host", "nile.localhost").set("Authorization", `Bearer ${token}`)
      .send({ name: "عطر", price: 15000, stock: 3, images: ["https://cdn.example.com/a.jpg"] }).expect(201);
    await request(app).post("/api/onboarding/events").set("Host", "nile.localhost").set("Authorization", `Bearer ${token}`)
      .send({ event: "shared" }).expect(200);
    const orders = mongoose.model("Order").collection;
    await orders.insertOne({ tenantId: new mongoose.Types.ObjectId(nile), orderNumber: "#1001", status: "Draft", createdAt: new Date(created.getTime() + 1 * HOUR) });
    await orders.insertOne({ tenantId: new mongoose.Types.ObjectId(nile), orderNumber: "#1002", status: "Pending", createdAt: new Date(created.getTime() + 4 * HOUR) });

    const support = await platformUser(app, { scopes: ["support.read"] });
    const res = await request(app).get("/api/platform/analytics/activation").set(support).expect(200);
    const data = res.body.data;
    assert.equal(data.stores.length, 2);

    const n = data.stores.find((r) => r.tenantId === String(nile));
    const s = data.stores.find((r) => r.tenantId === String(sand));
    assert.equal(n.simpleMode, true);
    assert.equal(s.simpleMode, false);
    assert.ok(n.hours.product > 9 && n.hours.product < 11);
    assert.ok(n.hours.share > 9 && n.hours.share < 11);
    assert.equal(n.hours.order, 4, "the first non-draft order counts");
    assert.deepEqual(s.hours, { product: null, share: null, order: null });

    assert.equal(data.summary.all.stores, 2);
    assert.equal(data.summary.simple.stores, 1);
    assert.equal(data.summary.simple.order.reached, 1);
    assert.equal(data.summary.full.product.reached, 0);

    // Name and slug only — no owner contact details.
    for (const row of data.stores) {
      assert.equal(row.email, undefined);
      assert.equal(row.phone, undefined);
    }

    // Stores outside the range are left out.
    const old = await request(app).get("/api/platform/analytics/activation")
      .query({ from: "2020-01-01", to: "2020-01-31" }).set(support).expect(200);
    assert.equal(old.body.data.stores.length, 0);
  });

  it("needs a platform operator with support.read", async () => {
    await request(app).get("/api/platform/analytics/activation").expect(401);
    const none = await platformUser(app, { scopes: [] });
    await request(app).get("/api/platform/analytics/activation").set(none).expect(403);
  });
});
