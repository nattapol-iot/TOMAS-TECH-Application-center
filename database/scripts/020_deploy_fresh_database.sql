:on error exit
-- SQLCMD-mode fresh deployment runner. Run from the repository root so :r paths
-- resolve consistently. Each migration is preceded by an explicit target USE.
:r database/scripts/000_create_database.sql

USE [$(DatabaseName)];
GO
:r database/migrations/001_core.sql

USE [$(DatabaseName)];
GO
:r database/migrations/002_material.sql

USE [$(DatabaseName)];
GO
:r database/migrations/003_schedule_documents.sql

USE [$(DatabaseName)];
GO
:r database/migrations/004_security_seed.sql

USE [$(DatabaseName)];
GO
:r database/migrations/005_revision_immutability.sql

USE [$(DatabaseName)];
GO
:r database/migrations/006_inventory_concurrency.sql

USE [$(DatabaseName)];
GO
:r database/migrations/007_schedule_day_request_answers.sql

USE [$(DatabaseName)];
GO
:r database/migrations/008_estimate_workspace_integrity.sql

USE [$(DatabaseName)];
GO
:r database/migrations/009_inquiry_workspace.sql

USE [$(DatabaseName)];
GO
:r database/migrations/010_inquiry_qualification.sql

USE [$(DatabaseName)];
GO
:r database/migrations/011_employee_master.sql

USE [$(DatabaseName)];
GO
:r database/migrations/012_supplier_price_history.sql

USE [$(DatabaseName)];
GO
:r database/migrations/013_supplier_quotations.sql

USE [$(DatabaseName)];
GO
:r database/migrations/014_knowledge_hub.sql

USE [$(DatabaseName)];
GO
:r database/migrations/015_knowledge_hub_workflow_hardening.sql

USE [$(DatabaseName)];
GO
:r database/migrations/016_sales_intake_site_visit.sql

USE [$(DatabaseName)];
GO

:r database/migrations/017_node_backend_permissions.sql

USE [$(DatabaseName)];
GO

:r database/migrations/018_document_signing.sql

USE [$(DatabaseName)];
GO

