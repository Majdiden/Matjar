# PBI-12: Simple merchant dashboard (home tiles, short menu, extra tools)

[View in Backlog](../backlog.md#user-content-12)

## Overview

Merchants find the dashboard very difficult. A tour of the live dashboard at phone size (2026-11-30) showed why: setup reminders covered a third to a half of every page, adding a product opened a form with required SKU and category, the orders page opened on statistics, and "More" listed every tool a large store might need. Most real stores have 1–4 products.

Simple mode gives every new seller only what they need to sell this week, in a layout they already know from Bankak: a home screen of large labelled tiles. Nothing is deleted. Other tools wait under "Extra tools" until the merchant turns them on or switches to all tools. The look stays the current Matjar branding, and active stores keep their current themes.

## User Stories

- As a merchant on a phone, I want my home screen to show this week's sales and orders and the places I use most, so I can act without searching menus.
- As a merchant, I want suggestions for the next useful thing, without reminders covering every page.
- As a merchant, I want the + button to add a product straight away.
- As a growing merchant, I want to turn on extra tools when I need them, or switch to every tool.

## Technical Approach

- Flag `dashboard.simpleMode` (OFF globally; enabled per store or programme from the platform console), separate from `design.simpleMode` (store design).
- Per-store preferences on `tenant.dashboardPrefs` (`allTools`, `tools`, `dismissed`), read with `GET /api/onboarding` and changed with `PUT /api/onboarding/dashboard` (`settings.write`). Tool keys live in `config/dashboardTools.js`, mirrored by `dashboard/src/lib/simpleMode.ts`.
- Pure rules in `dashboard/src/lib/simpleMode.ts` (tiles, extra tools, short menu, suggestions), unit-tested in `tests/unit/simpleMode.test.js`.
- `SimpleModeProvider` in the dashboard layout; cached per store for offline use.

## UX/UI Considerations

- Designs: the "Experience" page of the design canvas (Simple mode · home v2).
- Home: greeting with "Visit store" in the far corner; sales and orders this week; eight large tiles, two per row (orders, products, delivery, payments, analytics, store look, share, extra tools); suggestions below, the first one peeking above the bottom bar.
- Bottom bar unchanged (home, orders, +, products, more); + opens quick add in simple mode.
- Arabic copy follows the PBI 10 copy guideline.

## Acceptance Criteria

1. With the flag on, home shows the simple layout; with it off, or after "Show all tools", the dashboard is exactly as before.
2. "More" and the desktop sidebar show the short menu plus tools turned on; every page still opens by its link.
3. Tools can be turned on and off and "all tools" switched both ways; choices are per store and survive a reload and offline use.
4. Suggestions: the current setup step first, then tools the store has grown into; tool suggestions can be hidden for good.
5. The setup bar and tip appear only on the current step's own page.
6. On phones the orders list comes before the statistics.
7. No English words or developer terms in the touched Arabic screens (view toggle, upload hints, shipping rates, content sections).

## Dependencies

- PBI 10 (quick add product, first-sale steps, My store).

## Related Tasks

See [tasks.md](./tasks.md).
