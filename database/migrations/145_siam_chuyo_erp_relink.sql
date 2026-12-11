-- Migration 145: Siam Chuyo keeps one customer record, now linked to its current ERP customer.
--
-- The app customer SCY (id 132, SIAM CHUYO CO., LTD.) carries the inquiry, estimate, project, contacts and site of the
-- customer, and is linked to ERP customer 1022 (code CUS-0100), which the ERP has closed, so the app hid it. The ERP's
-- live record for the same company is customer 1381 (code CUS-0459, Siam Chuyo Co., Ltd., tax ID 0105545121993). It
-- waited in the "match unclear" queue because it resembles SCY, and on 2026-12-11 it was settled with "add new", which
-- made customer 4237 with no work on it. The owner then chose (2026-12-11, "ย้าย ERP ไป SCY") one record:
--
--   customers 132    linked to ERP 1381 / CUS-0459, active again, ERP names; its code SCY and its work stay as they are.
--   customers 4237   the duplicate: unlinked from the ERP, closed and deleted (soft), so no picker lists it.
--
-- The closed ERP record 1022 is left unlinked; the ERP sync skips closed records it has no app record for, so nothing
-- comes back. The screen cannot do this (a linked record cannot be linked again, an ERP customer cannot be deleted).
--
-- Guarded: it acts only while both records are exactly as described and the duplicate has no work, contact or site on
-- it; otherwise it changes nothing (and writes no audit row). Running it again changes nothing.
--
-- To undo: database/rollback/145_siam_chuyo_erp_relink.rollback.sql
SET XACT_ABORT ON;
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version = 145 AND name <> N'Siam Chuyo ERP relink')
    THROW 51146, 'Schema version 145 is already used by another migration.', 1;
IF NOT EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version = 144)
    THROW 51147, 'Migration 144 must be applied before migration 145.', 1;
GO

BEGIN TRANSACTION;

DECLARE @keep bigint = 132, @duplicate bigint = 4237, @erpKey nvarchar(50) = N'1381';

IF EXISTS (SELECT 1 FROM dbo.customers WHERE id = @keep AND erp_customer_id = N'1022' AND deleted_at IS NULL)
   AND EXISTS (SELECT 1 FROM dbo.customers WHERE id = @duplicate AND erp_customer_id = @erpKey AND deleted_at IS NULL)
   AND EXISTS (SELECT 1 FROM dbo.erp_customers WHERE customer_id = @erpKey AND is_active = 1)
   AND NOT EXISTS (SELECT 1 FROM dbo.inquiries WHERE customer_id = @duplicate OR end_user_customer_id = @duplicate)
   AND NOT EXISTS (SELECT 1 FROM dbo.estimates WHERE customer_id = @duplicate)
   AND NOT EXISTS (SELECT 1 FROM dbo.projects WHERE customer_id = @duplicate OR end_user_customer_id = @duplicate)
   AND NOT EXISTS (SELECT 1 FROM dbo.crm_opportunities WHERE customer_id = @duplicate)
   AND NOT EXISTS (SELECT 1 FROM dbo.customer_sites WHERE customer_id = @duplicate)
BEGIN
    DECLARE @actor bigint = (SELECT created_by FROM dbo.customers WHERE id = @duplicate);
    DECLARE @before nvarchar(max) = (SELECT id, code, name, erp_customer_id, erp_customer_code, is_active FROM dbo.customers
        WHERE id IN (@keep, @duplicate) FOR JSON PATH);

    -- The duplicate lets go of the ERP link first: the link is unique.
    UPDATE dbo.customers
    SET erp_customer_id = NULL, erp_customer_code = NULL, is_active = 0, deleted_at = SYSUTCDATETIME(),
        updated_by = @actor, updated_at = SYSUTCDATETIME()
    WHERE id = @duplicate;

    UPDATE c
    SET erp_customer_id = e.customer_id, erp_customer_code = e.customer_code, is_active = 1,
        name = CASE WHEN e.name_en <> N'' THEN e.name_en WHEN e.name_th <> N'' THEN e.name_th ELSE c.name END,
        name_th = CASE WHEN e.name_th <> N'' THEN e.name_th ELSE c.name_th END,
        name_en = CASE WHEN e.name_en <> N'' THEN e.name_en ELSE c.name_en END,
        updated_by = @actor, updated_at = SYSUTCDATETIME()
    FROM dbo.customers c JOIN dbo.erp_customers e ON e.customer_id = @erpKey
    WHERE c.id = @keep;

    UPDATE dbo.erp_customers SET match_state = N'DONE', review_ids = NULL WHERE customer_id = @erpKey;

    INSERT dbo.audit_log(actor_id, entity_type, entity_id, entity_no, action, before_json, after_json, reason)
    SELECT @actor, N'Customer', @keep, code, N'Linked to ERP', @before,
        (SELECT id, code, name, erp_customer_id, erp_customer_code, is_active FROM dbo.customers WHERE id IN (@keep, @duplicate) FOR JSON PATH),
        N'Migration 145: SCY takes ERP customer CUS-0459; duplicate customer 4237 removed (owner 2026-12-11).'
    FROM dbo.customers WHERE id = @keep;
END

COMMIT TRANSACTION;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.schema_versions WHERE version = 145)
    INSERT INTO dbo.schema_versions(version, name) VALUES (145, N'Siam Chuyo ERP relink');
GO
