# Estimate Cost หน้าตาเดียว — ผลแก้และผลตรวจ (27 พ.ย. 2026)

คำสั่งเจ้าของงาน: "ลุยเลย ฉันอยากยกเลิก V1 ออกและไม่มี V1,V2 ด้วย" · แบบที่อนุมัติ: mockup **B** (หัวกระชับ + แท็บเดิม) + ปุ่มลัดไปยังปัญหาจาก **A**
ฐานโค้ด: `feat/estimate-cost-searchable-pickers` (lane 1) ที่รวม `IoT-Team-Center/main` `a63e09fd` แล้ว · สาขานี้ `feat/estimate-cost-single-ui`

## สรุปสั้น

- กลุ่ม Estimating ทั้ง 6 หน้า (`estimates`, `price`, `quotations`, `missing`, `module-templates`, `labor-packages`) ใช้หน้าตา Pegasus แบบเดียว ไม่มี V1, ไม่มีปุ่ม V1/V2, ไม่อ่าน/ไม่เขียน `tomas-tech-estimate-look:<userId>` อีก ค่าเก่าที่ค้างในเบราว์เซอร์ไม่มีผล
- รายการ Estimate: แถบสรุปสถานะเป็นตัวกรองสถานะ, สถานะคอลัมน์แรก, เลข Estimate เป็นลิงก์ (ตัดแท็บสถานะ V1 และลูกศรท้ายแถว)
- Workspace: หัวกระชับ (เลข · Revision + สถานะเหนือชื่องาน, การทำงานอื่น + ปุ่มหลักหนึ่งปุ่ม) และแถบสถานะ (ต้นทุนรวม, ปุ่ม "ดูต้นทุนแยกตามหมวด" กดเดียว ใช้คีย์บอร์ดได้, ปุ่มแดง "ต้องแก้ก่อนส่ง" แยกจากปุ่มเหลือง "คำเตือน · ไม่บังคับ", ขั้นตอน, ผู้อนุมัติ) แท็บเดิมทั้งหมด ค่าเริ่มต้นยังเป็นแท็บสรุป
- แท็บตรวจสอบแยก "ต้องแก้ก่อนส่งตรวจ" กับ "คำเตือน · ไม่บังคับ" โดยไม่เปลี่ยน severity หรือการคำนวณความพร้อมของ server
- ปุ่มลัด: ปัญหาค่าแรงวิศวกรรมพาไปสาขาวิศวกรรมพร้อมแถวพิมพ์กิจกรรม; ปัญหารายแถวพาไปแท็บของแถว เลื่อนให้เห็น โฟกัส และไฮไลต์
- ไม่มี migration · ไม่แตะ API, permission, rowVersion, revision/approval flow หรือยอด ERP Summary

## บั๊กปลายทาง Engineering Man-hour (จำลองบน base ก่อนแก้)

- **base `0745a909`** (V1 และ V2 เหมือนกัน): Estimate ที่มีแต่ค่าเดินทางของ Installation และไม่มี man-hour → server ส่ง `engineering_manhour_required` → ปุ่ม "Open affected section" พาไปแท็บ Labor แต่เปิดส่วน **Installation & service** (ส่วนแรกที่มีรายการ) และปุ่ม "Add activity · Installation & service"
- กฎ server นับเฉพาะ man-hour ที่ cost type = `Engineering` (`fn_estimate_validation`) ส่วน Installation ได้ cost type `Installation` → เพิ่มกิจกรรมตรงนั้นแล้ว error ไม่หาย
- **แก้แล้ว**: เปิดสาขาวิศวกรรม (ส่วนงานที่มอบหมายให้ผู้ใช้คนนั้น → สาขาวิศวกรรมแรกที่มีรายการ → Electrical) พร้อมแถวกิจกรรมใหม่ที่โฟกัสอยู่ บันทึกแล้ว server ปลด error จริง (`POST manhour-lines 201`, `costType: "Engineering"`)
- ระหว่างตรวจพบอีกจุด: `editableSections` ของ workspace คือรหัสหมวดต้นทุนทั้งหมด (01–10) ไม่ใช่ส่วนงานที่มอบหมาย จึงใช้ `assignments` ที่ owner/support เป็นผู้ใช้คนนั้นแทน

