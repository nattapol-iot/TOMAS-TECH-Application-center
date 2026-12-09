-- Migration 144: a PR line marked "no QT yet".
--
-- When the project has customer quotation (QT) lines in the ERP, every line of an ERP PR made through MCP must name one
-- (purchasing_project_quotation_lines_list, pr-quotation-line-links.md). The owner asked (2026-12-09) that a line not on any
-- QT can say so instead. Such a line goes to the project's Purchase list (project_purchase_items_add), where QT links are
-- not required; Purchasing links it when the ERP PR or PO is made.
--
--   mat_pr_lines.no_quotation   1 when the requester said the line has no QT yet; 0 otherwise (every existing line).
--
-- Lines are written only when a request is saved, so the API role needs no new grant. Running this again changes nothing.
--
-- To undo: database/rollback/144_pr_line_no_quotation.rollback.sql
SET XACT_ABORT ON;
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version = 144 AND name <> N'PR line without QT')
    THROW 51144, 'Schema version 144 is already used by another migration.', 1;
IF NOT EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version = 143)
    THROW 51145, 'Migration 143 must be applied before migration 144.', 1;
GO

BEGIN TRANSACTION;

IF COL_LENGTH(N'dbo.mat_pr_lines', N'no_quotation') IS NULL
    ALTER TABLE dbo.mat_pr_lines ADD no_quotation bit NOT NULL CONSTRAINT DF_mat_pr_lines_no_quotation DEFAULT (0);

COMMIT TRANSACTION;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version = 144)
    INSERT INTO dbo.schema_versions(version, name) VALUES (144, N'PR line without QT');
GO
