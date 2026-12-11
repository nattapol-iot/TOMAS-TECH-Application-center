-- Undo of migration 145: Siam Chuyo ERP relink.
--
-- Run by hand, on a database at schema version 145, after a backup. Puts the two customer records back as they were:
-- SCY (132) linked to the closed ERP customer 1022 / CUS-0100 and hidden again, and customer 4237 restored and linked to
-- ERP customer 1381 / CUS-0459. Names on 132 stay as the ERP gave them. Work added on 132 since stays on 132. The deploy
-- workflow never runs this file. Running it on a database that is not at 145 changes nothing.

SET XACT_ABORT ON;
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version > 145)
    THROW 51148, 'Roll back the migrations after 145 first.', 1;
GO

IF EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version = 145)
BEGIN
    BEGIN TRANSACTION;

    IF EXISTS (SELECT 1 FROM dbo.customers WHERE id = 132 AND erp_customer_id = N'1381')
       AND EXISTS (SELECT 1 FROM dbo.customers WHERE id = 4237 AND erp_customer_id IS NULL AND deleted_at IS NOT NULL)
    BEGIN
        UPDATE dbo.customers SET erp_customer_id = N'1022', erp_customer_code = N'CUS-0100', is_active = 0, updated_at = SYSUTCDATETIME()
        WHERE id = 132;
        UPDATE dbo.customers SET erp_customer_id = N'1381', erp_customer_code = N'CUS-0459', is_active = 1, deleted_at = NULL, updated_at = SYSUTCDATETIME()
        WHERE id = 4237;
    END

    DELETE FROM dbo.schema_versions WHERE version = 145;
    COMMIT TRANSACTION;
END
GO
