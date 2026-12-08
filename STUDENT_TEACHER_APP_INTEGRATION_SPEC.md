# Database Communication & API Integration Specification

This specification documents the backend database communication protocol, schemas, endpoints, and data contracts connecting client applications to the hosted **Alpha Edu Hub** platform.

---

## 1. Network Protocol & Authentication Gateway

### 1.1 Gateway Configuration
- **Production API Base URL:** `https://alphaeduhub.in`
- **Database Engine:** PostgreSQL (Supabase with connection pooling)
- **Transport Security:** HTTPS / TLS 1.3
- **Data Serialization:** `application/json`

### 1.2 Authentication & Tenant Context Headers
Every authenticated database request requires the following headers:

| Header Name | Type | Description |
| :--- | :--- | :--- |
| `Authorization` | `Bearer <JWT_TOKEN>` | Signed HS256 JWT issued upon successful authentication |
| `x-institution-id` | `UUID` | Active tenant identifier (`user.tenantId`) scoping all queries |
| `Content-Type` | `application/json` | JSON payload serialization format |

---

## 2. Relational Database Schema & Table Mappings

```sql
-- 1. Institutional Staff (Teachers & Faculty)
CREATE TABLE IF NOT EXISTS institutional_staff (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    staff_code VARCHAR(50) UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone VARCHAR(30),
    designation TEXT NOT NULL,
    department TEXT NOT NULL,
    monthly_salary NUMERIC(12,2) DEFAULT 0,
    personal_details JSONB DEFAULT '{}', -- dob, address, emergency_contact, blood_group, qualifications, bio
    leave_details JSONB DEFAULT '{"casual_leave_quota": 12, "casual_leave_taken": 0, "casual_leave_balance": 12}',
    academic_duties JSONB DEFAULT '{}', -- homeroomClass, subjectsTaught
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Institutional Students
CREATE TABLE IF NOT EXISTS institutional_students (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    student_code VARCHAR(50) UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    student_email TEXT NOT NULL,
    class_grade VARCHAR(20) NOT NULL,
    section VARCHAR(10) NOT NULL,
    roll_number VARCHAR(20) NOT NULL,
    dob DATE,
    gender VARCHAR(20),
    blood_group VARCHAR(10),
    parent_name TEXT,
    parent_phone VARCHAR(30),
    parent_email TEXT,
    emergency_contact VARCHAR(30),
    address TEXT,
    attendance_percentage NUMERIC(5,2) DEFAULT 0,
    fee_status VARCHAR(20) DEFAULT 'Due',
    fee_amount_due NUMERIC(12,2) DEFAULT 0,
    fee_amount_paid NUMERIC(12,2) DEFAULT 0,
    fee_history JSONB DEFAULT '[]',
    remarks JSONB DEFAULT '[]',
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Digital Courseware & Study Materials
CREATE TABLE IF NOT EXISTS institutional_study_materials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    uploaded_by UUID NOT NULL REFERENCES institutional_staff(id) ON DELETE CASCADE,
    teacher_name TEXT NOT NULL,
    class_grade TEXT NOT NULL,
    section TEXT NOT NULL,
    subject TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    file_url TEXT NOT NULL,
    file_name TEXT,
    file_size_bytes BIGINT DEFAULT 0,
    file_type TEXT DEFAULT 'application/pdf',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Faculty Payroll & Salary Slips
CREATE TABLE IF NOT EXISTS institutional_salary_slips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    staff_id UUID NOT NULL REFERENCES institutional_staff(id) ON DELETE CASCADE,
    billing_month VARCHAR(20) NOT NULL,
    billing_year INT NOT NULL,
    basic_pay NUMERIC(12,2) NOT NULL DEFAULT 0,
    hra NUMERIC(12,2) NOT NULL DEFAULT 0,
    special_allowance NUMERIC(12,2) NOT NULL DEFAULT 0,
    pf_deduction NUMERIC(12,2) NOT NULL DEFAULT 0,
    tax_deduction NUMERIC(12,2) NOT NULL DEFAULT 0,
    other_deductions NUMERIC(12,2) NOT NULL DEFAULT 0,
    net_salary NUMERIC(12,2) NOT NULL DEFAULT 0,
    payment_status VARCHAR(20) DEFAULT 'PAID',
    transaction_ref VARCHAR(100),
    disbursed_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Student & Faculty Leave Applications
CREATE TABLE IF NOT EXISTS institutional_leave_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    applicant_id UUID NOT NULL,
    applicant_type VARCHAR(20) NOT NULL, -- 'STUDENT' | 'TEACHER'
    applicant_code TEXT NOT NULL,
    applicant_name TEXT NOT NULL,
    leave_type VARCHAR(30) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    days_count INT NOT NULL DEFAULT 1,
    reason TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'PENDING',
    reviewed_by TEXT,
    remarks TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 3. Authentication & Session Endpoints

### 3.1 Unified Login
- **URL:** `POST /api/auth/login`
- **Payload:**
  ```json
  {
    "email": "faculty@alphaeduhub.in",
    "password": "Password123"
  }
  ```
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "userId": "d748f2c3-88bc-4613-ba14-5b4d7904001a",
      "tenantId": "c86a6358-86d1-4ba2-bfce-4a7b97e58428",
      "role": "TEACHER",
      "email": "faculty@alphaeduhub.in",
      "firstName": "Anupam",
      "lastName": "Yadav",
      "avatarUrl": null,
      "mustChangePassword": false
    },
    "redirectUrl": "/new-teacher"
  }
  ```

