# View All Rewards drawer fix — verification

## Root cause and rendered route
Tested the actual original /dashboard route using the existing authorized local QA demo session (reward-qa@example.test). This is the original authenticated dashboard layout with its client-side local demo session, not /dashboard-preview and not a backend authentication validation.

View all rewards directly set MemberRewardStore view=all and rendered the legacy AffiliateDialog children. There was one active reward component, a correct import and a loaded stylesheet. No evidence of caching caused the problem.

The old browse markup had no header/content/footer regions. The shared modal scrolled the entire panel. The close selector lost to the higher-specificity global index.css button:not(...) rule and computed to position:relative, taking space in normal flow. Its 44px button plus 40px drawer top padding created the large heading gap. The panel also inherited 4px backdrop blur. Shared af-product styles additionally coupled drawer cards to catalog card/container behavior.

## Computed-style evidence
| Property | Before | After |
| --- | --- | --- |
| Drawer padding | 40px 24px 24px | 0px |
| Drawer overflow | auto | hidden |
| Close position | relative | absolute |
| Close offsets | 12px 12px -12px -12px | approximately 14.67px from top/right |
| Product region min-height | No independent region | 0px |
| Product region overflow-y | No independent region | auto |
| Backdrop filter | blur(4px) | none |
| Desktop heading top gap | Close button in normal flow plus top padding | 23px including border |

## Implementation
RewardBrowseDrawer is now wired into the actual all/fits branches of MemberRewardStore. It reuses AffiliateDialog for native modal semantics, locking and restoration. Its three regions are a compact header, independently scrolling product area and persistent basket footer. Browse-only styles have sufficient specificity to own the close button and panel geometry without changing shared modal/global CSS.

Header: Choose your rewards, exclusive member subtitle, single DEMO indicator, 599 allowance, selected/remaining totals and live progress. Existing catalog-derived categories and Fits Balance filter sit inside the scrollable body, preserving product space on short screens. No existing reward search component was available, so no new search service was added.

Footer: selected count, selected total, remaining allowance and Review Basket. Empty review is disabled. Review Basket routes into the existing review/confirmation UI. There is no duplicate selection state: selectedIds and totals come from MemberRewardStore, and existing toggleReward/saveSelection remain unchanged. Drawer-local state is limited to its category filter and closing animation.

Cards reuse existing render logic, IDs, prices and SVGs. Browse cards omit the unrelated af-product class; no catalog or main reward-card styles are changed. Full names wrap naturally. Disabled Adds retain contextual over-allowance explanations. Desktop uses three columns, tablet two, mobile two where practical and one at 320px.

Entrance 250ms, overlay fade 180ms, card selection 180ms, progress 250ms and exit 200ms. Reduced-motion rules disable these effects and close immediately when the preference is active. The desktop drawer is 760px wide, tablets 85vw and phones full viewport with safe-area-aware header/footer.

## Modified files
- src/Pages/Dashboard/reward-store/MemberRewardStore.jsx — wire the browse component, remove unreachable legacy browse JSX, preserve review and selection ownership.
- src/Pages/Dashboard/reward-store/RewardBrowseDrawer.jsx — actual browse layout rendered from View All Rewards/matching picks.
- src/Pages/Dashboard/reward-store/RewardBrowseDrawer.css — browse-only layout, card, responsive and motion rules.

member-reward-store.css, rewardStoreModel.js, shared AffiliateDialog, dashboard placement, main reward banner/carousel/basket markup, Trending, Product Details, tutorials, header/sidebar/footer, auth/routing and API code were not edited.

## Responsive browser checks
All requested widths were executed: 320x568, 375x667, 390x844, 430x932, 768x1024, 820x1180, 1024x768, 1280x720, 1366x768, 1440x900 and 1920x1080.

All final checks passed drawer containment, top-right close placement, visible footer, no horizontal page/drawer overflow, and fixed header/footer while products scrolled. Outer scrollTop remained zero. Scroll region is the only vertical overflow owner inside the drawer; no nested grid scrollbar. At 320px product area retained 362px of usable height. The heading top gap was 15px at short 320px, 19px on other phones and 23px on desktop/tablet.

The initial 1024px measurement used three columns. A final tablet-specific rule was then applied and rechecked: two columns, no horizontal overflow, footer visible. Raw measurements and this final retest are in browser-results.json. Emulation changes between mobile/desktop reload the page; final runs reopened the actual drawer after such switches. The earlier run that did not reopen on reload produced null-element errors and was discarded, not counted as a layout pass.

## Selection and review tests
- Empty basket: Review Basket disabled.
- 299 + 299 = 598: header/footer and main section all showed 598 selected / 1 remaining; ten unaffordable Adds disabled.
- Attempted disabled 300 addition did not change the two selected products.
- Remove second 299, add 300: exact 599 / 0, synchronized with the main section.
- Remove 300: 299 / 300 restored everywhere.
- Closing/reopening retained the 299 selection.
- Fits Balance returned six eligible choices: 299, 300, 199, 99, 149 and 249.
- Review Basket opened Review your reward picks, showed 299 total and 300 unused, with the existing Confirm Demo Selection action enabled.
- No simulated claim was automatically submitted during this fix.
- Existing model suite: 12 checks passed, covering calculations, persistence, account isolation, invalid IDs, duplicate normalization and claimed-state immutability.

## Accessibility and regression checks
Native :modal state and initial close-button focus verified. Shift+Tab wraps from close to Review Basket. Escape closes and restores focus to the original View All Rewards trigger. Background root scroll lock applied and restored. Header totals announce selection changes. Focus outlines and 44px action/close targets present.

Loaded reduced-motion rules were temporarily activated in-browser: computed drawer animation was none and card transition duration 0s; original media conditions then restored. This validates declarations; OS-level preference emulation was not available. Full screen-reader/axe/contrast audits and physical-device gestures were not performed.

Original Product details modal and tutorial guide still opened with their own classes after the reward drawer closed. Main reward selected value remained synchronized; selection model, account-scoped storage and mock gate unchanged.

## Lint, build and console
npm run lint: passed, existing repository warnings, no new drawer warnings.
npm run build: passed, existing >500kB bundle-size warning.
node artifacts/reward-store/model.test.mjs: 12 checks passed.
Browser console after final regression checks: no errors or warnings.

## Screenshots and remaining limitations
before.png: actual pre-fix drawer at 768x1024.
desktop-after.png: actual final drawer at 1920x1080.
tablet-after.png: actual final drawer at 820x1180.
mobile-after.png: actual final drawer at 390x844.

No backend login/API verification was performed; the authorized local demo session was used. Real device gestures, native browser zoom and OS reduced-motion were not tested. The existing review dialog layout was preserved rather than redesigned. No unrelated styles were modified.

No commit, push, merge or deployment performed.
