# Deployment & API Documentation — School Website, CMS, Admissions, Student Management, Attendance, Fees, Teacher & Parent Portals (Phases 1–4)

## 1. Architecture Overview
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, React Router v7.
- **Backend**: Node.js + Express (`server.ts`) running on port `3000`, serving Vite dev middleware in development and `dist/` static build in production.
- **Database & Auth**: Firebase Firestore (configured in `firebase-applet-config.json` with explicit `firestoreDatabaseId`) and Firebase Authentication (Google Sign-In + Email/Password Sign-In & Password Reset with verified email RBAC enforced in `firestore.rules`).
- **Migrations**: Versioned schema markers in `/migrations/001_phase1_cms.json`, `/migrations/002_phase2_admissions_students.json`, `/migrations/003_phase3_attendance_fees.json`, and `/migrations/004_phase4_teacher_parent_portal.json`, applied idempotently on admin bootstrap via `schemaMigrations`.
- **Media vs Protected Document Storage**:
  - Public CMS imagery & PDFs live in `uploads/` served via `/uploads/:subpath`.
  - Confidential applicant & student documents live in `private_uploads/`, retrieved exclusively through authenticated `/api/private-files/:docKey`.
  - Phase 4 teacher photos, parent photos, homework worksheets, and parent query attachments live in `portal_uploads/`, validated via magic bytes, and retrieved exclusively through authenticated `/api/portal-files/:docKey` (`Authorization: Bearer <Firebase ID Token>`).
- **Decimal-Safe Accounting**: All monetary values (fee structures, assignments, installments, discounts, late fees, payments, allocations, refunds, receipts, and gateway orders) are persisted and computed strictly in integer paise (`1 INR = 100 paise`).

## 2. Environment Variables (`.env.example`)
- `APP_URL`: Public application URL used for `/sitemap.xml` and `/robots.txt` canonical entries.
- `GEMINI_API_KEY`: Standard environment variable template placeholder.
- `NOTIFICATION_WEBHOOK_URL` *(Optional)*: External HTTP webhook URL for forwarding automated Email/SMS/WhatsApp alerts.
- `NOTIFICATION_WEBHOOK_TOKEN` *(Optional)*: Bearer token for authenticating against `NOTIFICATION_WEBHOOK_URL`. When unset, notifications remain in-app via `notificationLogs` and `userNotifications`.
- `RAZORPAY_KEY_ID` *(Optional — Online Fee Gateway)*: Razorpay API Key ID (`rzp_test_...` for Sandbox or `rzp_live_...` for Production).
- `RAZORPAY_KEY_SECRET` *(Optional — Online Fee Gateway)*: Razorpay API Secret kept strictly on the server for order creation and HMAC-SHA256 payment signature verification.
- `RAZORPAY_WEBHOOK_SECRET` *(Optional — Online Fee Gateway)*: Webhook shared secret verifying `X-Razorpay-Signature` payloads sent to `POST /api/payments/webhook`.
- Firebase web configuration is stored in `firebase-applet-config.json`.

## 3. Payment Gateway Setup Guide (Razorpay Test & Live Modes)
1. **Unconfigured Behavior**: When `RAZORPAY_KEY_ID` or `RAZORPAY_KEY_SECRET` are omitted, all offline counter modes remain active. Both Admin Counter and Parent Online Payment views transparently inform users that Razorpay server credentials are not configured—no simulated or fake payments are ever created.
2. **Test / Live Configuration**:
   - Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in `.env` or environment secrets.
   - Configure Razorpay Dashboard Webhook URL to `https://<your-domain>/api/payments/webhook` subscribed to `payment.captured`, `order.paid`, and `payment.failed`.
   - Use **Payment Gateway & Fee Policy** inside the Admin Dashboard to toggle Test Mode flag, default grace days, daily late-fee rate, and partial payment permission.

## 4. REST API Endpoints (`server.ts`)
- `GET /api/health` — Returns `{ ok: true, timestamp }`.
- `POST /api/uploads` & `DELETE /api/uploads/:filename` — Authenticated staff CMS asset management inside `uploads/`.
- `GET /uploads/:subpath` — Serves public website assets and verified sample PDFs.
- `POST /api/private-uploads/application-doc` & `POST /api/private-uploads/student-doc` — Magic-byte validated uploads into `private_uploads/`.
- `GET /api/private-files/:docKey` & `DELETE /api/private-files/:docKey` — Authenticated streaming/removal from `private_uploads/`.
- `POST /api/portal-uploads/:kind` (`teacher-photo`, `parent-photo`, `academic-attachment`, `query-attachment`) — Role-verified portal upload storing validated files into `portal_uploads/`.
- `GET /api/portal-files/:docKey` & `DELETE /api/portal-files/:docKey` — Authenticated (`Authorization: Bearer <Firebase ID Token>`) streaming/removal from `portal_uploads/`.
- `PUT /api/staff-registry/sync` — Super Admin endpoint synchronizing `staffInvites` roles (`data/staff-registry.json`).
- `PUT /api/staff-registry/sync-teacher` — School Admin / Super Admin endpoint syncing teacher active/inactive status to server cache (refuses bootstrap super admin or non-teacher roles).
- `PUT /api/parent-registry/sync` & `POST /api/parent-registry/upsert` — Authorized admin/admission/data-entry endpoints synchronizing active parent accounts and `linkedStudentDocIds` into `data/parent-registry.json`.
- `GET /api/notifications/provider-status` & `POST /api/notifications/dispatch` — Authenticated webhook status & dispatch (`super_admin`, `school_admin`, `attendance_officer`, `accountant`, `teacher`).
- `GET /api/payments/gateway-status`, `POST /api/payments/create-order`, `POST /api/payments/verify` — Authenticated fee staff OR verified active parents strictly scoped to their own linked `studentDocId` (`403` on cross-family access).
- `POST /api/payments/webhook` — Raw-body HMAC-SHA256 `X-Razorpay-Signature` verified Razorpay webhook endpoint.
- `GET /robots.txt` — Disallows `/admin/`, `/teacher/`, `/parent/`, `/portal/`, `/api/private-files/`, `/api/private-uploads/`, `/api/portal-files/`, and `/api/portal-uploads/`, pointing to `/sitemap.xml`.
- `GET /sitemap.xml` — Generates XML sitemap covering all public school routes.