:r database/migrations/019_resource_planning.sql
:r database/migrations/020_module_templates.sql
:r database/migrations/021_drawing_task_workflow.sql
:r database/migrations/022_employee_directory_assignments.sql
:r database/migrations/023_management_signing_role.sql
:r database/migrations/024_resource_task_lifecycle.sql
:r database/migrations/025_reports.sql
:r database/migrations/026_performance_reviews.sql
:r database/migrations/027_report_templates.sql
:r database/migrations/028_end_user_companies.sql
:r database/migrations/029_sales_performance_reviews.sql
:r database/migrations/030_customer_multilingual_names.sql
:r database/migrations/031_customer_contact_titles.sql
:r database/migrations/032_estimate_excel_import.sql
:r database/migrations/033_historical_pr_import.sql
:r database/migrations/034_support_center.sql
:r database/migrations/035_team_activity.sql
:r database/migrations/036_report_evidence_images.sql
:r database/migrations/037_unified_report_exports.sql
:r database/migrations/038_supplier_quotation_lines.sql
:r database/migrations/039_nas_storage_settings.sql
:r database/migrations/040_estimate_overhead_policy.sql
:r database/migrations/041_user_role_management.sql
:r database/migrations/042_estimate_total_guard.sql
:r database/migrations/043_estimate_erp_cost_mapping.sql
:r database/migrations/044_estimate_labor_masters.sql
:r database/migrations/045_estimate_line_order.sql
:r database/migrations/046_estimate_module_details.sql
:r database/migrations/047_estimate_module_description_rows.sql
:r database/migrations/048_estimate_price_sets.sql
:r database/migrations/049_estimate_module_quantity.sql
:r database/migrations/050_estimate_product_codes.sql
:r database/migrations/051_additional_application_roles.sql
:r database/migrations/052_support_email_notification.sql
:r database/migrations/053_crm.sql
:r database/migrations/054_crm_end_user.sql
:r database/migrations/055_estimate_erp_manual_override.sql
:r database/migrations/056_estimate_erp_groups.sql
:r database/migrations/057_document_lifecycle.sql
:r database/migrations/058_admin_document_purge.sql
:r database/migrations/059_admin_inquiry_cascade.sql
:r database/migrations/060_price_reference_sources.sql
:r database/migrations/061_estimate_summary_cost_multiplier.sql
:r database/migrations/062_record_presence.sql
:r database/migrations/063_crm_sales_evidence.sql
:r database/migrations/064_schedule_templates_project_delete.sql
:r database/migrations/065_project_team_payments_contacts.sql
:r database/migrations/066_application_role_grants.sql
:r database/migrations/067_department_teams.sql
:r database/migrations/068_day_request_effective_roles.sql
:r database/migrations/069_withdraw_project_document.sql
:r database/migrations/070_estimate_labor_discipline.sql
:r database/migrations/071_work_priorities.sql
:r database/migrations/072_site_monitor.sql
:r database/migrations/073_estimate_section_effort.sql
:r database/migrations/074_flexible_purchase_requisition_lines.sql
:r database/migrations/075_installed_base.sql
:r database/migrations/076_release_deployments.sql
:r database/migrations/077_site_credentials.sql
:r database/migrations/078_project_without_estimate.sql
:r database/migrations/079_sign_in_requests.sql
:r database/migrations/080_installed_cabinets.sql
:r database/migrations/081_domain_sign_in.sql
:r database/migrations/082_repository_write.sql
:r database/migrations/083_download_center_counts.sql
:r database/migrations/084_project_number_placeholder.sql
:r database/migrations/085_team_tasks.sql
:r database/migrations/086_team_task_people.sql
:r database/migrations/087_team_task_time_range.sql
:r database/migrations/088_monitor_agent_tmtdesk_id.sql
:r database/migrations/089_outlook_calendar_events.sql
:r database/migrations/090_pegasus_erp_purchase_requests.sql
:r database/migrations/091_user_guide_progress.sql
:r database/migrations/092_supplier_quotation_thb_rate.sql
:r database/migrations/093_estimate_erp_cost_sheets.sql
:r database/migrations/094_engineer_inquiry_write.sql
:r database/migrations/095_managers_inquiry_write.sql
:r database/migrations/096_draft_pr_line_edit.sql
:r database/migrations/097_pr_approval_route.sql
:r database/migrations/098_master_plan_headings.sql
:r database/migrations/099_erp_customer_supplier_sync.sql
:r database/migrations/100_erp_customer_id.sql
:r database/migrations/101_estimate_approvers.sql
:r database/migrations/102_management_project_delete.sql
:r database/migrations/103_team_task_repeat.sql
:r database/migrations/104_user_menu_favorites.sql
:r database/migrations/105_project_manhour_budget.sql
:r database/migrations/106_schedule_people_plan.sql
:r database/migrations/107_issue_batches.sql
:r database/migrations/108_bom_outsource_lines.sql
:r database/migrations/109_bom_revision_zero_based.sql
:r database/migrations/110_bom_review_threshold.sql
:r database/migrations/111_erp_request_list.sql
:r database/migrations/112_request_list_line_grants.sql
:r database/migrations/113_purchase_units.sql
:r database/migrations/114_request_numbers.sql
:r database/migrations/115_pr_line_form_fields.sql
:r database/migrations/116_pr_discipline_approvers.sql
:r database/migrations/117_holiday_sync_grants.sql
:r database/migrations/118_holidays_from_master.sql
:r database/migrations/119_estimate_erp_sheet_per_revision.sql
:r database/migrations/120_employee_master_link.sql
:r database/migrations/121_daily_work_hours.sql
:r database/migrations/122_master_data_sync_account.sql
:r database/migrations/123_plan_row_discipline.sql
:r database/migrations/124_my_week_calendar.sql
:r database/migrations/125_plan_lag_work_days.sql
:r database/migrations/126_plan_extra_predecessors.sql
:r database/migrations/127_vendor_hours.sql
:r database/migrations/128_outsource_pr_link.sql
:r database/migrations/129_template_plan.sql
:r database/migrations/130_holiday_over_work.sql
:r database/migrations/131_purchase_order_seen.sql
:r database/migrations/132_project_ceo_notes.sql
:r database/migrations/133_monitor_fleet_command_center.sql
:r database/migrations/134_estimate_historical_import.sql
:r database/migrations/135_leader_role.sql
:r database/migrations/136_sales_manager_crm.sql
:r database/migrations/137_leader_team_work.sql
:r database/migrations/138_leader_project_manager.sql
:r database/migrations/139_access_admin.sql
:r database/migrations/140_menu_access_rules.sql
:r database/migrations/141_pr_quotation_line_links.sql
:r database/migrations/142_pr_line_erp_group.sql
:r database/migrations/143_module_template_labor_package.sql
:r database/migrations/144_pr_line_no_quotation.sql
:r database/migrations/145_siam_chuyo_erp_relink.sql

