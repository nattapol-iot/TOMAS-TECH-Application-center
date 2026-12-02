:on error exit
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;

-- The unified Approvals inbox on real roles, for scripts/Test-ApprovalInboxLocalDb.ps1 (latest schema, fresh deployment).
-- Every person is a real role from the migrations; every record waits at one decision. Runs only in that script's database.
DECLARE @fixture_database sysname=DB_NAME();
IF LEFT(@fixture_database,LEN(N'IoTTeamCenter_ProcCI_'))<>N'IoTTeamCenter_ProcCI_'
   OR LEN(@fixture_database)<>LEN(N'IoTTeamCenter_ProcCI_')+32
   OR RIGHT(@fixture_database,32) COLLATE Latin1_General_100_BIN2 LIKE N'%[^0-9a-f]%'
    THROW 51980, 'The approvals inbox seed refuses to run outside its synthetic CI database.', 1;
IF (SELECT MAX(version) FROM dbo.schema_versions)<139
    THROW 51981, 'The approvals inbox seed expects schema 139 or later.', 1;

-- People: the API test signs in as each of them by email. Department decides a Leader's team (leader-scope.ts).
INSERT dbo.users(entra_object_id,email,name,role_id,department)
SELECT N'approval-ci-'+v.name,N'approval-ci-'+v.name+N'@test.invalid',v.name,r.id,v.department
FROM (VALUES
    (N'EstApprover',N'Engineer',N'IoT Engineer Dept.'),          -- a listed estimate approver without estimate.approve
    (N'OwnerApprover',N'Engineer',N'IoT Engineer Dept.'),        -- a listed approver who owns an estimate in review
    (N'AdminApprover',N'Admin',N'IoT Engineer Dept.'),           -- Admin, listed, owns one too (Admins may decide their own)
    (N'EM',N'Engineering Manager',N'IoT Engineer Dept.'),        -- holds estimate.approve but is not on the list
    (N'PM',N'Project Manager',N'IoT Engineer Dept.'),            -- manager of AP-A
    (N'PMOther',N'Project Manager',N'Mechanical Design'),        -- manager of AP-B, estimate owner of inquiry AI-B
    (N'LeaderIoT',N'Leader',N'IoT Engineer Dept.'),              -- leads the IoT Team (AP-A's team)
    (N'LeaderMech',N'Leader',N'Mechanical Design'),              -- leads the Mechanical Team (AP-B's team)
    (N'Requester',N'Engineer',N'IoT Engineer Dept.'),            -- member of AP-A; asks for things, signs a drawing
    (N'FinalApprover',N'Engineer',N'IoT Engineer Dept.'),        -- named on PR steps
    (N'Viewer',N'Viewer',N'IoT Engineer Dept.'),                 -- read-only account
    (N'SalesEng',N'Sales Engineer',N'Sales Dept.')               -- decides nothing
) v(name,role,department)
INNER JOIN dbo.roles r ON r.code=v.role;
DECLARE @est_approver bigint=(SELECT id FROM dbo.users WHERE email=N'approval-ci-EstApprover@test.invalid');
DECLARE @owner_approver bigint=(SELECT id FROM dbo.users WHERE email=N'approval-ci-OwnerApprover@test.invalid');
DECLARE @admin bigint=(SELECT id FROM dbo.users WHERE email=N'approval-ci-AdminApprover@test.invalid');
DECLARE @em bigint=(SELECT id FROM dbo.users WHERE email=N'approval-ci-EM@test.invalid');
DECLARE @pm bigint=(SELECT id FROM dbo.users WHERE email=N'approval-ci-PM@test.invalid');
DECLARE @pm_other bigint=(SELECT id FROM dbo.users WHERE email=N'approval-ci-PMOther@test.invalid');
DECLARE @requester bigint=(SELECT id FROM dbo.users WHERE email=N'approval-ci-Requester@test.invalid');
DECLARE @final bigint=(SELECT id FROM dbo.users WHERE email=N'approval-ci-FinalApprover@test.invalid');
DECLARE @viewer bigint=(SELECT id FROM dbo.users WHERE email=N'approval-ci-Viewer@test.invalid');
DECLARE @leader_mech bigint=(SELECT id FROM dbo.users WHERE email=N'approval-ci-LeaderMech@test.invalid');

-- The estimate approvers list (migration 101): with anyone on it, only they decide.
INSERT dbo.estimate_approvers(user_id,sort_order) VALUES(@est_approver,1),(@owner_approver,2),(@admin,3);

INSERT dbo.customers(code,name,created_by,updated_by) VALUES(N'APPR-CI',N'TEST ONLY approvals customer',@admin,@admin);
DECLARE @customer bigint=SCOPE_IDENTITY();

-- Inquiries and estimates: three in Engineering Review (owned by Requester, OwnerApprover and AdminApprover), one Draft,
-- and one in review whose inquiry was cancelled (nobody may decide it).
INSERT dbo.inquiries(inquiry_no,inquiry_date,customer_id,project_name,project_type,estimate_owner_id,due_date,priority,status,created_by,updated_by)
VALUES(N'AI-A',CONVERT(date,'20990101'),@customer,N'TEST ONLY line A',N'IoT',@requester,CONVERT(date,'20990110'),N'Normal',N'Engineering Review',@admin,@admin),
      (N'AI-B',CONVERT(date,'20990101'),@customer,N'TEST ONLY line B',N'IoT',@pm_other,CONVERT(date,'20990110'),N'Normal',N'Estimating',@admin,@admin),
      (N'AI-OWN',CONVERT(date,'20990101'),@customer,N'TEST ONLY own',N'IoT',@owner_approver,CONVERT(date,'20990110'),N'Normal',N'Engineering Review',@admin,@admin),
      (N'AI-ADM',CONVERT(date,'20990101'),@customer,N'TEST ONLY admin own',N'IoT',@admin,CONVERT(date,'20990110'),N'Normal',N'Engineering Review',@admin,@admin),
      (N'AI-X',CONVERT(date,'20990101'),@customer,N'TEST ONLY cancelled',N'IoT',@requester,CONVERT(date,'20990110'),N'Normal',N'Cancelled',@admin,@admin);
INSERT dbo.estimates(estimate_no,inquiry_id,customer_id,project_name,project_type,owner_id,created_date,due_date,status,contingency_rate,created_by,updated_by)
SELECT v.no,i.id,@customer,i.project_name,N'IoT',v.owner,CONVERT(date,'20990101'),CONVERT(date,v.due),v.status,0,@admin,@admin
FROM (VALUES(N'AE-OTHER',N'AI-A',@requester,'20200105',N'Engineering Review'),
            (N'AE-DRAFT',N'AI-B',@pm_other,'20990110',N'Draft'),
            (N'AE-OWN',N'AI-OWN',@owner_approver,'20990120',N'Engineering Review'),
            (N'AE-ADM',N'AI-ADM',@admin,'20990121',N'Engineering Review'),
            (N'AE-CANCELLED',N'AI-X',@requester,'20990122',N'Engineering Review')) v(no,inquiry,owner,due,status)
INNER JOIN dbo.inquiries i ON i.inquiry_no=v.inquiry;
DECLARE @estimate_other bigint=(SELECT id FROM dbo.estimates WHERE estimate_no=N'AE-OTHER');
-- Who submitted the revision in review: the inbox names them as the requester.
INSERT dbo.audit_log(actor_id,entity_type,entity_id,entity_no,action,after_json,occurred_at)
VALUES(@requester,N'Estimate',@estimate_other,N'AE-OTHER',N'Submitted',N'{"revision":0}',CONVERT(datetimeoffset(0),'2026-11-20T03:00:00+00:00'));

-- Projects: AP-A (IoT Team, PM, Requester as lead and member), AP-B (Mechanical Team, PMOther), AP-C closed.
INSERT dbo.projects(project_no,name,customer_id,project_type,status,manager_id,lead_engineer_id,team,po_no,po_date,start_date,target_delivery,folder_path,created_by,updated_by)
VALUES(N'AP-A',N'TEST ONLY project A',@customer,N'IoT',N'Development',@pm,@requester,N'IoT Team',N'CUST-PO',CONVERT(date,'20990101'),CONVERT(date,'20990101'),CONVERT(date,'20991231'),N'',@admin,@admin),
      (N'AP-B',N'TEST ONLY project B',@customer,N'IoT',N'Development',@pm_other,@pm_other,N'Mechanical Team',N'CUST-PO',CONVERT(date,'20990101'),CONVERT(date,'20990101'),CONVERT(date,'20991231'),N'',@admin,@admin),
      (N'AP-C',N'TEST ONLY project C closed',@customer,N'IoT',N'Closed',@pm,@requester,N'IoT Team',N'CUST-PO',CONVERT(date,'20990101'),CONVERT(date,'20990101'),CONVERT(date,'20991231'),N'',@admin,@admin);
DECLARE @project_a bigint=(SELECT id FROM dbo.projects WHERE project_no=N'AP-A');
DECLARE @project_b bigint=(SELECT id FROM dbo.projects WHERE project_no=N'AP-B');
DECLARE @project_c bigint=(SELECT id FROM dbo.projects WHERE project_no=N'AP-C');
INSERT dbo.project_members(project_id,user_id,role_on_project,created_by)
VALUES(@project_a,@requester,N'Engineer',@admin),(@project_a,@final,N'Engineer',@admin),(@project_a,@viewer,N'Viewer',@admin);

-- Purchase requisitions on the approval route (mat_pr_approval_steps).
INSERT dbo.boms(bom_no,revision,project_id,estimate_id,status,created_by,updated_by)
VALUES(N'BOM-AP-A',0,@project_a,@estimate_other,N'Released',@admin,@admin),(N'BOM-AP-B',0,@project_b,@estimate_other,N'Released',@admin,@admin);
DECLARE @bom_a bigint=(SELECT id FROM dbo.boms WHERE bom_no=N'BOM-AP-A');
DECLARE @bom_b bigint=(SELECT id FROM dbo.boms WHERE bom_no=N'BOM-AP-B');
INSERT dbo.mat_prs(pr_no,project_id,bom_id,requested_by,priority,required_date,status,submitted_at,created_by,updated_by)
VALUES(N'APR-ROLE',@project_a,@bom_a,@requester,N'Normal',CONVERT(date,'20200110'),N'In Approval',CONVERT(datetime2(0),'2026-11-21T02:00:00'),@requester,@requester),
      (N'APR-NAMED',@project_b,@bom_b,@pm_other,N'Normal',CONVERT(date,'20990210'),N'In Approval',CONVERT(datetime2(0),'2026-11-22T02:00:00'),@pm_other,@pm_other),
      (N'APR-OWNFINAL',@project_a,@bom_a,@final,N'Normal',CONVERT(date,'20990211'),N'In Approval',CONVERT(datetime2(0),'2026-11-23T02:00:00'),@final,@final),
      (N'APR-OWNROLE',@project_a,@bom_a,@pm,N'Normal',CONVERT(date,'20990212'),N'In Approval',CONVERT(datetime2(0),'2026-11-24T02:00:00'),@pm,@pm),
      (N'APR-DRAFT',@project_a,@bom_a,@requester,N'Normal',CONVERT(date,'20990213'),N'Draft',NULL,@requester,@requester);
DECLARE @pr_role bigint=(SELECT id FROM dbo.mat_prs WHERE pr_no=N'APR-ROLE');
DECLARE @pr_named bigint=(SELECT id FROM dbo.mat_prs WHERE pr_no=N'APR-NAMED');
DECLARE @pr_own_final bigint=(SELECT id FROM dbo.mat_prs WHERE pr_no=N'APR-OWNFINAL');
DECLARE @pr_own_role bigint=(SELECT id FROM dbo.mat_prs WHERE pr_no=N'APR-OWNROLE');
-- APR-ROLE waits for the Project Manager role; APR-NAMED for FinalApprover by name after a completed step; APR-OWNFINAL is
-- FinalApprover's own PR at the final step (the route allows that); APR-OWNROLE is PM's own PR at a PM-role step.
INSERT dbo.mat_pr_approval_steps(pr_id,sequence,name,approver_role,approver_id,status)
VALUES(@pr_role,1,N'Project Manager',N'Project Manager',NULL,N'Current'),
      (@pr_named,1,N'Project Manager',N'Project Manager',NULL,N'Completed'),
      (@pr_named,2,N'Final Approval',NULL,@final,N'Current'),
      (@pr_own_final,1,N'Final Approval',NULL,@final,N'Current'),
      (@pr_own_role,1,N'Project Manager',N'Project Manager',NULL,N'Current');

-- Plan change requests. Resource Plan proposals: on an approved AP-A task, a new task on inquiry AI-B, and one on closed AP-C.
INSERT dbo.resource_tasks(project_id,inquiry_id,title,assignee_id,proposed_by,created_by,state,pending_plan,created_at,updated_at)
VALUES(@project_a,NULL,N'TEST ONLY commissioning AP-A',@requester,@requester,@pm,N'Approved',N'{"assigneeId":0,"note":"more time"}',CONVERT(datetime2(0),'2026-11-01T02:00:00'),CONVERT(datetime2(0),'2026-11-25T02:00:00')),
      (NULL,(SELECT id FROM dbo.inquiries WHERE inquiry_no=N'AI-B'),N'TEST ONLY survey AI-B',@requester,@requester,@requester,N'PendingApproval',N'{"assigneeId":0,"note":"new"}',CONVERT(datetime2(0),'2026-11-26T02:00:00'),CONVERT(datetime2(0),'2026-11-26T02:00:00')),
      (@project_c,NULL,N'TEST ONLY closed AP-C',@requester,@requester,@pm,N'Approved',N'{"assigneeId":0,"note":"late"}',CONVERT(datetime2(0),'2026-11-01T02:00:00'),CONVERT(datetime2(0),'2026-11-25T02:00:00'));
-- Requests for more days: open on AP-A and AP-B, one AP-A request already answered, and one on closed AP-C.
INSERT dbo.schedule_tasks(project_id,sort_order,kind,name,origin,visibility,created_by,updated_by)
VALUES(@project_a,1,N'task',N'TEST ONLY wiring AP-A',N'PM',N'Internal',@pm,@pm),(@project_b,1,N'task',N'TEST ONLY frame AP-B',N'PM',N'Internal',@pm_other,@pm_other),
      (@project_c,1,N'task',N'TEST ONLY closed AP-C',N'PM',N'Internal',@pm,@pm);
DECLARE @task_a bigint=(SELECT id FROM dbo.schedule_tasks WHERE name=N'TEST ONLY wiring AP-A');
DECLARE @task_b bigint=(SELECT id FROM dbo.schedule_tasks WHERE name=N'TEST ONLY frame AP-B');
DECLARE @task_c bigint=(SELECT id FROM dbo.schedule_tasks WHERE name=N'TEST ONLY closed AP-C');
INSERT dbo.schedule_updates(project_id,task_id,actor_id,field,to_value,comment,request_days,occurred_at)
VALUES(@project_a,@task_a,@requester,N'request',N'+3 days',N'parts late',3,CONVERT(datetimeoffset(0),'2026-11-27T02:00:00+00:00')),
      (@project_b,@task_b,@pm_other,N'request',N'+2 days',N'frame late',2,CONVERT(datetimeoffset(0),'2026-11-27T03:00:00+00:00')),
      (@project_a,@task_a,@requester,N'request',N'+1 days',N'answered below',1,CONVERT(datetimeoffset(0),'2026-11-26T02:00:00+00:00')),
      (@project_c,@task_c,@requester,N'request',N'+5 days',N'closed project',5,CONVERT(datetimeoffset(0),'2026-11-26T02:00:00+00:00'));
-- schedule_updates is append-only except for its one answer.
UPDATE dbo.schedule_updates SET answer=N'Accepted',answer_by=@pm,answered_at=SYSUTCDATETIME() WHERE comment=N'answered below';

-- Signature steps. SIGN-A: AP-A drawing for Requester (a member). SIGN-B: AP-B drawing for Requester, who is not on AP-B, so the
-- sign route refuses it. SIGN-EM: AP-B document for the Engineering Manager role. SIGN-VIEW: AP-A step for the read-only Viewer.
-- SIGN-PAPER: a paper block, signed outside the app.
DECLARE @template bigint=(SELECT TOP(1) id FROM dbo.sign_flow_templates ORDER BY id);
DECLARE @em_role bigint=(SELECT id FROM dbo.roles WHERE code=N'Engineering Manager');
INSERT dbo.signable_documents(doc_no,doc_class,title,project_id,owner_id,signing_state,created_by)
VALUES(N'ADOC-A',N'DRAWING',N'TEST ONLY panel drawing A',@project_a,@pm,N'PENDING_SIGN',@pm),
      (N'ADOC-B',N'DRAWING',N'TEST ONLY frame drawing B',@project_b,@pm_other,N'PENDING_SIGN',@pm_other),
      (N'ADOC-EM',N'SPEC',N'TEST ONLY spec for EM',@project_b,@pm_other,N'PENDING_SIGN',@pm_other),
      (N'ADOC-VIEW',N'DRAWING',N'TEST ONLY drawing for viewer',@project_a,@pm,N'PENDING_SIGN',@pm),
      (N'ADOC-PAPER',N'DRAWING',N'TEST ONLY paper block',@project_a,@pm,N'PENDING_SIGN',@pm);
INSERT dbo.document_files(document_id,revision_label,source,storage_key,file_name,content_type,size_bytes,sha256,frozen_by)
SELECT d.id,N'A',N'UPLOADED',N'ci/'+d.doc_no,d.doc_no+N'.pdf',N'application/pdf',1,REPLICATE('a',64),d.owner_id FROM dbo.signable_documents d WHERE d.doc_no LIKE N'ADOC-%';
INSERT dbo.sign_requests(document_id,document_file_id,template_id,template_version,initiator_id,state,due_date,created_at)
SELECT d.id,f.id,@template,1,d.owner_id,N'PENDING_SIGN',CASE d.doc_no WHEN N'ADOC-A' THEN CONVERT(date,'20990301') ELSE NULL END,CONVERT(datetimeoffset(0),'2026-11-24T02:00:00+00:00')
FROM dbo.signable_documents d INNER JOIN dbo.document_files f ON f.document_id=d.id WHERE d.doc_no LIKE N'ADOC-%';
INSERT dbo.sign_steps(request_id,step_no,block_code,required_mark,assignee_user_id,assignee_role_id,anchor_code,state)
SELECT rq.id,1,N'CHECKED',CASE d.doc_no WHEN N'ADOC-PAPER' THEN N'PAPER' ELSE N'SIGNATURE' END,
       CASE d.doc_no WHEN N'ADOC-EM' THEN NULL WHEN N'ADOC-VIEW' THEN @viewer ELSE @requester END,
       CASE d.doc_no WHEN N'ADOC-EM' THEN @em_role ELSE NULL END,N'checked',N'PENDING'
FROM dbo.sign_requests rq INNER JOIN dbo.signable_documents d ON d.id=rq.document_id WHERE d.doc_no LIKE N'ADOC-%';
GO