## 5. Role-Based Access Control (Staff Roles + Parent Portal)
1. `super_admin` — Full platform, user/role management, deletions, and all Phase 1–4 modules.
2. `school_admin` — Full CMS, admissions, student profiles, teacher profiles & class/subject assignments, parent portal management, parent queries inbox, attendance policies, complete fees/finance, and audit logs.
3. `accountant` — Student & parent directory read access, full Fees Dashboard, Collection Counter, Receipts & Refunds, Defaulters, Financial Reports, and Audit Trail.
4. `attendance_officer` — Attendance Dashboard, Daily Attendance marking, Authorized Corrections & History, Attendance Reports, and Notification/Cutoff Policies.
5. `admission_officer` — Admission dashboard, enquiries CRM, follow-ups, application review, converting approved applications to students, and parent queries inbox.
6. `teacher` — Dedicated **Teacher Portal (`/teacher/dashboard`)** + scoped attendance & roster access strictly limited to `assignedClasses` and `assignedToEmail` queries (zero access to fees, receipts, financial totals, or confidential admission documents).
7. `data_entry_operator` — Student registration, profile updates, protected document uploads, parent linking/account sync, plus optional `taskPermissions`.
8. `content_editor` — Website pages, news, events, notices, gallery, and media library only.
9. `parent` — Dedicated **Parent Portal (`/parent/dashboard`)** strictly scoped via `parentAccounts/{email}` to linked children's personal/academic profile, monthly attendance calendar, fee schedule/receipts/online payments, published homework/assignments, notices/events, and private parent query threads.

## 6. User Guides

### Administrator Guide
- **Manage Teachers**: Open **Admin Dashboard → Faculty & Portals → Teachers & Profiles**. Click **Add New Teacher** to generate a unique `TCH-YYYY-XXXXX` code, upload a photo, assign classes, sections, subjects, and Teacher Portal permissions. Use **Deactivate Account** to revoke access without deleting historical attendance/homework records, or **Reset Password** to trigger a reset email.
- **Manage Subjects & Assignments**: Use **Subjects & Assignments** to maintain curriculum subjects and inspect class-teacher & subject matrices.
- **Manage Parent Accounts**: Open **Student Management → Parents & Guardians**. Click **Create Parent Account** to register a guardian login, link one or more children (multi-child family support), verify contact details, toggle Portal Active/Inactive, or trigger password resets.
- **Route & Resolve Parent Queries**: Open **Faculty & Portals → Parent Queries Inbox**, filter by status/category, assign tickets to the relevant teacher or staff member, and reply inside the thread.
- **Teacher Attendance Cutoff**: Under **Attendance → Attendance Settings**, enable **Lock Teacher attendance submissions after daily cutoff time** and configure the daily cutoff time.

### Teacher Guide
- Sign in at `/portal/login` (select **Teacher** tab, Google Sign-In or Email/Password) to enter `/teacher/dashboard`.
- **Daily Attendance**: Open **Attendance**, choose your assigned class & section, and save daily marks before the school cutoff time.
- **Homework & Assignments**: Open **Homework** or **Assignments**, choose class/section/subject/due date, attach PDFs or worksheets, and set status to **Published** so linked parents immediately receive the task.
- **Students & Queries**: Review student rosters under **My Students** (assigned classes only) and reply to queries routed to you under **Parent Queries**.

### Parent Guide
- Sign in at `/portal/login` (select **Parent** tab) using the email address verified by the school office to access `/parent/dashboard`.
- **Switch Between Children**: If multiple siblings are linked, use the **Active Child** selector in the top header bar.
- **Attendance Calendar**: Open **Attendance** to inspect the interactive color-coded monthly calendar, click any marked date to view remarks, or click **Report Discrepancy** to message the school.
- **Fees, Receipts & Online Payment**: Review fee breakdowns and installment dates under **Fee Structure & Dues**, print official receipts under **Fee Receipts**, or pay dues via Razorpay under **Online Payment** (when configured by the school).
- **Homework & Communication**: Download published worksheets under **Homework** and **Assignments**, or submit categorized support tickets under **Queries & Messages**.

## 7. Build & Deployment Commands
```bash
npm install
npm run lint
npm run lint:rules
npm run build
NODE_ENV=production npm start
```

