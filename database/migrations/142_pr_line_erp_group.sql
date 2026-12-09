-- Migration 142: the ERP PR a line of an approved request went on, when its supplier was known.
--
-- The ERP team (2026-12-08, PEGASUS_ERP_BUY_LIST_OR_PR_TH.md) asked that an approved request goes to the ERP by
-- whether its supplier is known. The owner chose a supplier per line (2026-12-09):
--   - lines with a supplier the ERP knows go on one ERP PR per supplier (purchase_request_create);
--   - the other lines go to the project's Purchase list (project_purchase_items_add), each with its line_ref.
--
--   mat_pr_lines.erp_group_ref   the external_ref of the ERP PR the line went on (<request erp_ref>-S<supplier id>);
--                                NULL for a line in the Purchase list, and for every line of a request sent as one PR.
--
-- Nothing else changes: requests already in the ERP keep their path. Running this again changes nothing.
--
-- To undo: database/rollback/142_pr_line_erp_group.rollback.sql
SET XACT_ABORT ON;
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version = 142 AND name <> N'PR line ERP group')
    THROW 51421, 'Schema version 142 is already used by another migration.', 1;
IF NOT EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version = 141)
    THROW 51142, 'Migration 141 must be applied before migration 142.', 1;
GO

BEGIN TRANSACTION;

IF COL_LENGTH(N'dbo.mat_pr_lines', N'erp_group_ref') IS NULL
    ALTER TABLE dbo.mat_pr_lines ADD erp_group_ref nvarchar(100) NULL;

COMMIT TRANSACTION;
GO

BEGIN TRANSACTION;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_mat_pr_lines_erp_group_ref' AND object_id = OBJECT_ID(N'dbo.mat_pr_lines'))
    EXEC sys.sp_executesql N'CREATE INDEX IX_mat_pr_lines_erp_group_ref ON dbo.mat_pr_lines(pr_id, erp_group_ref) WHERE erp_group_ref IS NOT NULL;';

COMMIT TRANSACTION;
GO

-- The API runs as iot_team_app_role, which may update only named columns of dbo.mat_pr_lines (migration 112).
IF DATABASE_PRINCIPAL_ID(N'iot_team_app_role') IS NOT NULL
    GRANT UPDATE (erp_group_ref) ON OBJECT::dbo.mat_pr_lines TO [iot_team_app_role];
GO

IF NOT EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version = 142)
    INSERT INTO dbo.schema_versions(version, name) VALUES (142, N'PR line ERP group');
GO
