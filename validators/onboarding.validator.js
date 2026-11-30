import { z } from "zod";
import { DASHBOARD_TOOL_KEYS, ONBOARDING_EVENT_NAMES } from "../services/onboarding.js";

/** POST /onboarding/events — one checklist event (PBI 10-17). */
export const recordOnboardingEventSchema = z.object({
  body: z.object({ event: z.enum(ONBOARDING_EVENT_NAMES) }).strict(),
});

/** PUT /onboarding/dashboard — simple-mode dashboard preferences (PBI 12). */
export const updateDashboardPrefsSchema = z.object({
  body: z
    .object({
      allTools: z.boolean().optional(),
      tools: z.array(z.enum(DASHBOARD_TOOL_KEYS)).max(DASHBOARD_TOOL_KEYS.length).optional(),
      dismiss: z.string().regex(/^[a-z0-9_.-]{1,60}$/).optional(),
    })
    .strict(),
});
