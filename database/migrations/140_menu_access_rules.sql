-- Per-menu audience restrictions. No rows means the current permissions decide as before.
SET XACT_ABORT ON;
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version = 140 AND name <> N'Menu access by team and level')
    THROW 51401, 'Schema version 140 is already used by another migration.', 1;
IF NOT EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version = 139)
    THROW 51402, 'Migration 139 must be applied before migration 140.', 1;
GO

BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.menu_access_rules', N'U') IS NULL
    CREATE TABLE dbo.menu_access_rules (
        id bigint IDENTITY(1,1) NOT NULL CONSTRAINT PK_menu_access_rules PRIMARY KEY,
        view_key nvarchar(64) NOT NULL CONSTRAINT UQ_menu_access_rules_view UNIQUE,
        teams_json nvarchar(max) NOT NULL CONSTRAINT CK_menu_access_rules_teams CHECK (ISJSON(teams_json) = 1 AND LEFT(teams_json, 1) = N'['),
        levels_json nvarchar(max) NOT NULL CONSTRAINT CK_menu_access_rules_levels CHECK (ISJSON(levels_json) = 1 AND LEFT(levels_json, 1) = N'['),
        row_version rowversion NOT NULL
    );

IF DATABASE_PRINCIPAL_ID(N'iot_team_app_role') IS NOT NULL
    GRANT SELECT, INSERT, UPDATE ON OBJECT::dbo.menu_access_rules TO [iot_team_app_role];

IF NOT EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version = 140)
    INSERT dbo.schema_versions(version, name) VALUES (140, N'Menu access by team and level');

COMMIT TRANSACTION;
GO
