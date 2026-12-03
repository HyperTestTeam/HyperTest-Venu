# Reward store verification

Implemented in original /dashboard between TutorialCarousel and Trending Zaylo products. Existing mock-catalog gate retained. Account email scopes isolated mock localStorage; missing account email hides the feature.

## Calculations and persistence
12 Node model checks passed: 598 and 599 totals, 597 combination, over-budget rejection, removal, duplicate sanitization, corrupt storage, persistence, account isolation, claimed-state immutability and fitting recommendations.
Run: node artifacts/reward-store/model.test.mjs

## Browser interactions
Original /dashboard tested with an isolated local demo session. 299 + 299 showed 598 selected / 1 remaining, blocked ten unaffordable items, and restored both selections after reload. Changing to 299 + 300 showed 599 / 0. Confirmation rendered compact claimed status, moved focus to status heading and persisted after reload. Empty review button disabled. All reused product SVGs loaded.

## Responsiveness
Exact emulated widths 320, 375, 390, 768, 1024, 1366, 1440, 1920 passed document overflow and section containment checks. Desktop shows approximately 3.9 cards. Mobile screenshot captured at exact 390px, touch enabled.

## Accessibility
Native modal semantics and background inertness; initial focus checked. Explicit Tab/Shift+Tab wrap added within isolated feature after browser test identified native wrap gap. Shift+Tab wrap, Escape dismissal and trigger focus restoration verified. Live allowance, progressbar semantics, labelled action buttons, focus outlines and CSS reduced-motion overrides reviewed. No full axe or screen-reader audit performed. Reduced-motion overrides verified in source; OS emulation unavailable through browser tool.

## Mock-disabled production
Production build with VITE_ENABLE_MOCK_CATALOG=false succeeded. Source gate reviewed: reward component only mounted when mockContentEnabled and account id are present. Attempted production browser preview on port 4174 timed out in browser environment, so runtime disabled-build check remains unverified.

## Lint and build
npm run lint: exit 0; 26 existing warnings, no new reward-store warnings.
npm run build: passed; bundle-size warning above 500kB.
Browser console after reload: no errors or warnings.

## Assets and scope
Reused six existing /affiliate/products SVGs: tote, headphones, bottle, lamp, speaker, planter. Twelve independent demo reward entries use these assets and catalog names/categories with separate integer-paise valuations. Alternate entries are explicitly labelled as alternate colours; images are shared mock artwork.
Reused AffiliateCarousel (autoplay false), AffiliateDialog, af-product card styling and INR formatter. No payments, wallet, order or API integration. No auth, route, layout, tutorial, trending-card or banner implementation changed. No commit or push.

## Screenshots
Actual desktop selection, review drawer and mobile captures returned inline by browser tool. Saving via its filePath parameter was rejected by that tool's workspace-root mapping; inline capture worked.

Screenshot follow-up: saved actual browser-returned image data as desktop.png and mobile.png using the workspace filesystem tool.