### 3.2 Change Password
- **URL:** `POST /api/auth/change-password`
- **Payload:**
  ```json
  {
    "email": "user@alphaeduhub.in",
    "oldPassword": "TemporaryPassword123",
    "newPassword": "NewSecurePassword456!"
  }
  ```

### 3.3 Session Logout
- **URL:** `POST /api/auth/logout`

---

## 4. Student Platform API Communication

### 4.1 Student Profile & Fee Ledger
- **Endpoint:** `GET /api/institution/students/:id`
- **URL Parameter:** `:id` = `user.userId`
- **Response:**
  ```json
  {
    "success": true,
    "student": {
      "id": "d748f2c3-88bc-4613-ba14-5b4d7904001a",
      "institution_id": "c86a6358-86d1-4ba2-bfce-4a7b97e58428",
      "institution_name": "Delhi Public Academy",
      "student_code": "STU-2026-101",
      "full_name": "Anupam Yadav",
      "student_email": "stu-2026-101@alphaeduhub.in",
      "class_grade": "Class 10",
      "section": "A",
      "roll_number": "101",
      "dob": "2010-05-14",
      "gender": "Male",
      "blood_group": "B+",
      "parent_name": "Rajesh Yadav",
      "parent_phone": "+919876543210",
      "parent_email": "parent.rajesh@gmail.com",
      "emergency_contact": "+919876543210",
      "address": "42 Civil Lines, North Campus",
      "attendance_percentage": "96.4",
      "fee_status": "Paid",
      "fee_amount_due": 0,
      "fee_amount_paid": 45000,
      "fee_history": [
        {
          "receiptNo": "REC-2026-904",
          "date": "2026-04-10",
          "amount": 45000,
          "term": "Term 1 Tuition & Library Fee",
          "status": "Paid"
        }
      ],
      "remarks": [
        {
          "date": "2026-10-15",
          "author": "Dr. Anand Ramanujan",
          "text": "Excellent participation in advanced mathematics seminar."
        }
      ],
      "status": "active"
    }
  }
  ```

### 4.2 Master Timetable Grid
- **Endpoint:** `GET /api/institution/timetable`
- **Response:**
  ```json
  {
    "success": true,
    "academicYear": "2026-2027",
    "status": "active",
    "periodsCount": 8,
    "schedule": {
      "Class 10-A": {
        "Monday": [
          {
            "period": 1,
            "time": "08:30 - 09:15",
            "subject": "Mathematics",
            "teacher": "Dr. Anand Ramanujan",
            "room": "Room 204"
          }
        ]
      }
    }
  }
  ```

### 4.3 Institutional Notices & Circulars
- **Endpoint:** `GET /api/institution/notices`
- **Response:**
  ```json
  {
    "success": true,
    "notices": [
      {
        "id": "not-1",
        "title": "Annual Sports Meet 2026 Schedule",
        "category": "Events",
        "priority": "High",
        "date": "2026-11-20",
        "content": "All students must report in full physical education uniform by 08:00 AM."
      }
    ]
  }
  ```

### 4.4 Student Examination Report Card
- **Endpoint:** `GET /api/institution/results/report-card?student_id=:id`

---

## 5. Teacher & Faculty Platform API Communication

