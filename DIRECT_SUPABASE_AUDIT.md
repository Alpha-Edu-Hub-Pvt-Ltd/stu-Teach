# Direct mobile database calls

This inventory precedes the transport changes. The paths below reach Supabase PostgREST or Storage from stu-Teach. The mobile claim is sent as a request header via a separate claim endpoint. A claim header alone does not prove RLS enforcement.

No relevant RLS policy or definition for the four app RPCs was present in the audited website SQL. Unverified means the deployment's policy and effective access are unknown from the checked-in source. That also applies to storage object policies and to functions whose security mode or grants may affect RLS. The inventory does not report successful access against a deployed database.

| Call | services/supabase.ts line at audit | Operation | Direct transport | Relations named in method | RLS |
|---|---:|---|---|---|---|
| supabaseFetch | 670 | Transport helper | PostgREST / storage | — | Unverified |
| getStudentAttendance | 710 | Read | PostgREST / storage | institutional_attendance_records | Unverified |
| getNotices | 759 | Read | PostgREST / storage | institutional_notices | Unverified |
| getStudentFeeOverview | 793 | Read | PostgREST / storage | institutional_fee_receipts, institutional_fee_structures, institutional_students | Unverified |
| getStudentLeaves | 939 | Read | PostgREST / storage | institutional_leave_applications | Unverified |
| applyStudentLeave | 966 | Write | PostgREST / storage | institutional_leave_applications | Unverified |
| getTeacherLeaves | 1002 | Read | PostgREST / storage | institutional_leave_applications | Unverified |
| applyTeacherLeave | 1029 | Write | PostgREST / storage | institutional_leave_applications | Unverified |
| getHomeroomStudentLeaves | 1066 | Read | PostgREST / storage | institutional_leave_applications | Unverified |
| reviewLeaveApplication | 1081 | Read and write | PostgREST / storage | institutional_leave_applications | Unverified |
| saveHomeroomAttendance | 1110 | Write | PostgREST / storage | institutional_attendance_records | Unverified |
| getAssignments | 1148 | Read | PostgREST / storage | institutional_assignments | Unverified |
| createAssignment | 1166 | Write | PostgREST / storage | institutional_assignments | Unverified |
| extendAssignmentDueDate | 1225 | Write | PostgREST / storage | institutional_assignments | Unverified |
| getAssignmentSubmissionCounts | 1249 | Read | PostgREST / storage | institutional_assignment_submissions | Unverified |
| syncAssignmentGradebook | 1270 | Write | PostgREST / storage | institutional_assignments | Unverified |
| getAssignmentSubmissions | 1300 | Read | PostgREST / storage | institutional_assignment_submissions | Unverified |
| upsertAssignmentSubmission | 1321 | Read and write | PostgREST / storage | institutional_assignment_submissions, institutional_assignments | Unverified |
| gradeSubmissionInDb | 1412 | Read and write | PostgREST / storage | institutional_assignment_submissions, institutional_assignments | Unverified |
| getTeacherStaffRecord | 1468 | Read | PostgREST / storage | institutional_staff | Unverified |
| getGradingScales | 1507 | Read | PostgREST / storage | institutional_grading_scales | Unverified |
| getExaminations | 1522 | Read | PostgREST / storage | institutional_examinations | Unverified |
| getHomeroomClassSubjects | 1535 | Read | PostgREST / storage | institutional_exam_papers, institutional_examinations, institutional_timetable_master | Unverified |
| getHomeroomStudents | 1618 | Read | PostgREST / storage | institutional_students | Unverified |
| getClassExamMarks | 1638 | Read | PostgREST / storage | institutional_exam_marks | Unverified |
| upsertExamMarks | 1664 | Write | PostgREST / storage | institutional_exam_marks, institutional_examinations, institutional_result_audits | Unverified |
| getStudentExamReports | 1737 | Read | PostgREST / storage | institutional_attendance_records, institutional_exam_marks, institutional_exam_papers, institutional_examinations | Unverified |
| getHomeroomByTeacher | 2068 | Read | PostgREST / storage | institutional_classes | Unverified |
| getHomeroomByClass | 2087 | Read | PostgREST / storage | institutional_classes | Unverified |
| getStudentBundle | 2108 | Read | get_student_complete_bundle | — | Unverified |
| getFacultyBundle | 2130 | Read | get_faculty_complete_bundle | — | Unverified |
| getPendingInvitationsForUser | 2150 | Read | PostgREST / storage | institutional_class_invitations, institutional_classes | Unverified |
| getStudentEnrollments | 2202 | Read | PostgREST / storage | institutional_class_enrollments | Unverified |
| respondToClassInvitation | 2226 | Write | respond_to_class_invitation | — | Unverified |
| joinClassByInviteCode | 2250 | Write | join_class_by_invite_code | — | Unverified |
| getPendingEvaluationQueue | 2272 | Read | PostgREST / storage | institutional_assignment_submissions, institutional_assignments | Unverified |
| getInstitutionAppDisplayName | 2339 | Read | PostgREST / storage | institutions | Unverified |
| uploadStudyMaterialFile | 2354 | Write | PostgREST / storage | — | Unverified |
| getStudyMaterialsByTeacher | 2401 | Read | PostgREST / storage | institutional_study_materials | Unverified |
| createStudyMaterial | 2432 | Write | PostgREST / storage | institutional_study_materials | Unverified |
| upsertUserPushToken | 2471 | Write | PostgREST / storage | user_push_tokens | Unverified |
| getUserNotificationPreferences | 2505 | Read | PostgREST / storage | user_push_tokens | Unverified |
| syncStaffSubjects | 2536 | Read and write | PostgREST / storage | institutional_staff_subjects | Unverified |
| createLessonLog | 2582 | Write | PostgREST / storage | institutional_lesson_logs | Unverified |
| getClassElectiveEnrollments | 2617 | Read | PostgREST / storage | student_subject_enrollments | Unverified |

