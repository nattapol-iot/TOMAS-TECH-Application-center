-- A module template can name the labor package that goes with it (owner 2026-12-09, phase 2 of the estimating
-- library merge). Applying the template then offers to add that package's activities in the same step. The link is
-- optional, and existing templates keep none.
SET XACT_ABORT ON;
SET NOCOUNT ON;
GO

IF EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version=143 AND name<>N'Module template labor package')
    THROW 51431, 'Schema version 143 is already used by another migration.', 1;
IF NOT EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version=142)
    THROW 51432, 'Migration 142 must be applied before migration 143.', 1;
GO

BEGIN TRANSACTION;

IF COL_LENGTH(N'dbo.module_templates', N'labor_package_id') IS NULL
    ALTER TABLE dbo.module_templates ADD labor_package_id bigint NULL
        CONSTRAINT FK_module_templates_labor_package REFERENCES dbo.labor_packages(id);

IF NOT EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version=143)
    INSERT INTO dbo.schema_versions(version,name) VALUES (143,N'Module template labor package');

COMMIT TRANSACTION;
GO
