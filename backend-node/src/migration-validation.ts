export type MigrationIdentity = Readonly<{
  version: number;
  fileName: string;
  name: string;
}>;

export type AppliedMigration = Readonly<{
  version: number;
  name: string;
}>;

export const REQUIRED_MIGRATIONS: readonly MigrationIdentity[] = [
  { version: 50, fileName: "050_estimate_product_codes.sql", name: "Preserve product codes across estimate modules" },
  { version: 49, fileName: "049_estimate_module_quantity.sql", name: "Estimate module quantity and unit" },
  { version: 25, fileName: "025_reports.sql", name: "Unified revisioned reports and customer acknowledgment" },
  { version: 26, fileName: "026_performance_reviews.sql", name: "Durable role-scoped KPI performance reviews" },
  { version: 27, fileName: "027_report_templates.sql", name: "Reusable sanitized report templates and frozen provenance" },
  { version: 28, fileName: "028_end_user_companies.sql", name: "Optional end user companies for inquiries and projects" },
  { version: 29, fileName: "029_sales_performance_reviews.sql", name: "Role-specific Sales KPI performance reviews" },
  { version: 30, fileName: "030_customer_multilingual_names.sql", name: "Customer and contact names in Thai, English and Japanese" },
  { version: 31, fileName: "031_customer_contact_titles.sql", name: "Customer contact titles in Thai, English and Japanese" },
  { version: 32, fileName: "032_estimate_excel_import.sql", name: "Estimate Excel import audited historical rate provenance" },
  { version: 33, fileName: "033_historical_pr_import.sql", name: "Historical PR workbook imports with source versions and reconciliation links" },
  { version: 34, fileName: "034_support_center.sql", name: "Support Center and reporter contribution points" },
  { version: 35, fileName: "035_team_activity.sql", name: "Team activity, reporting discipline and versioned KPI contribution" },
  { version: 36, fileName: "036_report_evidence_images.sql", name: "Report evidence images with immutable file hashes" },
  { version: 37, fileName: "037_unified_report_exports.sql", name: "Archive generated report PDF/PPTX exports on NAS storage" },
  { version: 38, fileName: "038_supplier_quotation_lines.sql", name: "supplier_quotation_lines" },
  { version: 39, fileName: "039_nas_storage_settings.sql", name: "NAS storage connection draft settings" },
  { version: 40, fileName: "040_estimate_overhead_policy.sql", name: "Immutable overhead policies and estimate revision snapshots" },
  { version: 41, fileName: "041_user_role_management.sql", name: "Admin-managed primary user roles with audited least-privilege writes" },
  { version: 42, fileName: "042_estimate_total_guard.sql", name: "Guard estimate aggregates within supported decimal precision" },
  { version: 43, fileName: "043_estimate_erp_cost_mapping.sql", name: "Revision-scoped Estimate ERP cost classifications" },
  { version: 44, fileName: "044_estimate_labor_masters.sql", name: "Reusable labor rate masters and estimate labor packages" },
  { version: 45, fileName: "045_estimate_line_order.sql", name: "Shared estimate module and cost line ordering" },
  { version: 46, fileName: "046_estimate_module_details.sql", name: "Revision-scoped estimate module names and remarks" },
  { version: 48, fileName: "048_estimate_price_sets.sql", name: "Estimate supplier price sets" },
  { version: 47, fileName: "047_estimate_module_description_rows.sql", name: "Estimate module description rows and summary notes" },
  { version: 51, fileName: "051_additional_application_roles.sql", name: "Additional application roles carry their full permission set" },
  { version: 52, fileName: "052_support_email_notification.sql", name: "Support member email notification preference" },
  { version: 53, fileName: "053_crm.sql", name: "CRM opportunities and customer follow-up" },
  { version: 54, fileName: "054_crm_end_user.sql", name: "CRM opportunity end user company" },
  { version: 55, fileName: "055_estimate_erp_manual_override.sql", name: "Manual ERP category override for labour lines" },
  { version: 56, fileName: "056_estimate_erp_groups.sql", name: "ERP export groups for merged summary lines" },
  { version: 57, fileName: "057_document_lifecycle.sql", name: "Inquiry and estimate document lifecycle" },
  { version: 58, fileName: "058_admin_document_purge.sql", name: "Admin permanent deletion of trial documents" },
  { version: 59, fileName: "059_admin_inquiry_cascade.sql", name: "Admin inquiry cascade deletion and row confirmation" },
  { version: 60, fileName: "060_price_reference_sources.sql", name: "Price sources that cite a link instead of a stored document" },
  { version: 61, fileName: "061_estimate_summary_cost_multiplier.sql", name: "Summary set quantities multiply totals without changing components" },
  { version: 62, fileName: "062_record_presence.sql", name: "Record-level presence for estimates and inquiries" },
  { version: 63, fileName: "063_crm_sales_evidence.sql", name: "CRM quotation dispatch and order confirmation evidence" },
  { version: 64, fileName: "064_schedule_templates_project_delete.sql", name: "Reusable master schedules and deleting a project that has not started" },
  { version: 65, fileName: "065_project_team_payments_contacts.sql", name: "Project team, customer payment milestones and project contacts" },
  { version: 66, fileName: "066_application_role_grants.sql", name: "Application role grants for existing API statements" },
  { version: 67, fileName: "067_department_teams.sql", name: "Department teams for manager scope" },
  { version: 68, fileName: "068_day_request_effective_roles.sql", name: "Day-request answers accept additional roles" },
  { version: 69, fileName: "069_withdraw_project_document.sql", name: "Withdraw a mistaken project document upload" },
  { version: 70, fileName: "070_estimate_labor_discipline.sql", name: "Estimate labor and site expense disciplines" },
  { version: 71, fileName: "071_work_priorities.sql", name: "Personal work order" },
  { version: 72, fileName: "072_site_monitor.sql", name: "Site Monitor agents, incidents and remote program control" },
  { version: 73, fileName: "073_estimate_section_effort.sql", name: "Estimate section effort" },
  { version: 74, fileName: "074_flexible_purchase_requisition_lines.sql", name: "Flexible purchase requisition lines" },
  { version: 75, fileName: "075_installed_base.sql", name: "Installed base: customer equipment and software" },
  { version: 76, fileName: "076_release_deployments.sql", name: "Release deployments to monitored programs" },
  { version: 77, fileName: "077_site_credentials.sql", name: "Site credentials vault" },
  { version: 78, fileName: "078_project_without_estimate.sql", name: "Project without estimate" },
  { version: 79, fileName: "079_sign_in_requests.sql", name: "Sign-in requests from unregistered people" },
  { version: 80, fileName: "080_installed_cabinets.sql", name: "Installed base cabinets and asset numbering" },
  { version: 81, fileName: "081_domain_sign_in.sql", name: "Company email domain sign-in" },
  { version: 82, fileName: "082_repository_write.sql", name: "Repository write permission" },
  { version: 83, fileName: "083_download_center_counts.sql", name: "Download Center download counts" },
  { version: 84, fileName: "084_project_number_placeholder.sql", name: "Placeholder project number may repeat" },
  { version: 85, fileName: "085_team_tasks.sql", name: "Team board and team tasks" },
  { version: 86, fileName: "086_team_task_people.sql", name: "Several people on a team task" },
  { version: 87, fileName: "087_team_task_time_range.sql", name: "Time range on a team task" },
  { version: 88, fileName: "088_monitor_agent_tmtdesk_id.sql", name: "TMTDesk ID on a monitored machine" },
  { version: 89, fileName: "089_outlook_calendar_events.sql", name: "Outlook calendar events on the team board" },
  { version: 90, fileName: "090_pegasus_erp_purchase_requests.sql", name: "Pegasus ERP purchase requests" },
  { version: 91, fileName: "091_user_guide_progress.sql", name: "Click-through guide progress" },
  { version: 92, fileName: "092_supplier_quotation_thb_rate.sql", name: "THB rate on a supplier quotation" },
  { version: 93, fileName: "093_estimate_erp_cost_sheets.sql", name: "Estimate Cost Sheets in the Pegasus ERP" },
  { version: 94, fileName: "094_engineer_inquiry_write.sql", name: "Engineer inquiry write" },
  { version: 95, fileName: "095_managers_inquiry_write.sql", name: "Managers inquiry write" },
  { version: 96, fileName: "096_draft_pr_line_edit.sql", name: "Draft PR line edit" },
  { version: 97, fileName: "097_pr_approval_route.sql", name: "PR approval route" },
  { version: 98, fileName: "098_master_plan_headings.sql", name: "Master Plan headings" },
  { version: 99, fileName: "099_erp_customer_supplier_sync.sql", name: "Customers and suppliers from the Pegasus ERP" },
  { version: 100, fileName: "100_erp_customer_id.sql", name: "ERP customers keyed by customer_id" },
  { version: 101, fileName: "101_estimate_approvers.sql", name: "Estimate approvers" },
  { version: 102, fileName: "102_management_project_delete.sql", name: "Management project deletion with recoverable recorded work" },
  { version: 103, fileName: "103_team_task_repeat.sql", name: "Repeating team tasks and meeting place" },
  { version: 104, fileName: "104_user_menu_favorites.sql", name: "Menu favourites per person" },
  { version: 105, fileName: "105_project_manhour_budget.sql", name: "Project man-hour budget" },
  { version: 106, fileName: "106_schedule_people_plan.sql", name: "Plan people per day" },
  { version: 107, fileName: "107_issue_batches.sql", name: "Customer issue batches" },
  { version: 108, fileName: "108_bom_outsource_lines.sql", name: "Outsource lines on BOMs" },
  { version: 109, fileName: "109_bom_revision_zero_based.sql", name: "BOM revisions count from zero" },
  { version: 110, fileName: "110_bom_review_threshold.sql", name: "BOM review threshold" },
  { version: 111, fileName: "111_erp_request_list.sql", name: "ERP request list line status" },
  { version: 112, fileName: "112_request_list_line_grants.sql", name: "Request list line grants" },
  { version: 113, fileName: "113_purchase_units.sql", name: "Purchase units under a module" },
  { version: 114, fileName: "114_request_numbers.sql", name: "Request numbers and over-budget reason" },
  { version: 115, fileName: "115_pr_line_form_fields.sql", name: "PR line form fields and part lines" },
  { version: 116, fileName: "116_pr_discipline_approvers.sql", name: "PR approvers by discipline" },
  { version: 117, fileName: "117_holiday_sync_grants.sql", name: "Holiday sync grants" },
  { version: 118, fileName: "118_holidays_from_master.sql", name: "Holidays from master data" },
  { version: 119, fileName: "119_estimate_erp_sheet_per_revision.sql", name: "Estimate Cost Sheet per revision" },
  { version: 120, fileName: "120_employee_master_link.sql", name: "Employees linked to master data" },
  { version: 121, fileName: "121_daily_work_hours.sql", name: "Daily work hours" },
  { version: 122, fileName: "122_master_data_sync_account.sql", name: "Master data sync account" },
  { version: 123, fileName: "123_plan_row_discipline.sql", name: "Plan row discipline" },
  { version: 124, fileName: "124_my_week_calendar.sql", name: "My week calendar" },
  { version: 125, fileName: "125_plan_lag_work_days.sql", name: "Plan lag in working days" },
  { version: 126, fileName: "126_plan_extra_predecessors.sql", name: "Plan extra predecessors" },
  { version: 127, fileName: "127_vendor_hours.sql", name: "Vendor hours" },
  { version: 128, fileName: "128_outsource_pr_link.sql", name: "Outsource PR link" },
  { version: 129, fileName: "129_template_plan.sql", name: "Template plan" },
  { version: 130, fileName: "130_holiday_over_work.sql", name: "Holiday over work" },
  { version: 131, fileName: "131_purchase_order_seen.sql", name: "Purchase order seen" },
  { version: 132, fileName: "132_project_ceo_notes.sql", name: "Project CEO notes" },
  { version: 133, fileName: "133_monitor_fleet_command_center.sql", name: "Fleet, Command Center, script jobs and alert channels" },
  { version: 134, fileName: "134_estimate_historical_import.sql", name: "Estimate historical import" },
  { version: 135, fileName: "135_leader_role.sql", name: "Leader role" },
  { version: 136, fileName: "136_sales_manager_crm.sql", name: "Sales Manager CRM" },
  { version: 137, fileName: "137_leader_team_work.sql", name: "Leader team work" },
  { version: 138, fileName: "138_leader_project_manager.sql", name: "Leader as Project Manager" },
  { version: 139, fileName: "139_access_admin.sql", name: "Access admin" },
  { version: 140, fileName: "140_menu_access_rules.sql", name: "Menu access by team and level" },
  { version: 141, fileName: "141_pr_quotation_line_links.sql", name: "PR quotation line links" },
  { version: 142, fileName: "142_pr_line_erp_group.sql", name: "PR line ERP group" },
  { version: 143, fileName: "143_module_template_labor_package.sql", name: "Module template labor package" },
  { version: 144, fileName: "144_pr_line_no_quotation.sql", name: "PR line without QT" },
] as const;