### 5.1 Teacher Dashboard & Roster Summary
- **Endpoint:** `GET /api/teacher/dashboard?staff_id=:id`
- **Response:**
  ```json
  {
    "success": true,
    "teacher": {
      "id": "fac-uuid-1234",
      "staff_code": "FAC-2026-001",
      "full_name": "Dr. Anand Ramanujan",
      "email": "anand.ramanujan@gmail.com",
      "phone": "+919871122331",
      "designation": "Senior Mathematics Faculty",
      "department": "Mathematics",
      "academic_duties": {
        "homeroomClass": "Class 10-A",
        "subjectsTaught": ["Mathematics", "Statistics"]
      }
    },
    "assignedHomeroom": "Class 10-A",
    "classes": [
      { "name": "Class 10-A", "studentCount": 38, "subject": "Mathematics" },
      { "name": "Class 12-B", "studentCount": 32, "subject": "Calculus" }
    ],
    "students": [
      {
        "id": "d748f2c3-88bc-4613-ba14-5b4d7904001a",
        "student_code": "STU-2026-101",
        "full_name": "Anupam Yadav",
        "class_grade": "Class 10",
        "section": "A",
        "roll_number": "101",
        "attendance_percentage": "96.4",
        "fee_status": "Paid"
      }
    ],
    "stats": {
      "assignedClassesCount": 2,
      "totalStudentsCount": 70,
      "attendanceRate": "96.8%",
      "pendingEvaluationsCount": 4
    }
  }
  ```

### 5.2 Faculty Profile Dossier (Flattened Properties)
- **Get Profile:** `GET /api/teacher/profile?staff_id=:id`
- **Update Profile:** `PUT /api/teacher/profile`
- **Update Payload:**
  ```json
  {
    "staff_id": "fac-uuid-1234",
    "phone": "+918707726019",
    "alt_phone": "+919123456789",
    "emergency_contact": "+918707726019",
    "address": "Faculty Quarters, Block B, Main Campus",
    "academic_qualifications": "M.Sc. Mathematics, B.Ed.",
    "bio": "Senior mathematics educator passionate about algorithmic reasoning."
  }
  ```
- **Response:**
  Returns flattened attributes at top-level `teacher`: `address`, `emergency_contact`, `date_of_birth`, `academic_qualifications`, `blood_group`, `alt_phone`, `bio`, `leave_balance`, `salary_net`.

### 5.3 Dedicated Faculty Timetable
- **Endpoint:** `GET /api/teacher/timetable?staff_id=:id&day=:day`
- **Parameters:**
  - `staff_id`: Teacher UUID or staff code
  - `day` (optional): `Monday`, `Tuesday`, `Wednesday`, `Thursday`, `Friday`, `Saturday`
- **Response:**
  ```json
  {
    "success": true,
    "teacher": {
      "id": "fac-uuid-1234",
      "staff_code": "FAC-2026-001",
      "full_name": "Dr. Anand Ramanujan",
      "designation": "Senior Faculty",
      "department": "Mathematics"
    },
    "day": "Monday",
    "daySchedule": [
      {
        "id": "tt-Monday-1",
        "day": "Monday",
        "periodNumber": 1,
        "timeRange": "08:30 AM - 09:15 AM",
        "startTime": "08:30 AM",
        "endTime": "09:15 AM",
        "subject": "Mathematics",
        "classTitle": "Class 10-A",
        "room": "Room 204",
        "building": "Academic Block",
        "isBreak": false,
        "isFreePeriod": false,
        "status": "upcoming"
      }
    ],
    "weeklySchedule": {
      "Monday": [ /* slots */ ],
      "Tuesday": [ /* slots */ ]
    },
    "totalWeeklyClasses": 24
  }
  ```

### 5.4 Faculty Leave Quota & Applications
- **Get Quota & History:** `GET /api/teacher/leave?staff_id=:id`
- **Response:**
  ```json
  {
    "success": true,
    "quota": {
      "casual_leave_quota": 12,
      "casual_leave_taken": 2,
      "casual_leave_balance": 10,
      "earned_leave_quota": 15,
      "earned_leave_taken": 0,
      "earned_leave_balance": 15,
      "medical_leave_quota": 10,
      "medical_leave_taken": 0,
      "medical_leave_balance": 10,
      "total_remaining_days": 35
    },
    "leave_balance": 10,
    "applications": [
      {
        "id": "leave-1740000000",
        "leave_type": "casual",
        "start_date": "2026-12-10",
        "end_date": "2026-12-11",
        "days_count": 2,
        "reason": "Family function",
        "status": "PENDING",
        "applied_at": "2026-11-27T10:00:00Z"
      }
    ]
  }
  ```