## ผลตรวจในเบราว์เซอร์ (Edge headless, คลิกจริง)

ระบบที่ใช้ตรวจ: แอปทั้งตัว (`ProductionApp`) บน Vite + route Estimate จริงของ `backend-node` บน **LocalDB ชั่วคราวที่สร้างจาก `020_deploy_fresh_database.sql`** ข้อมูลตัวอย่างล้วน, ERP ไม่เชื่อมต่อ (`erp = null`), อีเมลปิด, ผู้ใช้ 5 สิทธิ์ (Owner Engineer, Electrical Engineer ที่ได้รับมอบหมายเฉพาะส่วน, Approver ที่อยู่ใน `estimate_approvers`, Viewer อ่านอย่างเดียว, Admin)

| ชุด | ครอบคลุม | ผล |
|---|---|---|
| base-repro | จำลองบั๊ก Man-hour บน base ทั้ง V1/V2 | ยืนยันบั๊ก (Installation & service) |
| Q1 | ค่า look เก่า `v1`, `v2`, ค่าเพี้ยน, ไม่มีค่า → หน้าเดียวกันทั้งก่อน/หลัง reload, ไม่เขียนค่าใหม่ · โครง DOM workspace เท่ากันระหว่าง v1/v2 · 6 route บน 1440×900 และ 390×844 ไม่มี error ไม่มี scroll ข้าง · mark ของ portal หายเมื่อออกจากกลุ่ม | 40/40 |
| Q2 | Draft E1 (Owner): หัว/ยอด/ปุ่มหลักอยู่บน 300px แรก · Submit ถูกพักพร้อมเหตุผล · แยกปุ่มแดง/เหลือง · breakdown เปิดด้วย Enter ปิดด้วย Space (aria-controls) · ช่องในแถบเปิดแท็บของมัน · ปุ่มลัด Man-hour → Electrical + แถวกิจกรรมโฟกัส · บันทึกแล้วอ่านกลับ (blocker เหลือ 1) · ปุ่มลัดแถว → CAM-1200 ไฮไลต์+โฟกัส+อยู่ในจอ แล้วจางหาย · แท็บตรวจสอบแยกกลุ่ม · แก้ราคาใน editor (`PUT 200`) → ไม่มี blocker · ปุ่มเหลือง → กลุ่มคำเตือน · reload คง Estimate/แท็บ/ข้อมูล · จัดหมวด ERP ใน UI (`PUT erp-mappings 200`) และยอด ERP Summary = ยอดหัว · Submit (`200`) → Approver อนุมัติ (`200`, ไม่มีการส่ง ERP) → Export to ERP เป็นปุ่มหลัก · Create revision ต้องใส่เหตุผล → R01 Draft | 34/34 |
| Q3 | ค้นหา/ตัวกรองสถานะ/ตัวเลือกลูกค้า (ส่ง `customerId`) · New estimate: inquiry ถูกเลือกให้, ช่องกำหนดส่งบังคับ, สร้างผ่าน route จริง (`201`) แล้วเห็น start panel · ผู้รับผิดชอบเฉพาะส่วน (Mechanical) → ปุ่ม "เพิ่มค่าแรงวิศวกรรม" เปิดสาขา Mechanical ของตัวเอง · Viewer: ไม่มีปุ่ม workflow, ปุ่มลัดพาไปและไฮไลต์แต่ไม่เปิด editor, ไม่มีปุ่มเพิ่ม · Approved E2: Export to ERP, ขั้นครบ, hand-off อยู่แท็บสรุปเท่านั้น, Cost Items อ่านอย่างเดียว, ยอด ERP = ยอดหัว, เมนูมี Create Revision/Export Excel · Inquiry → Estimate · มือถือ 390: ไม่มี scroll ข้าง, ปุ่มหลัก/การทำงานอื่น/ยอด/breakdown/แท็บอยู่ในจอ, dialog เพิ่มรายการและเมนูอยู่ในจอ | 28/28 |
| Q4 | Locked (ตั้งใน LocalDB): Owner/Viewer อ่านอย่างเดียว แสดงเป็น "Approved" ตาม mapping เดิม, hand-off อยู่แท็บสรุป, มือถือภาษาญี่ปุ่นไม่มี scroll ข้าง, รายการนับ Locked ใต้ "ทั้งหมด" เท่านั้น | 10/10 |
| Q5 | 1440×900: หัวตาราง Cost Items + อย่างน้อย 5 แถวเห็นโดยไม่เลื่อน ทั้งก่อนและหลังเปิด/ปิด breakdown · หัว แถบ ปุ่ม และกลุ่มตรวจสอบเป็นภาษาไทย/อังกฤษ/ญี่ปุ่น | 9/9 |