The student bundle reads the profile, enrollment, timetable, attendance, assignments, submissions, examinations, marks, fees, notices and leave data. The faculty bundle reads staff, homeroom, class rosters, timetable, payroll, leave, assignments and notices. Those relation sets are described by the existing specs and DTOs. Verify each against the exported definition. The invitation RPCs are write operations.

## Export the existing definitions and policies

Run the following **read-only queries** in the SQL Editor of the project that already has the functions. Send the result rows as a file. Function definitions are sufficient to start reviewing the migration. Please also send the policy results and function grants if available. Do not include credentials, connection strings, API keys, or student data.

```sql
SELECT n.nspname AS schema_name,
       p.proname AS function_name,
       pg_get_function_identity_arguments(p.oid) AS identity_arguments,
       pg_get_functiondef(p.oid) AS definition,
       p.prosecdef AS security_definer,
       p.proacl AS grants
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname IN ('public', 'private')
  AND p.prokind = 'f'
  AND p.proname IN (
    'get_student_complete_bundle',
    'get_faculty_complete_bundle',
    'join_class_by_invite_code',
    'respond_to_class_invitation',
    'decode_alpha_claim'
  )
ORDER BY n.nspname, p.proname, identity_arguments;
```

```sql
SELECT n.nspname AS schemaname, c.relname AS tablename,
       c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS rls_forced,
       p.policyname, p.permissive, p.roles, p.cmd, p.qual, p.with_check
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
LEFT JOIN pg_catalog.pg_policies p ON p.schemaname = n.nspname AND p.tablename = c.relname
WHERE c.relkind IN ('r', 'p') AND ((n.nspname = 'public' AND (
    c.relname LIKE 'institutional_%'
    OR c.relname IN (
      'student_subject_enrollments', 'institutions',
      'user_push_tokens', 'user_notification_preferences'
    )
  )) OR (n.nspname = 'storage' AND c.relname = 'objects'))
ORDER BY schemaname, tablename, policyname;
```

Include private.decode_alpha_claim and the definitions of other custom policy and RPC helpers referenced by those results. If the policies are on other relations returned by a bundle, include those as well.
