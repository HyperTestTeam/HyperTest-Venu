# Learning Centre refinement

## Findings and implementation
Home used approved artwork and tutorialGuideData with TutorialGuideDialog. Learning Centre used separate mock cards and a one-paragraph lesson dialog, misleading Play badges and development video wording. Both now use TutorialCard, TutorialCarousel (carousel or grid layout), tutorialGuideData and TutorialGuideDialog. All six guides retain their approved artwork, introductions, four instructional steps and tips. tutorialsData now provides only a compatibility re-export of the canonical guide data, including its existing optional video fields.

Learning Centre has centred graduation-cap heading/subtitle, Learn how to earn grid, existing FAQs with earnings terminology, and a compact Contact Us shortcut. Native details/summary preserves FAQ keyboard behavior. Replay introduction remains as a quiet control because it is the sole existing introduction replay entry point. Home retains its carousel structure, drag handling, artwork and card proportions; card changes are limited to BookOpen, Read guide, centred wrapping text and full-artwork visibility. Guide headers are centred; instructions remain left-aligned. The unconfigured-video coming-soon footer was removed; no empty player appears. No new API requests, packages or backend dependencies.

## Files
Modified TutorialsPage.jsx, components/TutorialCard.jsx, components/TutorialCarousel.jsx, components/TutorialGuideDialog.jsx, components/TutorialGuideDialog.css, tutorialsData.js and ../pages/AffiliateDashboardPage.jsx (removed obsolete lesson state/handler/dialog/import).
Added LearningCentre.css, components/TutorialCard.css and this report. tutorialGuideData and its artwork remain unchanged; existing mock text is used only as preserved FAQ content.

## Verification
A compiled browser harness mounted the real Learning Centre and Home carousel components with actual shared styles. At 320, 375, 768, 1024, 1440 and 1920px: no horizontal overflow, equal card heights, respectively 1/1/2/2/3/4 grid columns, and Home track remained flex. All six cards opened their correctly titled dialogs with four steps and zero video elements. FAQ Enter interaction, Escape closing, focus restoration, 320px scrollable dialog, /dashboard/support link and Home guide opening passed. No page errors were reported. The harness approximated sidebar spacing; the full authenticated dashboard was not exercised. Temporary harness/build files were removed.

npm run test:css: 6 passed. npm run lint: passed with pre-existing unrelated warnings. Production build and pre/post CSS checks passed; existing large-bundle warning remains. Broader node --test scripts/*.test.mjs: 28 passed, 6 suites failed to load due to the existing import.meta.env access in src/Services/api.js under plain Node. These failures were not hidden or fixed outside scope.

Applied existing ECC frontend-a11y guidance for semantic controls, accordion interaction and focus management. No authentication, routes, dashboard header/sidebar/footer, backend or database changes. No commit, push or deployment.
