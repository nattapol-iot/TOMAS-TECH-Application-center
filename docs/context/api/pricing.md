# pricing

[Module](../modules/pricing.md) · [Index](../../../AGENTS.md)

Evidence: source snapshot `f257538e`; generated, do not edit. [backend-node/src/routes/pricing.ts](<../../../backend-node/src/routes/pricing.ts>). Ranges are hints: search symbol after edits.

## API operations

| Method | Path | Source lines |
|---|---|---|
| GET | `/api/v1/pricing/waiting-supplier-prices` | 117–120 |
| GET | `/api/v1/pricing/estimate-prices` | 122–125 |
| GET | `/api/v1/pricing/history` | 127–200 |

## Named functions

| Symbol | Source | Lines |
|---|---|---|
| `readEstimatePriceLines` | [backend-node/src/routes/pricing.ts](<../../../backend-node/src/routes/pricing.ts>) | 70–114 |
| `registerPricingRoutes` | [backend-node/src/routes/pricing.ts](<../../../backend-node/src/routes/pricing.ts>) | 116–201 |

## Direct local dependencies

- [backend-node/src/db.ts](<../../../backend-node/src/db.ts>)
- [backend-node/src/http.ts](<../../../backend-node/src/http.ts>)
- [backend-node/src/users.ts](<../../../backend-node/src/users.ts>)

## SQL references (literal scan, not a complete schema or write-set)

`dbo.cost_items`, `dbo.customers`, `dbo.estimates`, `dbo.supplier_price_history`, `dbo.suppliers`, `dbo.users`

## Change boundary

Read the selected handler and helpers it calls, then its caller in api-client.ts. Verify permission checks, record scope, transaction, rowVersion and audit on that path; a route name alone does not prove authorization. Dynamic routes/SQL, helper side effects and runtime config require source inspection.