- **Apply for Leave:** `POST /api/teacher/leave`
- **Payload:**
  ```json
  {
    "staff_id": "fac-uuid-1234",
    "leave_type": "casual",
    "start_date": "2026-12-10",
    "end_date": "2026-12-11",
    "days_count": 2,
    "reason": "Personal work"
  }
  ```

### 5.5 Courseware & Digital Study Materials
- **List Materials:** `GET /api/teacher/materials?class_grade=:grade&section=:sec&subject=:subj&staff_id=:id`
- **Response:**
  ```json
  {
    "success": true,
    "count": 1,
    "materials": [
      {
        "id": "mat-uuid-1",
        "title": "Calculus Foundations Chapter 3",
        "description": "Derivative applications and worked examples.",
        "subject": "Mathematics",
        "classGrade": "Class 10",
        "section": "A",
        "targetClass": "Class 10 - Section A",
        "fileUrl": "https://storage.alphaeduhub.in/materials/ch3.pdf",
        "fileName": "ch3.pdf",
        "fileSizeBytes": 2450000,
        "fileType": "application/pdf",
        "teacherName": "Dr. Anand Ramanujan",
        "createdAt": "2026-11-27T10:00:00Z"
      }
    ]
  }
  ```
- **Upload / Publish Material:** `POST /api/teacher/materials`
- **Payload:**
  ```json
  {
    "staff_id": "fac-uuid-1234",
    "classGrade": "Class 10",
    "section": "A",
    "subject": "Mathematics",
    "title": "Calculus Foundations Chapter 3",
    "description": "Derivative applications and worked examples.",
    "fileUrl": "https://storage.alphaeduhub.in/materials/ch3.pdf",
    "fileName": "ch3.pdf",
    "fileSizeBytes": 2450000,
    "fileType": "application/pdf"
  }
  ```

### 5.6 Faculty Payroll & Monthly Salary Slips
- **Endpoint:** `GET /api/teacher/payroll?staff_id=:id`
- **Response:**
  ```json
  {
    "success": true,
    "teacher": {
      "id": "fac-uuid-1234",
      "staff_code": "FAC-2026-001",
      "full_name": "Dr. Anand Ramanujan",
      "monthly_salary": 58400
    },
    "salary_net": 52620,
    "latestSlip": {
      "id": "slip-uuid-1",
      "billingMonth": "November",
      "billingYear": 2026,
      "cycle": "November 2026",
      "basicPay": 32120,
      "hra": 14600,
      "specialAllowance": 11680,
      "grossSalary": 58400,
      "pfDeduction": 3854,
      "taxDeduction": 1926,
      "otherDeductions": 0,
      "totalDeductions": 5780,
      "netSalary": 52620,
      "paymentStatus": "PAID",
      "transactionRef": "TXN-2026-SLIP101",
      "disbursedAt": "2026-11-25T00:00:00Z"
    },
    "salarySlips": [ /* historical slips */ ]
  }
  ```

### 5.7 Homework Assignments & Tasks
- **List Assignments:** `GET /api/teacher/assignments?teacher_id=:id`
- **Create Assignment:** `POST /api/teacher/assignments`
- **Payload:**
  ```json
  {
    "title": "Quadratic Equations Problem Set 4",
    "description": "Complete problems 1 to 15 on page 84.",
    "classGrade": "Class 10",
    "section": "A",
    "dueDate": "2026-12-05",
    "totalMarks": 25
  }
  ```

### 5.8 Gradebook & Marks Entry
- **Submit Student Marks:** `POST /api/institution/results/marks`
- **Payload:**
  ```json
  {
    "examId": "exam-midterm-2026",
    "subject": "Mathematics",
    "classGrade": "Class 10",
    "section": "A",
    "marks": [
      {
        "studentId": "d748f2c3-88bc-4613-ba14-5b4d7904001a",
        "score": 94,
        "maxScore": 100
      }
    ]
  }
  ```

---

## 6. TypeScript Data Transfer Contracts (DTOs)

