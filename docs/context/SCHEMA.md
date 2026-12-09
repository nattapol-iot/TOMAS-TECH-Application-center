# Schema navigation

[Context index](../../AGENTS.md)

Evidence: repository migrations at `5e81eabf`. Highest file number is not proof of the live DB version. No credentials or connection strings are stored here.

| Migration | Objects mentioned (literal CREATE TABLE / VIEW only) |
|---|---|
| [001_core.sql](<../../database/migrations/001_core.sql>) | `dbo.schema_versions`, `dbo.document_sequences`, `dbo.roles`, `dbo.permissions`, `dbo.role_permissions`, `dbo.users`, `dbo.customers`, `dbo.suppliers`, `dbo.engineering_rates`, `dbo.inquiries`, `dbo.estimates`, `dbo.estimate_revisions`, `dbo.estimate_assignments`, `dbo.cost_items`, `dbo.manhour_lines`, `dbo.expense_lines`, `dbo.other_cost_lines`, `dbo.projects`, `dbo.project_members`, `dbo.project_folders`, `dbo.audit_log`, `dbo.v_estimate_totals` |
| [002_material.sql](<../../database/migrations/002_material.sql>) | `dbo.mat_items`, `dbo.boms`, `dbo.bom_lines`, `dbo.reservations`, `dbo.mat_prs`, `dbo.mat_pr_lines`, `dbo.mat_pr_approval_steps`, `dbo.mat_pos`, `dbo.mat_po_lines`, `dbo.grns`, `dbo.grn_lines`, `dbo.mirs`, `dbo.mir_lines`, `dbo.stock_adjustments`, `dbo.stock_txns`, `dbo.mat_audit`, `dbo.v_item_balances` |
| [003_schedule_documents.sql](<../../database/migrations/003_schedule_documents.sql>) | `dbo.holidays`, `dbo.schedule_tasks`, `dbo.schedule_task_pics`, `dbo.schedule_updates`, `dbo.schedule_baselines`, `dbo.inquiry_attachments`, `dbo.inquiry_meetings`, `dbo.project_docs`, `dbo.notifications` |
| [004_security_seed.sql](<../../database/migrations/004_security_seed.sql>) | Inspect migration SQL |
| [005_revision_immutability.sql](<../../database/migrations/005_revision_immutability.sql>) | Inspect migration SQL |
| [006_inventory_concurrency.sql](<../../database/migrations/006_inventory_concurrency.sql>) | Inspect migration SQL |
| [007_schedule_day_request_answers.sql](<../../database/migrations/007_schedule_day_request_answers.sql>) | Inspect migration SQL |
| [008_estimate_workspace_integrity.sql](<../../database/migrations/008_estimate_workspace_integrity.sql>) | Inspect migration SQL |
| [009_inquiry_workspace.sql](<../../database/migrations/009_inquiry_workspace.sql>) | Inspect migration SQL |
| [010_inquiry_qualification.sql](<../../database/migrations/010_inquiry_qualification.sql>) | Inspect migration SQL |
| [011_employee_master.sql](<../../database/migrations/011_employee_master.sql>) | `dbo.employees` |
| [012_supplier_price_history.sql](<../../database/migrations/012_supplier_price_history.sql>) | `dbo.supplier_price_history` |
| [013_supplier_quotations.sql](<../../database/migrations/013_supplier_quotations.sql>) | `dbo.supplier_quotations` |
| [014_knowledge_hub.sql](<../../database/migrations/014_knowledge_hub.sql>) | `dbo.knowledge_categories`, `dbo.knowledge_number_sequences`, `dbo.knowledge_document_files`, `dbo.knowledge_documents`, `dbo.knowledge_document_versions`, `dbo.knowledge_articles`, `dbo.knowledge_document_relations`, `dbo.knowledge_document_permissions`, `dbo.knowledge_document_approvals`, `dbo.knowledge_document_comments`, `dbo.knowledge_document_acknowledgements`, `dbo.knowledge_audit_events` |
| [015_knowledge_hub_workflow_hardening.sql](<../../database/migrations/015_knowledge_hub_workflow_hardening.sql>) | Inspect migration SQL |
| [016_sales_intake_site_visit.sql](<../../database/migrations/016_sales_intake_site_visit.sql>) | `dbo.customer_sites`, `dbo.customer_site_contacts`, `dbo.visit_types`, `dbo.visit_skills`, `dbo.engineer_skills`, `dbo.engineer_availability`, `dbo.visit_checklist_templates`, `dbo.visit_checklist_items`, `dbo.visit_sla_policies`, `dbo.sales_intakes`, `dbo.sales_intake_purposes`, `dbo.sales_intake_skills`, `dbo.sales_intake_windows`, `dbo.sales_intake_attachments`, `dbo.sales_intake_reviews`, `dbo.site_visits`, `dbo.site_visit_assignments`, `dbo.site_visit_confirmations`, `dbo.site_visit_schedule_history`, `dbo.site_visit_checklist_responses`, `dbo.site_visit_findings`, `dbo.site_visit_attachments`, `dbo.site_visit_reports`, `dbo.site_visit_report_revisions`, `dbo.site_visit_action_items`, `dbo.site_visit_status_history`, `dbo.site_visit_links` |
| [017_node_backend_permissions.sql](<../../database/migrations/017_node_backend_permissions.sql>) | Inspect migration SQL |
| [018_document_signing.sql](<../../database/migrations/018_document_signing.sql>) | `dbo.company_stamps`, `dbo.stamp_authorities`, `dbo.signature_specimens`, `dbo.sign_flow_templates`, `dbo.sign_flow_steps`, `dbo.signable_documents`, `dbo.document_files`, `dbo.sign_requests`, `dbo.sign_steps`, `dbo.signature_marks`, `dbo.signed_documents`, `dbo.sign_events` |
| [019_resource_planning.sql](<../../database/migrations/019_resource_planning.sql>) | `dbo.resource_capacity`, `dbo.resource_effort` |
| [020_module_templates.sql](<../../database/migrations/020_module_templates.sql>) | `dbo.module_templates`, `dbo.module_template_lines` |
| [021_drawing_task_workflow.sql](<../../database/migrations/021_drawing_task_workflow.sql>) | Inspect migration SQL |
| [022_employee_directory_assignments.sql](<../../database/migrations/022_employee_directory_assignments.sql>) | Inspect migration SQL |
| [023_management_signing_role.sql](<../../database/migrations/023_management_signing_role.sql>) | `dbo.user_business_roles`, `dbo.user_signing_permissions` |
| [024_resource_task_lifecycle.sql](<../../database/migrations/024_resource_task_lifecycle.sql>) | `dbo.resource_tasks`, `dbo.resource_task_sources` |
| [025_reports.sql](<../../database/migrations/025_reports.sql>) | `dbo.unified_reports`, `dbo.unified_report_revisions`, `dbo.unified_report_customer_links`, `dbo.unified_report_acknowledgments`, `dbo.unified_report_signatures` |
| [026_performance_reviews.sql](<../../database/migrations/026_performance_reviews.sql>) | `dbo.kpi_review_cycles`, `dbo.kpi_assessments`, `dbo.kpi_assessment_scores` |
| [027_report_templates.sql](<../../database/migrations/027_report_templates.sql>) | `dbo.report_templates` |
| [028_end_user_companies.sql](<../../database/migrations/028_end_user_companies.sql>) | Inspect migration SQL |
| [029_sales_performance_reviews.sql](<../../database/migrations/029_sales_performance_reviews.sql>) | Inspect migration SQL |
| [030_customer_multilingual_names.sql](<../../database/migrations/030_customer_multilingual_names.sql>) | Inspect migration SQL |
| [031_customer_contact_titles.sql](<../../database/migrations/031_customer_contact_titles.sql>) | Inspect migration SQL |
| [032_estimate_excel_import.sql](<../../database/migrations/032_estimate_excel_import.sql>) | Inspect migration SQL |
| [033_historical_pr_import.sql](<../../database/migrations/033_historical_pr_import.sql>) | `dbo.historical_pr_imports` |
| [034_support_center.sql](<../../database/migrations/034_support_center.sql>) | `dbo.support_categories`, `dbo.support_members`, `dbo.support_tickets`, `dbo.support_events`, `dbo.support_attachments`, `dbo.support_recognition` |
| [035_team_activity.sql](<../../database/migrations/035_team_activity.sql>) | `dbo.activity_settings`, `dbo.activity_sessions`, `dbo.activity_rules`, `dbo.activity_events`, `dbo.activity_exceptions`, `dbo.activity_cycle_policies`, `dbo.activity_quality`, `dbo.activity_snapshots`, `dbo.activity_clarifications` |
| [036_report_evidence_images.sql](<../../database/migrations/036_report_evidence_images.sql>) | `dbo.unified_report_evidence_files` |
| [037_unified_report_exports.sql](<../../database/migrations/037_unified_report_exports.sql>) | `dbo.unified_report_exports` |
| [038_supplier_quotation_lines.sql](<../../database/migrations/038_supplier_quotation_lines.sql>) | `dbo.supplier_quotation_lines` |
| [039_nas_storage_settings.sql](<../../database/migrations/039_nas_storage_settings.sql>) | `dbo.nas_storage_settings` |
| [040_estimate_overhead_policy.sql](<../../database/migrations/040_estimate_overhead_policy.sql>) | `dbo.overhead_policies`, `dbo.estimate_overhead_snapshots`, `dbo.estimate_submission_snapshots`, `dbo.v_estimate_totals` |
| [041_user_role_management.sql](<../../database/migrations/041_user_role_management.sql>) | Inspect migration SQL |
| [042_estimate_total_guard.sql](<../../database/migrations/042_estimate_total_guard.sql>) | Inspect migration SQL |
| [043_estimate_erp_cost_mapping.sql](<../../database/migrations/043_estimate_erp_cost_mapping.sql>) | `dbo.estimate_erp_mappings` |
| [044_estimate_labor_masters.sql](<../../database/migrations/044_estimate_labor_masters.sql>) | `dbo.labor_packages`, `dbo.labor_package_lines` |
| [045_estimate_line_order.sql](<../../database/migrations/045_estimate_line_order.sql>) | Inspect migration SQL |
| [046_estimate_module_details.sql](<../../database/migrations/046_estimate_module_details.sql>) | `dbo.estimate_module_details` |
| [047_estimate_module_description_rows.sql](<../../database/migrations/047_estimate_module_description_rows.sql>) | Inspect migration SQL |
| [048_estimate_price_sets.sql](<../../database/migrations/048_estimate_price_sets.sql>) | Inspect migration SQL |
| [049_estimate_module_quantity.sql](<../../database/migrations/049_estimate_module_quantity.sql>) | Inspect migration SQL |
| [050_estimate_product_codes.sql](<../../database/migrations/050_estimate_product_codes.sql>) | Inspect migration SQL |
| [051_additional_application_roles.sql](<../../database/migrations/051_additional_application_roles.sql>) | `dbo.user_effective_roles`, `dbo.user_effective_permissions` |
| [052_support_email_notification.sql](<../../database/migrations/052_support_email_notification.sql>) | Inspect migration SQL |
| [053_crm.sql](<../../database/migrations/053_crm.sql>) | `dbo.crm_options`, `dbo.crm_opportunities`, `dbo.crm_activities`, `dbo.crm_followups`, `dbo.crm_documents` |
| [054_crm_end_user.sql](<../../database/migrations/054_crm_end_user.sql>) | Inspect migration SQL |
| [055_estimate_erp_manual_override.sql](<../../database/migrations/055_estimate_erp_manual_override.sql>) | Inspect migration SQL |
| [056_estimate_erp_groups.sql](<../../database/migrations/056_estimate_erp_groups.sql>) | `dbo.estimate_erp_groups` |
| [057_document_lifecycle.sql](<../../database/migrations/057_document_lifecycle.sql>) | `dbo.document_lifecycle_events` |
| [058_admin_document_purge.sql](<../../database/migrations/058_admin_document_purge.sql>) | Inspect migration SQL |
| [059_admin_inquiry_cascade.sql](<../../database/migrations/059_admin_inquiry_cascade.sql>) | Inspect migration SQL |
| [060_price_reference_sources.sql](<../../database/migrations/060_price_reference_sources.sql>) | Inspect migration SQL |
| [061_estimate_summary_cost_multiplier.sql](<../../database/migrations/061_estimate_summary_cost_multiplier.sql>) | `dbo.v_estimate_cost_amounts`, `dbo.v_estimate_totals` |
| [062_record_presence.sql](<../../database/migrations/062_record_presence.sql>) | `dbo.record_presence` |
| [063_crm_sales_evidence.sql](<../../database/migrations/063_crm_sales_evidence.sql>) | Inspect migration SQL |
| [064_schedule_templates_project_delete.sql](<../../database/migrations/064_schedule_templates_project_delete.sql>) | `dbo.schedule_templates`, `dbo.schedule_template_rows` |
| [065_project_team_payments_contacts.sql](<../../database/migrations/065_project_team_payments_contacts.sql>) | `dbo.project_payment_milestones`, `dbo.project_contacts` |
| [066_application_role_grants.sql](<../../database/migrations/066_application_role_grants.sql>) | Inspect migration SQL |
| [067_department_teams.sql](<../../database/migrations/067_department_teams.sql>) | `dbo.department_teams` |
| [068_day_request_effective_roles.sql](<../../database/migrations/068_day_request_effective_roles.sql>) | Inspect migration SQL |
| [069_withdraw_project_document.sql](<../../database/migrations/069_withdraw_project_document.sql>) | Inspect migration SQL |
| [070_estimate_labor_discipline.sql](<../../database/migrations/070_estimate_labor_discipline.sql>) | Inspect migration SQL |
| [071_work_priorities.sql](<../../database/migrations/071_work_priorities.sql>) | `dbo.work_priorities` |
| [072_site_monitor.sql](<../../database/migrations/072_site_monitor.sql>) | `dbo.monitor_sites`, `dbo.monitor_site_contacts`, `dbo.monitor_agents`, `dbo.monitor_programs`, `dbo.monitor_logs`, `dbo.monitor_incidents`, `dbo.monitor_commands` |
| [073_estimate_section_effort.sql](<../../database/migrations/073_estimate_section_effort.sql>) | Inspect migration SQL |
| [074_flexible_purchase_requisition_lines.sql](<../../database/migrations/074_flexible_purchase_requisition_lines.sql>) | Inspect migration SQL |
| [075_installed_base.sql](<../../database/migrations/075_installed_base.sql>) | `dbo.installed_assets`, `dbo.installed_asset_events` |
| [076_release_deployments.sql](<../../database/migrations/076_release_deployments.sql>) | `dbo.monitor_deployments` |
| [077_site_credentials.sql](<../../database/migrations/077_site_credentials.sql>) | `dbo.site_credentials`, `dbo.site_credential_access` |
| [078_project_without_estimate.sql](<../../database/migrations/078_project_without_estimate.sql>) | Inspect migration SQL |
| [079_sign_in_requests.sql](<../../database/migrations/079_sign_in_requests.sql>) | `dbo.sign_in_requests` |
| [080_installed_cabinets.sql](<../../database/migrations/080_installed_cabinets.sql>) | `dbo.installed_cabinets` |
| [081_domain_sign_in.sql](<../../database/migrations/081_domain_sign_in.sql>) | Inspect migration SQL |
| [082_repository_write.sql](<../../database/migrations/082_repository_write.sql>) | Inspect migration SQL |
| [083_download_center_counts.sql](<../../database/migrations/083_download_center_counts.sql>) | `dbo.download_center_downloads` |
| [084_project_number_placeholder.sql](<../../database/migrations/084_project_number_placeholder.sql>) | Inspect migration SQL |
| [085_team_tasks.sql](<../../database/migrations/085_team_tasks.sql>) | `dbo.team_tasks` |
| [086_team_task_people.sql](<../../database/migrations/086_team_task_people.sql>) | `dbo.team_task_assignees` |
| [087_team_task_time_range.sql](<../../database/migrations/087_team_task_time_range.sql>) | Inspect migration SQL |
| [088_monitor_agent_tmtdesk_id.sql](<../../database/migrations/088_monitor_agent_tmtdesk_id.sql>) | Inspect migration SQL |
| [089_outlook_calendar_events.sql](<../../database/migrations/089_outlook_calendar_events.sql>) | `dbo.outlook_events`, `dbo.outlook_sync` |
| [090_pegasus_erp_purchase_requests.sql](<../../database/migrations/090_pegasus_erp_purchase_requests.sql>) | `dbo.user_oidc_tokens` |
| [091_user_guide_progress.sql](<../../database/migrations/091_user_guide_progress.sql>) | `dbo.user_guide_progress` |
| [092_supplier_quotation_thb_rate.sql](<../../database/migrations/092_supplier_quotation_thb_rate.sql>) | Inspect migration SQL |
| [093_estimate_erp_cost_sheets.sql](<../../database/migrations/093_estimate_erp_cost_sheets.sql>) | `dbo.estimate_erp_links` |
| [094_engineer_inquiry_write.sql](<../../database/migrations/094_engineer_inquiry_write.sql>) | Inspect migration SQL |
| [095_managers_inquiry_write.sql](<../../database/migrations/095_managers_inquiry_write.sql>) | Inspect migration SQL |
| [096_draft_pr_line_edit.sql](<../../database/migrations/096_draft_pr_line_edit.sql>) | Inspect migration SQL |
| [097_pr_approval_route.sql](<../../database/migrations/097_pr_approval_route.sql>) | `dbo.pr_approval_settings`, `dbo.pr_department_approvers` |
| [098_master_plan_headings.sql](<../../database/migrations/098_master_plan_headings.sql>) | Inspect migration SQL |
| [099_erp_customer_supplier_sync.sql](<../../database/migrations/099_erp_customer_supplier_sync.sql>) | `dbo.erp_customers`, `dbo.erp_suppliers`, `dbo.erp_master_sync` |
| [100_erp_customer_id.sql](<../../database/migrations/100_erp_customer_id.sql>) | `dbo.erp_customers` |
| [101_estimate_approvers.sql](<../../database/migrations/101_estimate_approvers.sql>) | `dbo.estimate_approvers` |
| [102_management_project_delete.sql](<../../database/migrations/102_management_project_delete.sql>) | Inspect migration SQL |
| [103_team_task_repeat.sql](<../../database/migrations/103_team_task_repeat.sql>) | `dbo.team_task_series` |
| [104_user_menu_favorites.sql](<../../database/migrations/104_user_menu_favorites.sql>) | `dbo.user_menu_favorites` |
| [105_project_manhour_budget.sql](<../../database/migrations/105_project_manhour_budget.sql>) | Inspect migration SQL |
| [106_schedule_people_plan.sql](<../../database/migrations/106_schedule_people_plan.sql>) | Inspect migration SQL |
| [107_issue_batches.sql](<../../database/migrations/107_issue_batches.sql>) | `dbo.issue_batches`, `dbo.issue_items`, `dbo.issue_item_images` |
| [108_bom_outsource_lines.sql](<../../database/migrations/108_bom_outsource_lines.sql>) | Inspect migration SQL |
| [109_bom_revision_zero_based.sql](<../../database/migrations/109_bom_revision_zero_based.sql>) | Inspect migration SQL |
| [110_bom_review_threshold.sql](<../../database/migrations/110_bom_review_threshold.sql>) | `dbo.procurement_settings` |
| [111_erp_request_list.sql](<../../database/migrations/111_erp_request_list.sql>) | `dbo.mat_pr_line_erp_orders` |
| [112_request_list_line_grants.sql](<../../database/migrations/112_request_list_line_grants.sql>) | Inspect migration SQL |
| [113_purchase_units.sql](<../../database/migrations/113_purchase_units.sql>) | `dbo.project_purchase_units` |
| [114_request_numbers.sql](<../../database/migrations/114_request_numbers.sql>) | Inspect migration SQL |
| [115_pr_line_form_fields.sql](<../../database/migrations/115_pr_line_form_fields.sql>) | Inspect migration SQL |
| [116_pr_discipline_approvers.sql](<../../database/migrations/116_pr_discipline_approvers.sql>) | `dbo.pr_discipline_approvers` |
| [117_holiday_sync_grants.sql](<../../database/migrations/117_holiday_sync_grants.sql>) | Inspect migration SQL |
| [118_holidays_from_master.sql](<../../database/migrations/118_holidays_from_master.sql>) | Inspect migration SQL |
| [119_estimate_erp_sheet_per_revision.sql](<../../database/migrations/119_estimate_erp_sheet_per_revision.sql>) | Inspect migration SQL |
| [120_employee_master_link.sql](<../../database/migrations/120_employee_master_link.sql>) | Inspect migration SQL |
| [121_daily_work_hours.sql](<../../database/migrations/121_daily_work_hours.sql>) | `dbo.work_days`, `dbo.work_hours` |
| [122_master_data_sync_account.sql](<../../database/migrations/122_master_data_sync_account.sql>) | Inspect migration SQL |
| [123_plan_row_discipline.sql](<../../database/migrations/123_plan_row_discipline.sql>) | Inspect migration SQL |
| [124_my_week_calendar.sql](<../../database/migrations/124_my_week_calendar.sql>) | `dbo.work_blocks`, `dbo.outlook_event_links` |
| [125_plan_lag_work_days.sql](<../../database/migrations/125_plan_lag_work_days.sql>) | Inspect migration SQL |
| [126_plan_extra_predecessors.sql](<../../database/migrations/126_plan_extra_predecessors.sql>) | Inspect migration SQL |
| [127_vendor_hours.sql](<../../database/migrations/127_vendor_hours.sql>) | `dbo.schedule_vendor_hours` |
| [128_outsource_pr_link.sql](<../../database/migrations/128_outsource_pr_link.sql>) | Inspect migration SQL |
| [129_template_plan.sql](<../../database/migrations/129_template_plan.sql>) | Inspect migration SQL |
| [130_holiday_over_work.sql](<../../database/migrations/130_holiday_over_work.sql>) | `dbo.schedule_holiday_decisions` |
| [131_purchase_order_seen.sql](<../../database/migrations/131_purchase_order_seen.sql>) | Inspect migration SQL |
| [132_project_ceo_notes.sql](<../../database/migrations/132_project_ceo_notes.sql>) | `dbo.project_ceo_notes` |
| [133_monitor_fleet_command_center.sql](<../../database/migrations/133_monitor_fleet_command_center.sql>) | `dbo.monitor_agent_samples`, `dbo.monitor_script_jobs`, `dbo.monitor_script_targets`, `dbo.monitor_site_alert_channels` |
| [134_estimate_historical_import.sql](<../../database/migrations/134_estimate_historical_import.sql>) | Inspect migration SQL |
| [135_leader_role.sql](<../../database/migrations/135_leader_role.sql>) | Inspect migration SQL |
| [136_sales_manager_crm.sql](<../../database/migrations/136_sales_manager_crm.sql>) | Inspect migration SQL |
| [137_leader_team_work.sql](<../../database/migrations/137_leader_team_work.sql>) | Inspect migration SQL |
| [138_leader_project_manager.sql](<../../database/migrations/138_leader_project_manager.sql>) | Inspect migration SQL |
| [139_access_admin.sql](<../../database/migrations/139_access_admin.sql>) | Inspect migration SQL |
| [140_menu_access_rules.sql](<../../database/migrations/140_menu_access_rules.sql>) | `dbo.menu_access_rules` |
| [141_pr_quotation_line_links.sql](<../../database/migrations/141_pr_quotation_line_links.sql>) | Inspect migration SQL |
| [142_pr_line_erp_group.sql](<../../database/migrations/142_pr_line_erp_group.sql>) | Inspect migration SQL |
| [143_module_template_labor_package.sql](<../../database/migrations/143_module_template_labor_package.sql>) | Inspect migration SQL |
| [144_pr_line_no_quotation.sql](<../../database/migrations/144_pr_line_no_quotation.sql>) | Inspect migration SQL |

Read [backend-node/src/migration-validation.ts](<../../backend-node/src/migration-validation.ts>), [backend-node/src/startup-migrations.ts](<../../backend-node/src/startup-migrations.ts>) and [backend-node/src/migrate.ts](<../../backend-node/src/migrate.ts>) before planning a migration. Applied migration identities and environment flags matter; never rewrite an already applied migration.