USE [$(DatabaseName)];
GO

IF (SELECT COUNT_BIG(*) FROM dbo.schema_versions WHERE version BETWEEN 1 AND 97) <> 97
    THROW 51020, 'Fresh database deployment did not apply every required migration.', 1;

IF EXISTS (
    SELECT expected.version, expected.name
    FROM (VALUES
        (25, N'Unified revisioned reports and customer acknowledgment'),
        (26, N'Durable role-scoped KPI performance reviews'),
        (27, N'Reusable sanitized report templates and frozen provenance'),
        (28, N'Optional end user companies for inquiries and projects'),
        (29, N'Role-specific Sales KPI performance reviews'),
        (30, N'Customer and contact names in Thai, English and Japanese'),
        (31, N'Customer contact titles in Thai, English and Japanese'),
        (32, N'Estimate Excel import audited historical rate provenance'),
        (33, N'Historical PR workbook imports with source versions and reconciliation links'),
        (34, N'Support Center and reporter contribution points'),
        (35, N'Team activity, reporting discipline and versioned KPI contribution'),
        (36, N'Report evidence images with immutable file hashes'),
        (37, N'Archive generated report PDF/PPTX exports on NAS storage'),
        (38, N'supplier_quotation_lines'),
        (39, N'NAS storage connection draft settings'),
        (40, N'Immutable overhead policies and estimate revision snapshots'),
        (41, N'Admin-managed primary user roles with audited least-privilege writes'),
        (42, N'Guard estimate aggregates within supported decimal precision'),
        (43, N'Revision-scoped Estimate ERP cost classifications'),
        (44, N'Reusable labor rate masters and estimate labor packages'),
        (45, N'Shared estimate module and cost line ordering'),
        (46, N'Revision-scoped estimate module names and remarks'),
        (47, N'Estimate module description rows and summary notes'),
        (48, N'Estimate supplier price sets'),
        (49, N'Estimate module quantity and unit'),
        (50, N'Preserve product codes across estimate modules'),
        (51, N'Additional application roles carry their full permission set'),
        (52, N'Support member email notification preference'),
        (53, N'CRM opportunities and customer follow-up'),
        (54, N'CRM opportunity end user company'),
        (55, N'Manual ERP category override for labour lines'),
        (56, N'ERP export groups for merged summary lines'),
        (57, N'Inquiry and estimate document lifecycle'),
        (58, N'Admin permanent deletion of trial documents'),
        (59, N'Admin inquiry cascade deletion and row confirmation'),
        (60, N'Price sources that cite a link instead of a stored document'),
        (61, N'Summary set quantities multiply totals without changing components'),
        (62, N'Record-level presence for estimates and inquiries'),
        (63, N'CRM quotation dispatch and order confirmation evidence'),
        (64, N'Reusable master schedules and deleting a project that has not started'),
        (65, N'Project team, customer payment milestones and project contacts'),
        (66, N'Application role grants for existing API statements'),
        (67, N'Department teams for manager scope'),
        (68, N'Day-request answers accept additional roles'),
        (69, N'Withdraw a mistaken project document upload'),
        (70, N'Estimate labor and site expense disciplines'),
        (72, N'Site Monitor agents, incidents and remote program control'),
        (74, N'Flexible purchase requisition lines'),
        (75, N'Installed base: customer equipment and software'),
        (76, N'Release deployments to monitored programs'),
        (77, N'Site credentials vault'),
        (78, N'Project without estimate'),
        (88, N'TMTDesk ID on a monitored machine'),
        (89, N'Outlook calendar events on the team board'),
        (90, N'Pegasus ERP purchase requests')
    ) expected(version, name)
    LEFT JOIN dbo.schema_versions installed
      ON installed.version = expected.version AND installed.name = expected.name
    WHERE installed.version IS NULL
)
    THROW 51021, 'Fresh database deployment found an unexpected required migration identity.', 1;
GO
