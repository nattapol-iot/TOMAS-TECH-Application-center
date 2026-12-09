-- Undo of migration 144: a PR line marked "no QT yet".
--
-- Run by hand, on a database at schema version 144, after a backup, and together with a release of the API from before
-- migration 144. Lines marked "no QT yet" lose the mark and count as not linked again: a draft must link them before it is
-- submitted. Lines already sent to the ERP are not affected. The deploy workflow never runs this file. Running it on a
-- database that is not at 144 changes nothing.

SET XACT_ABORT ON;
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version > 144)
    THROW 51146, 'Roll back the migrations after 144 first.', 1;
GO

IF EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version = 144)
BEGIN
    BEGIN TRANSACTION;
    IF EXISTS (SELECT 1 FROM sys.default_constraints WHERE name = N'DF_mat_pr_lines_no_quotation' AND parent_object_id = OBJECT_ID(N'dbo.mat_pr_lines'))
        ALTER TABLE dbo.mat_pr_lines DROP CONSTRAINT DF_mat_pr_lines_no_quotation;
    IF COL_LENGTH(N'dbo.mat_pr_lines', N'no_quotation') IS NOT NULL
        EXEC sys.sp_executesql N'ALTER TABLE dbo.mat_pr_lines DROP COLUMN no_quotation;';
    DELETE FROM dbo.schema_versions WHERE version = 144;
    COMMIT TRANSACTION;
END;
GO
