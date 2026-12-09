# approval-inbox

[Module](../modules/dashboard.md) · [Index](../../../AGENTS.md)

Evidence: source snapshot `fbe2e373`; generated, do not edit. [backend-node/src/routes/approval-inbox.ts](<../../../backend-node/src/routes/approval-inbox.ts>). Ranges are hints: search symbol after edits.

## API operations

| Method | Path | Source lines |
|---|---|---|
| GET | `/api/v1/approvals/inbox` | 44–74 |

## Named functions

| Symbol | Source | Lines |
|---|---|---|
| `text` | [backend-node/src/routes/approval-inbox.ts](<../../../backend-node/src/routes/approval-inbox.ts>) | 17–17 |
| `optionalText` | [backend-node/src/routes/approval-inbox.ts](<../../../backend-node/src/routes/approval-inbox.ts>) | 18–18 |
| `stamp` | [backend-node/src/routes/approval-inbox.ts](<../../../backend-node/src/routes/approval-inbox.ts>) | 19–23 |
| `day` | [backend-node/src/routes/approval-inbox.ts](<../../../backend-node/src/routes/approval-inbox.ts>) | 24–24 |
| `joined` | [backend-node/src/routes/approval-inbox.ts](<../../../backend-node/src/routes/approval-inbox.ts>) | 25–25 |
| `registerApprovalInboxRoutes` | [backend-node/src/routes/approval-inbox.ts](<../../../backend-node/src/routes/approval-inbox.ts>) | 43–75 |
| `logFailure` | [backend-node/src/routes/approval-inbox.ts](<../../../backend-node/src/routes/approval-inbox.ts>) | 77–79 |
| `estimateItems` | [backend-node/src/routes/approval-inbox.ts](<../../../backend-node/src/routes/approval-inbox.ts>) | 82–115 |
| `purchaseItems` | [backend-node/src/routes/approval-inbox.ts](<../../../backend-node/src/routes/approval-inbox.ts>) | 118–146 |
| `planItems` | [backend-node/src/routes/approval-inbox.ts](<../../../backend-node/src/routes/approval-inbox.ts>) | 149–225 |
| `signItems` | [backend-node/src/routes/approval-inbox.ts](<../../../backend-node/src/routes/approval-inbox.ts>) | 228–265 |

## Direct local dependencies

- [backend-node/src/config.ts](<../../../backend-node/src/config.ts>)
- [backend-node/src/db.ts](<../../../backend-node/src/db.ts>)
- [backend-node/src/business-date.ts](<../../../backend-node/src/business-date.ts>)
- [backend-node/src/http.ts](<../../../backend-node/src/http.ts>)
- [backend-node/src/estimate-review.ts](<../../../backend-node/src/estimate-review.ts>)
- [backend-node/src/leader-scope.ts](<../../../backend-node/src/leader-scope.ts>)
- [backend-node/src/project-scope.ts](<../../../backend-node/src/project-scope.ts>)
- [backend-node/src/user-roles.ts](<../../../backend-node/src/user-roles.ts>)
- [backend-node/src/types.ts](<../../../backend-node/src/types.ts>)
- [backend-node/src/users.ts](<../../../backend-node/src/users.ts>)
- [backend-node/src/approval-inbox-model.ts](<../../../backend-node/src/approval-inbox-model.ts>)
- [backend-node/src/routes/purchase-requisitions.ts](<../../../backend-node/src/routes/purchase-requisitions.ts>)

## SQL references (literal scan, not a complete schema or write-set)

`dbo.audit_log`, `dbo.customers`, `dbo.document_files`, `dbo.estimates`, `dbo.inquiries`, `dbo.mat_prs`, `dbo.project_members`, `dbo.project_purchase_units`, `dbo.projects`, `dbo.resource_tasks`, `dbo.schedule_tasks`, `dbo.schedule_updates`, `dbo.sign_requests`, `dbo.sign_steps`, `dbo.signable_documents`, `dbo.user_effective_permissions`, `dbo.user_effective_roles`, `dbo.users`

## Change boundary

Read the selected handler and helpers it calls, then its caller in api-client.ts. Verify permission checks, record scope, transaction, rowVersion and audit on that path; a route name alone does not prove authorization. Dynamic routes/SQL, helper side effects and runtime config require source inspection.
