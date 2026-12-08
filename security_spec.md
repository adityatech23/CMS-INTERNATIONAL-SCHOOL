# Security Specification & Hardened Firestore Rules Design (Phases 1, 2, 3 & 4)

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every document path not explicitly matched is denied (`allow read, write: if false;`).
2. **Email Verification & Active Account Mandate**:
   - All staff authorization helpers (`isSuperAdmin`, `isSchoolAdmin`, `isAccountant`, `isAttendanceOfficer`, `isAdmissionStaff`, `isStudentEditor`, `isTeacher`, `isDataEntryOperator`, `isContentEditor`) strictly require `request.auth != null && request.auth.token.email_verified == true` and an active `staffInvites/{email}` document (or bootstrap Super Admin email).
   - Parent Portal access requires `isVerifiedUser()` AND an active `parentAccounts/{email}` record (`accountStatus == 'active'`) linking specific `linkedStudentDocIds` and `linkedClassNames`.
3. **School-Level Multi-Tenant Isolation**:
   - Every Phase 1, 2, 3, and 4 document stores `schoolId`.
   - `mySchoolId()` resolves from the user's active `staffInvites` or `parentAccounts` record; every authenticated `get`, `list`, `create`, `update`, and `delete` rule enforces `resource.data.schoolId == mySchoolId()` and `incoming().schoolId == mySchoolId()`.
4. **Tiered Phase 3 & Phase 4 Role-Based Access Control (RBAC)**:
   - `super_admin` & `school_admin`: Manage teacher profiles, subjects, teacher class/subject assignments, parent accounts, student links, parent query assignments, and full attendance/fees/CMS operations.
   - `teacher`:
     - Strictly scoped to `assignedClasses` on `students`, `studentEnrollments`, `attendanceRecords`, `homeworkAssignments`, and `assignmentAttachments`.
     - Can read their own `teachers` profile (and edit only permitted contact/photo/bio fields), `subjects`, and their own `teacherSubjectAssignments` / `teacherClassAssignments`.
     - Can read/reply to `parentQueries` ONLY where `assignedToEmail == request.auth.token.email`.
     - ZERO access to `feePayments`, `feeReceipts`, `studentFeeAssignments`, `feeStructures`, `studentDocuments`, or unassigned classes.
   - `parent`:
     - Strictly scoped to `linkedStudentDocIds` (`students` via `get`, `studentEnrollments`, `attendanceRecords`, `studentFeeAssignments`, `studentFeeInstallments`, `feePayments`, `feeReceipts`, `paymentAllocations`, `studentConcessions`, `feeReminders`) and `linkedClassNames` (`homeworkAssignments` & `assignmentAttachments` only when `status == 'published'`).
     - Read-only on attendance, student enrollment, fee schedules, and published notices/events.
     - Can submit/reply to `parentQueries` ONLY for their linked children (`parentOwnsStudent(studentDocId)`) and upload scoped query attachments via `/api/portal-uploads/query-attachment`.
     - Can execute online fee payments ONLY through server-verified Razorpay checkout (`/api/payments/create-order` & `/api/payments/verify`), strictly constrained in Firestore rules to `paymentMethod == 'online_gateway'` and monotonic balance reduction (`paidPaise` strictly increases, `outstandingPaise` strictly decreases, `totalAssignedPaise`/`discountPaise` immutable).
     - Strictly forbidden from editing `role`, `schoolId`, `linkedStudentDocIds`, `accountStatus`, `attendanceRecords`, or `students`.
5. **Financial, Attendance & Academic Integrity**:
   - All financial amounts use integer minor units (`*Paise`); `feePayments`, `paymentAllocations`, `feeReceipts`, `feeAdjustments`, `feeRefunds`, `paymentGatewayEvents`, `financialAuditLogs`, `attendanceCorrections`, `attendanceAuditLogs`, `parentVerificationRecords`, `queryAssignments`, `queryMessages`, and `notificationDeliveryLogs` are immutable/append-only.
   - All portal file attachments (teacher photos, homework attachments, query attachments) undergo magic-byte validation on Express and are served exclusively to authorized roles/owners via `/api/portal-files/:docKey`.

## 2. Adversarial Payloads Blocked (PERMISSION_DENIED)
1. `teacher` attempting to read `feePayments`, `feeReceipts`, `studentFeeAssignments`, or `studentDocuments` -> DENIED.
2. `teacher` assigned to `["Grade IV"]` attempting to read students, mark attendance, or publish homework for `"Grade VI"` -> DENIED.
3. `teacher` attempting to read a `parentQueries` ticket assigned to another teacher (`assignedToEmail != token.email`) -> DENIED.
4. `parent` attempting to read `students`, `attendanceRecords`, `feePayments`, or `feeReceipts` for a student ID NOT in their `linkedStudentDocIds` -> DENIED.
5. `parent` attempting to `list` the entire `students` or `parents` collection -> DENIED (`students` has no parent `list` rule; `parents` is scoped to `email == token.email`).
6. `parent` attempting to modify `linkedStudentDocIds`, `accountStatus`, or `schoolId` on their `parentAccounts` document -> DENIED.
7. `parent` attempting to update `attendanceRecords` or `students` directly -> DENIED.
8. `parent` attempting to modify `discountPaise` or `totalAssignedPaise` on `studentFeeAssignments`, or record a `cash` payment on `feePayments` -> DENIED.
9. `parent` attempting to read `draft` or `closed` `homeworkAssignments` or homework for a class not in `linkedClassNames` -> DENIED.
10. Cross-school (`schoolId != mySchoolId()`), unverified email (`email_verified == false`), or inactive teacher/parent accounts accessing any portal collection -> DENIED.