export const REQUIRED_SCHEMA_VERSION = REQUIRED_MIGRATIONS.at(-1)!.version;
export const REQUIRED_SCHEMA_VERSIONS = REQUIRED_MIGRATIONS.map(({ version }) => version);

const LEGACY_ROLE_MIGRATION = "Admin-managed primary user roles with audited least-privilege writes";

function migrationVersion(fileName: string): number | null {
  const match = /^(\d{3})_.+\.sql$/i.exec(fileName);
  return match ? Number(match[1]) : null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function validateMigrationFiles(files: readonly Readonly<{ fileName: string; sql: string }>[]): void {
  const filesByVersion = new Map<number, string[]>();
  for (const file of files) {
    const version = migrationVersion(file.fileName);
    if (version === null) continue;
    const names = filesByVersion.get(version) ?? [];
    names.push(file.fileName);
    filesByVersion.set(version, names);
  }

  const duplicates = [...filesByVersion.entries()].filter(([, names]) => names.length > 1);
  if (duplicates.length > 0) {
    throw new Error(`Duplicate migration version(s): ${duplicates.map(([version, names]) => `${version} (${names.join(", ")})`).join("; ")}`);
  }

  const byName = new Map(files.map((file) => [file.fileName, file.sql]));
  for (const expected of REQUIRED_MIGRATIONS) {
    const sql = byName.get(expected.fileName);
    if (sql === undefined) throw new Error(`Required migration file is missing: ${expected.fileName}`);
    const identity = new RegExp(`schema_versions\\s*\\(\\s*version\\s*,\\s*name\\s*\\)[\\s\\S]*?VALUES\\s*\\(\\s*${expected.version}\\s*,\\s*N'${escapeRegExp(expected.name)}'\\s*\\)`, "i");
    if (!identity.test(sql)) {
      throw new Error(`Migration ${expected.fileName} does not record the required schema identity '${expected.name}'.`);
    }
  }
}

export function validateAppliedMigrationIdentities(applied: readonly AppliedMigration[]): void {
  const byVersion = new Map(applied.map((migration) => [Number(migration.version), migration.name]));
  if (byVersion.get(37) === LEGACY_ROLE_MIGRATION) {
    throw new Error(
      "Legacy migration identity detected: user role management was recorded as schema version 37. " + "Automatic migration is blocked until an operator inspects and reconciles that database.",
    );
  }
  for (const expected of REQUIRED_MIGRATIONS) {
    const actual = byVersion.get(expected.version);
    if (actual !== undefined && actual !== expected.name) {
      throw new Error(`Schema version ${expected.version} identity mismatch: expected '${expected.name}', found '${actual}'.`);
    }
  }
}

export function migrationReadiness(applied: readonly AppliedMigration[]): {
  ready: boolean;
  missingVersions: number[];
  mismatchedVersions: number[];
} {
  const byVersion = new Map(applied.map((migration) => [Number(migration.version), migration.name]));
  const missingVersions: number[] = [];
  const mismatchedVersions: number[] = [];
  for (const expected of REQUIRED_MIGRATIONS) {
    const actual = byVersion.get(expected.version);
    if (actual === undefined) missingVersions.push(expected.version);
    else if (actual !== expected.name) mismatchedVersions.push(expected.version);
  }
  return {
    ready: missingVersions.length === 0 && mismatchedVersions.length === 0,
    missingVersions,
    mismatchedVersions,
  };
}
