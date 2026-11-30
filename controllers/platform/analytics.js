import { asyncHandler } from "../../middlewares/errorHandler.js";
import {
  getPlatformAnalytics,
  getCommerceAnalytics,
  getRevenueAnalytics,
  getUsageAnalytics,
} from "../../services/platform/analytics.js";
import { getActivationAnalytics } from "../../services/platform/activation.js";

const noStore = (res) => res.set("Cache-Control", "private, no-store");

/** GET /api/platform/analytics/platform — support.read */
export const platform = asyncHandler(async (req, res) => {
  noStore(res);
  res.json({ success: true, data: await getPlatformAnalytics(req.query) });
});

/** GET /api/platform/analytics/commerce — support.read */
export const commerce = asyncHandler(async (req, res) => {
  noStore(res);
  res.json({ success: true, data: await getCommerceAnalytics(req.query) });
});

/** GET /api/platform/analytics/revenue — billing.read (route-enforced) */
export const revenue = asyncHandler(async (req, res) => {
  noStore(res);
  res.json({ success: true, data: await getRevenueAnalytics(req.query) });
});

/** GET /api/platform/analytics/usage — support.read */
export const usage = asyncHandler(async (req, res) => {
  noStore(res);
  res.json({ success: true, data: await getUsageAnalytics(req.query) });
});

/** GET /api/platform/analytics/activation — support.read (PBI 12-5) */
export const activation = asyncHandler(async (req, res) => {
  noStore(res);
  res.json({ success: true, data: await getActivationAnalytics(req.query) });
});