รวม **121/121** ข้อ (ไม่นับ base-repro) · ภาพและผลดิบ: `orca/workspaces/02. IoT Team application/qa-evidence/estimate-single-ui-2026-11-27/` (`shots/`, `results/`, `harness/` ไว้รันซ้ำ)

## ผลตรวจอัตโนมัติ

- `bun run lint` ผ่าน · `bun run typecheck` ผ่าน · `bun test ./tests/` **900 ผ่าน, 2 skip (integration ตามสภาพแวดล้อม), 0 ล้ม**
- oxfmt บนไฟล์ที่สาขาแก้ทั้งหมด (เนื้อหาที่ commit) ผ่าน · `git diff --check` ผ่าน
- เทสต์ใหม่/ปรับ: `tests/estimate-single-ui.test.mjs` (แทน `estimate-look-v2.test.mjs`), `tests/estimate-ux.test.mjs` (เลือกสาขาวิศวกรรม, แยก blocking/advisory), `guides.test.mjs`, `project-scope.test.mjs`, `production-guardrails.test.mjs`, `sales-look-v2.test.mjs` (เลิก import key ของ Estimate)

## How-to guide

- `estimate-look-v2` (สอนกด V2/V1) ลบออกเพราะไม่มีสวิตช์แล้ว แทนด้วย `estimate-workspace` 3 ภาษา: แถบสรุปสถานะ → เปิด Estimate → ต้นทุนรวมและ breakdown (`estimate.total`) → ต้องแก้/คำเตือน (`estimate.checks`) → ปุ่มหลักและการทำงานอื่น
- mark เดิมที่ guide อื่นใช้ยังอยู่ครบ (`estimate.summary`, `estimate.list`, `estimate.moreActions`, `estimate.submit`, `estimate.approve`, `estimate.review`)

## ข้อจำกัดที่ต้องรู้

- ตรวจบน fixture + LocalDB เท่านั้น ยังไม่ได้ตรวจกับผู้ใช้จริงบน production และไม่ได้ส่ง ERP จริง (ไม่ได้เชื่อม Pegasus ERP)
- harness ใช้ PowerShell bridge ต่อ LocalDB ซึ่งคืน rowversion ที่เป็น NULL เป็นค่าว่าง จึงแก้ใน bridge ทดสอบให้เป็น null เหมือน driver จริง (ใน DB ยืนยันแล้วว่าเป็น NULL) ไม่ได้แก้โค้ดแอป
- แท็บเมื่อเข้าจาก Inquiry/ลิงก์คือแท็บที่ผู้ใช้เปิดไว้ล่าสุดของ Estimate นั้น (พฤติกรรมเดิม) ถ้าไม่มีจึงเป็นแท็บสรุป
- แอปมี 7 แท็บที่เห็นได้ (รวม Review ไว้ในแท็บสรุป และ Compare ไว้ในแท็บ Revision) จึงคงแท็บเดิมตามที่ผู้ใช้คุ้นเคย ไม่ได้แยกเป็น 9 แท็บแบบ mockup
- ข้อความ "My estimates / All estimates" ยังเป็นภาษาอังกฤษในโหมดไทย (มีมาก่อน ไม่ได้อยู่ในขอบเขตนี้)
- คู่มือ Sales (`sales-look-v2`) ยังพูดถึงการเก็บค่าแยกจากกลุ่ม Estimating — ไม่ได้แตะตามคำสั่งให้คง SalesLook ไว้
