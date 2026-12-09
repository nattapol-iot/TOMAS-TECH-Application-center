-- Undo of migration 142: the ERP PR a line of an approved request went on.
--
-- Run by hand, on a database at schema version 142, after a backup, and together with a release of
-- the API from before migration 142. Lines that went on ERP PRs per supplier lose which PR they are on;
-- the ERP still holds those PRs, and Purchasing goes on with them there. The deploy workflow never runs
-- this file. Running it on a database that is not at 142 changes nothing.

SET XACT_ABORT ON;
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version > 142)
    THROW 51942, 'Roll back the migrations after 142 first.', 1;
GO

IF EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version = 142)
BEGIN
    BEGIN TRANSACTION;
    IF DATABASE_PRINCIPAL_ID(N'iot_team_app_role') IS NOT NULL AND COL_LENGTH(N'dbo.mat_pr_lines', N'erp_group_ref') IS NOT NULL
        EXEC sys.sp_executesql N'REVOKE UPDATE (erp_group_ref) ON OBJECT::dbo.mat_pr_lines FROM [iot_team_app_role];';
    IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_mat_pr_lines_erp_group_ref' AND object_id = OBJECT_ID(N'dbo.mat_pr_lines'))
        DROP INDEX IX_mat_pr_lines_erp_group_ref ON dbo.mat_pr_lines;
    IF COL_LENGTH(N'dbo.mat_pr_lines', N'erp_group_ref') IS NOT NULL
        EXEC sys.sp_executesql N'ALTER TABLE dbo.mat_pr_lines DROP COLUMN erp_group_ref;';
    DELETE FROM dbo.schema_versions WHERE version = 142;
    COMMIT TRANSACTION;
END;
GO
