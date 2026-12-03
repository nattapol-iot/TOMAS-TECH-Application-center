-- References to Pegasus ERP quotation lines. Existing PRs have no saved links.
SET XACT_ABORT ON;
SET NOCOUNT ON;
GO

IF EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version=141 AND name<>N'PR quotation line links')
    THROW 51411, 'Schema version 141 is already used by another migration.', 1;
IF NOT EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version=140)
    THROW 51412, 'Migration 140 must be applied before migration 141.', 1;
GO

BEGIN TRANSACTION;

IF COL_LENGTH(N'dbo.mat_pr_lines', N'quotation_line_ids_json') IS NULL
    ALTER TABLE dbo.mat_pr_lines ADD quotation_line_ids_json nvarchar(max) NULL
        CONSTRAINT CK_mat_pr_lines_quotation_line_ids CHECK (
            quotation_line_ids_json IS NULL OR (ISJSON(quotation_line_ids_json)=1 AND LEFT(quotation_line_ids_json,1)=N'[')
        );

IF NOT EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version=141)
    INSERT INTO dbo.schema_versions(version,name) VALUES (141,N'PR quotation line links');

COMMIT TRANSACTION;
GO