```typescript
// --- Authentication ---
export interface UserSession {
  userId: string;
  tenantId: string;
  role: 'STUDENT' | 'TEACHER';
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  mustChangePassword: boolean;
}

export interface LoginResponse {
  success: boolean;
  token?: string;
  user?: UserSession;
  redirectUrl?: string;
  error?: string;
}

// --- Teacher Profile ---
export interface TeacherProfile {
  id: string;
  staff_code: string;
  full_name: string;
  email: string;
  phone: string;
  designation: string;
  department: string;
  institution_name?: string;
  address?: string;
  emergency_contact?: string;
  date_of_birth?: string;
  academic_qualifications?: string;
  blood_group?: string;
  alt_phone?: string;
  bio?: string;
  leave_balance?: number;
  salary_net?: number;
  academic_duties?: {
    homeroomClass?: string;
    subjectsTaught?: string[];
  };
}

export interface UpdateTeacherProfileRequest {
  staff_id: string;
  full_name?: string;
  phone?: string;
  alt_phone?: string;
  emergency_contact?: string;
  address?: string;
  academic_qualifications?: string;
  date_of_birth?: string;
  blood_group?: string;
  bio?: string;
}

// --- Faculty Timetable ---
export interface FacultyTimetableSlot {
  id: string;
  day: string;
  periodNumber: number;
  timeRange: string;
  startTime: string;
  endTime: string;
  subject: string;
  classTitle: string;
  room: string;
  building?: string;
  isBreak?: boolean;
  isFreePeriod?: boolean;
  status?: string;
}

export interface FacultyTimetableResponse {
  success: boolean;
  teacher: {
    id: string;
    staff_code: string;
    full_name: string;
    designation: string;
    department: string;
  };
  day?: string;
  daySchedule: FacultyTimetableSlot[];
  weeklySchedule: Record<string, FacultyTimetableSlot[]>;
  totalWeeklyClasses: number;
}

// --- Leave Management ---
export interface TeacherLeaveQuota {
  casual_leave_quota: number;
  casual_leave_taken: number;
  casual_leave_balance: number;
  earned_leave_quota: number;
  earned_leave_taken: number;
  earned_leave_balance: number;
  medical_leave_quota: number;
  medical_leave_taken: number;
  medical_leave_balance: number;
  total_remaining_days: number;
}

export interface TeacherLeaveApplication {
  id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  days_count: number;
  reason: string;
  status: string;
  applied_at: string;
}

export interface TeacherLeaveResponse {
  success: boolean;
  quota: TeacherLeaveQuota;
  leave_balance: number;
  applications: TeacherLeaveApplication[];
}

export interface ApplyLeaveRequest {
  staff_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  days_count?: number;
  reason: string;
}

// --- Study Materials ---
export interface StudyMaterialItem {
  id: string;
  title: string;
  description?: string;
  subject: string;
  classGrade: string;
  section: string;
  targetClass?: string;
  fileUrl: string;
  fileName: string;
  fileSizeBytes?: number;
  fileType?: string;
  teacherName?: string;
  createdAt?: string;
}

export interface StudyMaterialsResponse {
  success: boolean;
  count: number;
  materials: StudyMaterialItem[];
}

export interface UploadMaterialRequest {
  staff_id: string;
  classGrade: string;
  section: string;
  subject: string;
  title: string;
  description?: string;
  fileUrl: string;
  fileName: string;
  fileSizeBytes?: number;
  fileType?: string;
}

// --- Payroll ---
export interface SalarySlipItem {
  id: string;
  billingMonth: string;
  billingYear: number;
  cycle?: string;
  basicPay: number;
  hra: number;
  specialAllowance: number;
  grossSalary: number;
  pfDeduction: number;
  taxDeduction: number;
  otherDeductions: number;
  totalDeductions: number;
  netSalary: number;
  paymentStatus: string;
  transactionRef?: string;
  disbursedAt?: string;
}

export interface TeacherPayrollResponse {
  success: boolean;
  teacher: {
    id: string;
    staff_code: string;
    full_name: string;
    monthly_salary: number;
  };
  salary_net: number;
  latestSlip?: SalarySlipItem;
  salarySlips: SalarySlipItem[];
}
```

---

## 9. Unified Class-First Architecture, Invitations & Single-Go Atomic RPCs

To eliminate string mismatches (`class_grade` drift) and keep Admin, Teacher, and Student portals synchronized across academic years:

