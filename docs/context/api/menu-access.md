# menu-access

[Module](../modules/master.md) · [Index](../../../AGENTS.md)

Evidence: source snapshot `fbe2e373`; generated, do not edit. [backend-node/src/routes/menu-access.ts](<../../../backend-node/src/routes/menu-access.ts>). Ranges are hints: search symbol after edits.

## API operations

| Method | Path | Source lines |
|---|---|---|
| GET | `/api/v1/admin/menu-access` | 60–64 |
| PUT | `/api/v1/admin/menu-access/:view` | 66–104 |

## Named functions

| Symbol | Source | Lines |
|---|---|---|
| `menuAccessRule` | [backend-node/src/routes/menu-access.ts](<../../../backend-node/src/routes/menu-access.ts>) | 14–16 |
| `menuAudienceInput` | [backend-node/src/routes/menu-access.ts](<../../../backend-node/src/routes/menu-access.ts>) | 18–35 |
| `audienceOptions` | [backend-node/src/routes/menu-access.ts](<../../../backend-node/src/routes/menu-access.ts>) | 37–57 |
| `registerMenuAccessRoutes` | [backend-node/src/routes/menu-access.ts](<../../../backend-node/src/routes/menu-access.ts>) | 59–105 |

## Direct local dependencies

- [backend-node/src/audit.ts](<../../../backend-node/src/audit.ts>)
- [backend-node/src/db.ts](<../../../backend-node/src/db.ts>)
- [backend-node/src/errors.ts](<../../../backend-node/src/errors.ts>)
- [backend-node/src/http.ts](<../../../backend-node/src/http.ts>)
- [backend-node/src/menu-access-model.ts](<../../../backend-node/src/menu-access-model.ts>)
- [backend-node/src/team-scope.ts](<../../../backend-node/src/team-scope.ts>)
- [backend-node/src/users.ts](<../../../backend-node/src/users.ts>)

## SQL references (literal scan, not a complete schema or write-set)

`dbo.employees`, `dbo.menu_access_rules`, `dbo.users`

## Change boundary

Read the selected handler and helpers it calls, then its caller in api-client.ts. Verify permission checks, record scope, transaction, rowVersion and audit on that path; a route name alone does not prove authorization. Dynamic routes/SQL, helper side effects and runtime config require source inspection.
