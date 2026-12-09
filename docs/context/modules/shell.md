# Application shell / Login / Profile

[Context index](../../../AGENTS.md) · [Architecture](../ARCHITECTURE.md) · [Change guide](../WORKFLOW.md)

เมนู ภาษา session bootstrap และโปรไฟล์

Evidence: snapshot `867b50b4`; source map, not a live availability claim. Test candidates use filename matching and are not exhaustive coverage.

## Read only the operation you change

- [auth-tmt-id API and function map](../api/auth-tmt-id.md) — registered in Node app
- [bootstrap API and function map](../api/bootstrap.md) — registered in Node app

## UI function locator

Shared screens contain other modules: use the symbol and line range instead of reading the whole file.

| Symbol | Source | Lines |
|---|---|---|
| `navItemAllowed` | [app/system/ProductionApp.tsx](<../../../app/system/ProductionApp.tsx>) | 310–323 |
| `landingView` | [app/system/ProductionApp.tsx](<../../../app/system/ProductionApp.tsx>) | 326–330 |
| `navView` | [app/system/ProductionApp.tsx](<../../../app/system/ProductionApp.tsx>) | 332–332 |
| `tabFamily` | [app/system/ProductionApp.tsx](<../../../app/system/ProductionApp.tsx>) | 336–340 |
| `allowedViews` | [app/system/ProductionApp.tsx](<../../../app/system/ProductionApp.tsx>) | 349–364 |
| `projectTabOf` | [app/system/ProductionApp.tsx](<../../../app/system/ProductionApp.tsx>) | 386–402 |
| `KEEP_PREFERRED` | [app/system/ProductionApp.tsx](<../../../app/system/ProductionApp.tsx>) | 405–405 |
| `projectPageOf` | [app/system/ProductionApp.tsx](<../../../app/system/ProductionApp.tsx>) | 406–411 |
| `projectPagePath` | [app/system/ProductionApp.tsx](<../../../app/system/ProductionApp.tsx>) | 412–412 |
| `ceoFocusOf` | [app/system/ProductionApp.tsx](<../../../app/system/ProductionApp.tsx>) | 414–417 |
| `ProductionApp` | [app/system/ProductionApp.tsx](<../../../app/system/ProductionApp.tsx>) | 422–1940 |
| `ProductionLogin` | [app/system/ProductionApp.tsx](<../../../app/system/ProductionApp.tsx>) | 1942–2076 |
| `myWorkNeedsAttention` | [app/system/ProductionApp.tsx](<../../../app/system/ProductionApp.tsx>) | 2079–2081 |
| `badgeFor` | [app/system/ProductionApp.tsx](<../../../app/system/ProductionApp.tsx>) | 2089–2096 |
| `ScreenLoading` | [app/system/production/LazyScreens.tsx](<../../../app/system/production/LazyScreens.tsx>) | 27–77 |
| `initials` | [app/system/production/ProfileScreen.tsx](<../../../app/system/production/ProfileScreen.tsx>) | 26–36 |
| `permissionVerb` | [app/system/production/ProfileScreen.tsx](<../../../app/system/production/ProfileScreen.tsx>) | 38–41 |
| `ProductionProfile` | [app/system/production/ProfileScreen.tsx](<../../../app/system/production/ProfileScreen.tsx>) | 43–199 |

## Domain helpers / direct dependencies