### 9.1 Canonical Schema Tables (Supabase)
- `public.institutional_classes` (`id`, `institution_id`, `class_grade`, `section`, `class_label`, `homeroom_teacher_id`, `subjects`, `room_number`, `academic_year`)
  - Unique `(institution_id, LOWER(TRIM(class_grade)), UPPER(TRIM(section)))`
  - Unique 1 homeroom per teacher: `(institution_id, homeroom_teacher_id) WHERE homeroom_teacher_id IS NOT NULL`
  - Bidirectional triggers (`trg_sync_homeroom_from_class`, `trg_sync_homeroom_from_staff`) keep `institutional_staff.academic_duties.homeroomClass` synchronized automatically.
- `public.institutional_class_enrollments` (`id`, `institution_id`, `class_id`, `student_id`, `academic_year`, `roll_number`, `status`, `fee_amount_paid`, `fee_amount_due`, `fee_status`, `attendance_percentage`)
  - Enforces at most one `'ACTIVE'` class per student (`uq_inst_one_active_enrollment`) while retaining prior academic years as `'ARCHIVED'`.
  - Universal student profiles (`institutional_students`) allow `NULL` `class_grade`, `section`, and `roll_number` until an enrollment or invitation is accepted.
- `public.institutional_class_invitations` (`id`, `institution_id`, `class_id`, `invitee_type: 'STUDENT'|'TEACHER'`, `invitee_id`, `role: 'STUDENT'|'HOMEROOM'|'SUBJECT_TEACHER'`, `subjects`, `roll_number`, `invite_code`, `status: 'PENDING'|'ACCEPTED'|'DECLINED'|'EXPIRED'`)
- All class-scoped & historical records (`institutional_students`, `institutional_timetable_master`, `institutional_assignments`, `institutional_exam_papers`, `institutional_exam_marks`, `institutional_study_materials`, `institutional_attendance_records`, `institutional_fee_receipts`, `institutional_fee_structures`) include `class_id UUID REFERENCES institutional_classes(id)`.

### 9.2 Atomic PostgreSQL RPCs
- `send_class_invitations(p_institution_id uuid, p_class_id uuid, p_invitees jsonb, p_invited_by uuid)` — Batch-invites students and faculty to a class and generates 8-char `invite_code`s.
- `respond_to_class_invitation(p_invitation_id uuid, p_user_id uuid, p_action 'ACCEPTED'|'DECLINED')` — Atomically archives prior year enrollment, binds the student/faculty to `class_id`, initializes fee dues from `institutional_fee_structures`, and syncs homeroom/subject duties.
- `join_class_by_invite_code(p_invite_code text, p_user_id uuid)` — Looks up a `PENDING` invite code for the authenticated user and calls `respond_to_class_invitation`.
- `record_fee_payment_atomic(...)` — Locks student row (`FOR UPDATE`), inserts `institutional_fee_receipts`, and updates `institutional_students` + active enrollment fee balances in one ACID transaction.
- `get_student_complete_bundle(p_student_id uuid, p_institution_id uuid)` — Single-go JSON bundle scoped by student UUID + active enrollment `class_id` and active `academic_year` (including `grading_scales`, `enrollments`, `study_materials`, `period_slots`, `notices`).
- `get_faculty_complete_bundle(p_staff_id uuid, p_institution_id uuid)` — Single-go JSON bundle scoped by staff UUID (`homeroom`, `assigned_classes`, `roster_students`, `period_slots`, `timetable`, `payslips`, `exam_duties`, `assignments`, `grading_scales`, `leaves`, `homeroom_pending_leaves`, `notices`, `pending_invitations`).

---

## 10. Year-End Promotion, Exam Result Locks, Grading Scales & Operational Flows

1. **Year-End Batch Promotion & Academic Year Isolation**:
   - `institutional_class_enrollments` uses `uq_inst_enrollment_class_student_year (institution_id, class_id, student_id, academic_year)` so prior academic years remain preserved as `ARCHIVED` while permanent `institutional_classes` (`class_id`), `institutional_period_slots`, `institutional_timetable_master`, and `institutional_fee_structures` carry over cleanly.
   - `promote_class_batch(p_institution_id uuid, p_source_class_id uuid, p_target_class_id uuid, p_target_academic_year text, p_student_ids uuid[], p_reset_fees boolean)` promotes/moves student batches atomically.
   - `institutional_assignments`, `institutional_attendance_records`, `institutional_fee_receipts`, and `institutional_study_materials` track `academic_year` (auto-populated via `fn_fill_activity_academic_year` from `institutions.current_academic_year`), and `get_student_complete_bundle` scopes activity to the active session year.
