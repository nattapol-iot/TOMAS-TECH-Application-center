# module-templates

[Module](../modules/templates.md) · [Index](../../../AGENTS.md)

Evidence: source snapshot `5e81eabf`; generated, do not edit. [backend-node/src/routes/module-templates.ts](<../../../backend-node/src/routes/module-templates.ts>). Ranges are hints: search symbol after edits.

## API operations

| Method | Path | Source lines |
|---|---|---|
| GET | `/api/v1/module-templates` | 255–303 |
| GET | `/api/v1/module-templates/:id` | 305–369 |
| POST | `/api/v1/module-templates` | 371–407 |
| PUT | `/api/v1/module-templates/:id` | 409–463 |
| POST | `/api/v1/module-templates/:id/retire` | 467–493 |
| POST | `/api/v1/module-templates/from-estimate` | 497–583 |

## Named functions

| Symbol | Source | Lines |
|---|---|---|
| `validation` | [backend-node/src/routes/module-templates.ts](<../../../backend-node/src/routes/module-templates.ts>) | 54–56 |
| `templateCode` | [backend-node/src/routes/module-templates.ts](<../../../backend-node/src/routes/module-templates.ts>) | 58–64 |
| `categoryCode` | [backend-node/src/routes/module-templates.ts](<../../../backend-node/src/routes/module-templates.ts>) | 66–70 |
| `decimal` | [backend-node/src/routes/module-templates.ts](<../../../backend-node/src/routes/module-templates.ts>) | 72–81 |
| `parseLine` | [backend-node/src/routes/module-templates.ts](<../../../backend-node/src/routes/module-templates.ts>) | 83–102 |
| `parseTemplate` | [backend-node/src/routes/module-templates.ts](<../../../backend-node/src/routes/module-templates.ts>) | 104–122 |
| `assertLaborPackageUsable` | [backend-node/src/routes/module-templates.ts](<../../../backend-node/src/routes/module-templates.ts>) | 126–133 |
| `assertSuppliersUsable` | [backend-node/src/routes/module-templates.ts](<../../../backend-node/src/routes/module-templates.ts>) | 135–147 |
| `replaceLines` | [backend-node/src/routes/module-templates.ts](<../../../backend-node/src/routes/module-templates.ts>) | 149–176 |
| `dateOnlyText` | [backend-node/src/routes/module-templates.ts](<../../../backend-node/src/routes/module-templates.ts>) | 203–206 |
| `mapTemplate` | [backend-node/src/routes/module-templates.ts](<../../../backend-node/src/routes/module-templates.ts>) | 208–233 |
| `registerModuleTemplateRoutes` | [backend-node/src/routes/module-templates.ts](<../../../backend-node/src/routes/module-templates.ts>) | 254–584 |

## Direct local dependencies

- [backend-node/src/audit.ts](<../../../backend-node/src/audit.ts>)
- [backend-node/src/db.ts](<../../../backend-node/src/db.ts>)
- [backend-node/src/errors.ts](<../../../backend-node/src/errors.ts>)
- [backend-node/src/http.ts](<../../../backend-node/src/http.ts>)
- [backend-node/src/users.ts](<../../../backend-node/src/users.ts>)

## SQL references (literal scan, not a complete schema or write-set)

`dbo.cost_items`, `dbo.estimates`, `dbo.labor_packages`, `dbo.module_template_lines`, `dbo.module_templates`, `dbo.suppliers`, `dbo.users`

## Change boundary

Read the selected handler and helpers it calls, then its caller in api-client.ts. Verify permission checks, record scope, transaction, rowVersion and audit on that path; a route name alone does not prove authorization. Dynamic routes/SQL, helper side effects and runtime config require source inspection.