- [backend-node/src/tmt-id/callback-guard.ts](<../../../backend-node/src/tmt-id/callback-guard.ts>)
- [backend-node/src/tmt-id/constants.ts](<../../../backend-node/src/tmt-id/constants.ts>)
- [backend-node/src/tmt-id/next-path.ts](<../../../backend-node/src/tmt-id/next-path.ts>)
- [backend-node/src/tmt-id/runtime.ts](<../../../backend-node/src/tmt-id/runtime.ts>)
- [backend-node/src/tmt-id/user-provisioning.ts](<../../../backend-node/src/tmt-id/user-provisioning.ts>)
- [backend-node/src/tmt-id/types.ts](<../../../backend-node/src/tmt-id/types.ts>)
- [backend-node/src/tmt-id/token-vault.ts](<../../../backend-node/src/tmt-id/token-vault.ts>)
- [backend-node/src/erp-purchasing.ts](<../../../backend-node/src/erp-purchasing.ts>)
- [backend-node/src/routes/menu-access.ts](<../../../backend-node/src/routes/menu-access.ts>)
- [backend-node/src/menu-access-model.ts](<../../../backend-node/src/menu-access-model.ts>)
- [backend-node/src/master-data/services.ts](<../../../backend-node/src/master-data/services.ts>)
- [backend-node/src/team-scope.ts](<../../../backend-node/src/team-scope.ts>)
- [backend-node/src/routes/sales-customers.ts](<../../../backend-node/src/routes/sales-customers.ts>)
- [app/system/dialogs.ts](<../../../app/system/dialogs.ts>)
- [app/system/production/ExecutiveDashboard.tsx](<../../../app/system/production/ExecutiveDashboard.tsx>)
- [backend-node/src/executive-dashboard-model.ts](<../../../backend-node/src/executive-dashboard-model.ts>)
- [backend-node/src/engineering-rate-access.ts](<../../../backend-node/src/engineering-rate-access.ts>)
- [backend-node/src/project-cost-model.ts](<../../../backend-node/src/project-cost-model.ts>)
- [backend-node/src/project-create-access.ts](<../../../backend-node/src/project-create-access.ts>)
- [app/system/use-activity-presence.ts](<../../../app/system/use-activity-presence.ts>)
- [lib/remembered-view.ts](<../../../lib/remembered-view.ts>)
- [app/system/screen-link.ts](<../../../app/system/screen-link.ts>)
- [lib/estimate-ux.ts](<../../../lib/estimate-ux.ts>)
- [lib/my-work.ts](<../../../lib/my-work.ts>)
- [lib/notification-rows.ts](<../../../lib/notification-rows.ts>)
- [app/system/Brand.tsx](<../../../app/system/Brand.tsx>)
- [app/system/auth-client.ts](<../../../app/system/auth-client.ts>)
- [app/system/api-origin.ts](<../../../app/system/api-origin.ts>)
- [app/system/api-client.ts](<../../../app/system/api-client.ts>)
- [app/system/approvers.ts](<../../../app/system/approvers.ts>)
- [app/system/approval-inbox-client.ts](<../../../app/system/approval-inbox-client.ts>)
- [app/system/team-test-client.ts](<../../../app/system/team-test-client.ts>)
- [app/system/tmt-id.constants.ts](<../../../app/system/tmt-id.constants.ts>)
- [app/system/tmt-id-client.ts](<../../../app/system/tmt-id-client.ts>)
- [app/system/sign-in-mode.constants.ts](<../../../app/system/sign-in-mode.constants.ts>)
- [app/system/production/production-login-copy.ts](<../../../app/system/production/production-login-copy.ts>)
- [app/system/production/ProductionLogin.types.ts](<../../../app/system/production/ProductionLogin.types.ts>)
- [app/system/tmt-id.types.ts](<../../../app/system/tmt-id.types.ts>)
- [app/system/product.ts](<../../../app/system/product.ts>)
- [app/system/ui.tsx](<../../../app/system/ui.tsx>)
- [app/system/i18n.ts](<../../../app/system/i18n.ts>)
- [app/system/production/CoreScreens.tsx](<../../../app/system/production/CoreScreens.tsx>)
- [app/system/production/PlanningPricingScreens.tsx](<../../../app/system/production/PlanningPricingScreens.tsx>)
- [app/system/production/SigningScreens.tsx](<../../../app/system/production/SigningScreens.tsx>)
- [app/system/production/AdminAnalyticsScreens.tsx](<../../../app/system/production/AdminAnalyticsScreens.tsx>)
- [app/system/production/ProfileScreen.tsx](<../../../app/system/production/ProfileScreen.tsx>)
- [app/system/production/SupportScreens.tsx](<../../../app/system/production/SupportScreens.tsx>)
- [app/system/production/EmployeeManualScreen.tsx](<../../../app/system/production/EmployeeManualScreen.tsx>)
- [app/system/support-copy.ts](<../../../app/system/support-copy.ts>)
- [app/system/production/EstimateLook.tsx](<../../../app/system/production/EstimateLook.tsx>)
- [app/system/production/SalesLook.tsx](<../../../app/system/production/SalesLook.tsx>)
- [app/system/production/ProjectScope.tsx](<../../../app/system/production/ProjectScope.tsx>)
- [app/system/production/guide-catalog.ts](<../../../app/system/production/guide-catalog.ts>)
- [app/system/production/LazyScreens.tsx](<../../../app/system/production/LazyScreens.tsx>)
- [app/system/production/HubTabs.tsx](<../../../app/system/production/HubTabs.tsx>)
- [app/system/production/CrmScreens.tsx](<../../../app/system/production/CrmScreens.tsx>)
- [app/system/LocalizedText.tsx](<../../../app/system/LocalizedText.tsx>)

## Candidate regression tests

- [tests/auth-restoration.test.mjs](<../../../tests/auth-restoration.test.mjs>)
- [tests/remembered-view.test.mjs](<../../../tests/remembered-view.test.mjs>)
- [backend-node/tests/auth.test.ts](<../../../backend-node/tests/auth.test.ts>)
- [backend-node/tests/routing.test.ts](<../../../backend-node/tests/routing.test.ts>)
- [backend-node/tests/tmt-id-token-vault.test.ts](<../../../backend-node/tests/tmt-id-token-vault.test.ts>)
- [backend-node/tests/tmt-id.test.ts](<../../../backend-node/tests/tmt-id.test.ts>)

## Client contract lookup

Search the selected API path or function in [app/system/api-client.ts](<../../../app/system/api-client.ts>); follow its screen callers. Common UI/language changes require [app/system/ui.tsx](<../../../app/system/ui.tsx>) and [app/system/i18n.ts](<../../../app/system/i18n.ts>). For SQL changes use [schema map](../SCHEMA.md).