2. **Custom Grading Scales & Exam Result Locking**:
   - `institutional_grading_scales` is returned inside `get_student_complete_bundle` and `get_faculty_complete_bundle`, and resolved by `resolveExamGradingScale(scales, exam.grading_scale_name)` inside `computeGradeFromPercentage(...)` for both Teacher live marks entry (`HomeroomMarksEntry.tsx`) and Student report cards (`getStudentExamReports`).
   - Database trigger `trg_guard_locked_exam_marks` on `institutional_exam_marks` rejects any `INSERT`, `UPDATE`, or `DELETE` when `institutional_examinations.is_locked = true`. `HomeroomMarksEntry.tsx` also displays a `"Results Locked by Admin — View Only"` banner and disables all inputs/publish buttons; allowed draft/publish saves log an entry to `institutional_result_audits`.
3. **Homeroom Student Leave Approvals & Faculty Leaves**:
   - `institutional_leave_applications` includes public `UPDATE` RLS alongside `SELECT` and `INSERT`.
   - `app/(teacher)/leave.tsx` surfaces `homeroom_pending_leaves` for homeroom faculty with `Approve` / `Reject` actions (`reviewLeaveApplication`) and writes faculty leave applications (`applicant_type = 'TEACHER'`) directly to Supabase.
4. **Student Study Materials & Timetable Bell Slots**:
   - `app/(student)/(tabs)/academic.tsx` exposes `Schedule | Tasks | Materials` tabs rendering `study_materials` from `get_student_complete_bundle` with `Linking.openURL` file launch and interleaves break slots from `period_slots`.
   - `app/(teacher)/timetable.tsx` merges `period_slots` with `timetable` to display recess/breaks and free periods alongside scheduled lectures.

---

## 11. Canonical `subject_id` Qualifications, Electives & Daily Lesson Logging

1. **Teacher-Subject Qualifications (`institutional_staff_subjects`)**:
   - Unique on `(institution_id, staff_id, subject_id)` with `is_primary` and `max_periods_per_week`.
   - Database trigger `trg_sync_staff_subjects_taught` automatically keeps `institutional_staff.academic_duties.subjectsTaught` in sync with `institutional_subjects.name`.
   - Teachers select their subjects & weekly period capacity in `app/(teacher)/(tabs)/profile.tsx` via `syncStaffSubjects`; Admin Timetable (`timetable/page.tsx`), Classes (`classes/page.tsx`), and `timetableGenerator.ts` filter/score qualified faculty by `subject_id` and workload capacity (`max_periods_per_week`).
2. **Unified `subject_id` Linking & Safe Campus-Wide Rename**:
   - `institutional_assignments` and `institutional_study_materials` carry `subject_id UUID REFERENCES institutional_subjects(id)` alongside `institutional_timetable_master`, `institutional_exam_papers`, and `institutional_exam_marks`, auto-linked via `fn_auto_link_subject_id`.
   - `trg_propagate_subject_rename` (`fn_propagate_subject_rename`) cascades renames on `institutional_subjects.name` across class-subjects, timetable, assignments, study materials, exam papers, exam marks, and staff `subjectsTaught`.
3. **Elective / Stream Subject Mapping (`student_subject_enrollments`)**:
   - `institutional_subjects.is_elective` marks optional/stream subjects; `student_subject_enrollments (institution_id, class_id, student_id, subject_id, academic_year, status)` restricts `HomeroomMarksEntry.tsx` rosters and filters the Student Subject Hub in `app/(student)/(tabs)/academic.tsx`.
4. **Daily Lesson Logging & Student Unified Subject Hub (`institutional_lesson_logs`)**:
   - Teachers log period chapter/topic updates & syllabus completion `%` inside `app/(teacher)/timetable.tsx` (`createLessonLog`), synced into `lesson_logs`, `class_subjects`, `student_electives` (`get_student_complete_bundle`) and `subjects_catalog`, `staff_subjects`, `class_subjects`, `lesson_logs` (`get_faculty_complete_bundle`).
   - `app/(student)/(tabs)/academic.tsx` surfaces a **My Subjects Hub** aggregating Teacher, Syllabus Progress, Weekly Timetable Slots, Assignments, Study Materials, and Published Marks per canonical subject.
   - Admin Reports (`reports/page.tsx` + `GET /api/institution/reports?type=subject_analytics`) computes cross-section subject-level pass rates and averages keyed by `subject_id`.


