# Student & Teacher Client App Integration Specification

This single document contains everything required to build the new **Student & Teacher App** in a separate repository while connecting seamlessly to the existing **Alpha Edu Hub** backend architecture.

---

## 1. System Overview & Architecture

### Backend Deployment & Network Details
- **Production API Base URL:** `https://alphaeduhub.in`

- **Database Engine:** PostgreSQL (Supabase with connection pooling)
- **Authentication Model:** Dual-layer Session Architecture
  - **Primary JWT Token:** Signed HS256 JWT containing `userId`, `role`, `email`, `tenantId`. Supports both HTTP cookies (`session_token`) and `Authorization: Bearer <token>` headers.
  - **Multi-Tenant Context:** Every API request is tenant-scoped via the `x-institution-id` header or the active session tenant ID.

### Supported User Roles in the App
| Role in App | Backend Role | Database Source Table | Primary Identifier |
| :--- | :--- | :--- | :--- |
| **Student** | `STUDENT` | `institutional_students` | Student Email, Login Username (`stu-2026-XXX@alphaeduhub.in`), or Roll/Code |
| **Teacher / Faculty** | `TEACHER` | `institutional_staff` | Work Email (`FAC-2026-XXX@alphaeduhub.in`), Personal Gmail, or Staff Code |

---

## 2. Environment Variables (.env) for the New Repo

Create a `.env` file in the root of the new repository:

```env
# Backend API Base URL
NEXT_PUBLIC_API_URL=https://alphaeduhub.in
# Or for mobile app frameworks (React Native / Flutter / Expo / Capacitor):
# EXPO_PUBLIC_API_URL=https://alphaeduhub.in
# REACT_APP_API_URL=https://alphaeduhub.in

# App Configuration
APP_NAME="Alpha Edu Hub Campus"
APP_ENV="production"
```

---

## 3. Authentication Architecture & Workflows

### 3.1 Unified Login Endpoint
- **URL:** `POST /api/auth/login`
- **Headers:** `Content-Type: application/json`

#### Request Body
```json
{
  "email": "stu-2026-101@alphaeduhub.in",
  "password": "TemporaryOrUpdatedPassword123"
}
```
> **Note:** Teachers use the exact same endpoint with their credentials (e.g. `FAC-2026-001@alphaeduhub.in` or personal email).

#### Success Response (`200 OK`)
```json
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "userId": "d748f2c3-88bc-4613-ba14-5b4d7904001a",
    "tenantId": "c86a6358-86d1-4ba2-bfce-4a7b97e58428",
    "role": "STUDENT", 
    "email": "stu-2026-101@alphaeduhub.in",
    "firstName": "Anupam",
    "lastName": "Yadav",
    "avatarUrl": null,
    "mustChangePassword": false
  },
  "redirectUrl": "/new-student"
}
```
*(For Teachers, `user.role` will be `"TEACHER"` and `redirectUrl` will be `"/new-teacher"`).*

#### Error Response (`401 Unauthorized`)
```json
{
  "success": false,
  "error": "Invalid email or password."
}
```

### 3.2 Required Headers for Authenticated Requests
In your new repo, configure your HTTP client (Axios, Fetch, Dio) to attach these headers to every subsequent request:

```http
Authorization: Bearer <token>
x-institution-id: <user.tenantId>
Content-Type: application/json
```

### 3.3 Password Change / First Login Reset
If `user.mustChangePassword === true`, prompt the user to change their password:
- **URL:** `POST /api/auth/change-password`
- **Request Body:**
```json
{
  "email": "stu-2026-101@alphaeduhub.in",
  "oldPassword": "TemporaryPassword123",
  "newPassword": "NewSecurePassword456!"
}
```
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Password changed successfully."
}
```

### 3.4 Logout Flow
To log out, the client app simply clears stored credentials (`token`, `user`, `institutionId`) from SecureStorage / LocalStorage, and optionally calls:
- **URL:** `POST /api/auth/logout`

---

## 4. Student Platform API Specifications

### 4.1 Get Student Profile & Academic Details
- **Endpoint:** `GET /api/institution/students/:id`
- **URL Parameter:** `:id` = `user.userId`
- **Headers:** `Authorization: Bearer <token>`, `x-institution-id: <user.tenantId>`

#### Response Payload (`student` object):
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

### 4.2 Get Class Timetable & Schedule
- **Endpoint:** `GET /api/institution/timetable`
- **Headers:** `Authorization: Bearer <token>`, `x-institution-id: <user.tenantId>`

#### Response Payload:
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
        },
        {
          "period": 2,
          "time": "09:15 - 10:00",
          "subject": "Physics",
          "teacher": "Pooja Venkatesh",
          "room": "Physics Lab A"
        }
      ]
    }
  }
}
```

### 4.3 Get Campus Notices & Circulars
- **Endpoint:** `GET /api/institution/notices`
- **Headers:** `Authorization: Bearer <token>`, `x-institution-id: <user.tenantId>`

#### Response Payload:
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

### 4.4 Get Student Examination Report Card
- **Endpoint:** `GET /api/institution/results/report-card?student_id=:id`
- **Headers:** `Authorization: Bearer <token>`, `x-institution-id: <user.tenantId>`

---

## 5. Teacher / Faculty Platform API Specifications

### 5.1 Get Teacher Dashboard & Academic Roster
- **Endpoint:** `GET /api/teacher/dashboard?staff_id=:id`
- **URL Parameter:** `:id` = `user.userId`
- **Headers:** `Authorization: Bearer <token>`, `x-institution-id: <user.tenantId>`

#### Response Payload:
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

### 5.2 Teacher Assignments & Homework
- **List Assignments:** `GET /api/teacher/assignments?teacher_id=:id`
- **Create Assignment:** `POST /api/teacher/assignments`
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

### 5.3 Mark Attendance / Gradebook
- **Submit Student Marks:** `POST /api/institution/results/marks`
  ```json
  {
    "examId": "exam-midterm-2026",
    "subject": "Mathematics",
    "classGrade": "Class 10",
    "section": "A",
    "marks": [
      { "studentId": "d748f2c3-88bc-4613-ba14-5b4d7904001a", "score": 94, "maxScore": 100 }
    ]
  }
  ```

---

## 6. TypeScript Data Models for the New Repo

Place this in `src/types/api.ts` in your new repository:

```typescript
export type AppRole = 'STUDENT' | 'TEACHER';

export interface UserSession {
  userId: string;
  tenantId: string;
  role: AppRole;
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

export interface StudentProfile {
  id: string;
  institution_id: string;
  institution_name: string;
  student_code: string;
  full_name: string;
  student_email: string;
  class_grade: string;
  section: string;
  roll_number: string;
  dob: string;
  gender: string;
  blood_group: string;
  parent_name: string;
  parent_phone: string;
  parent_email: string;
  emergency_contact: string;
  address: string;
  attendance_percentage: string;
  fee_status: 'Paid' | 'Due' | 'Pending';
  fee_amount_due: number;
  fee_amount_paid: number;
  fee_history: Array<{
    receiptNo: string;
    date: string;
    amount: number;
    term: string;
    status: string;
  }>;
  remarks: Array<{
    date: string;
    author: string;
    text: string;
  }>;
  status: string;
}

export interface TeacherProfile {
  id: string;
  staff_code: string;
  full_name: string;
  email: string;
  phone: string;
  designation: string;
  department: string;
  academic_duties?: {
    homeroomClass?: string;
    subjectsTaught?: string[];
  };
}

export interface TimetableSlot {
  period: number;
  time: string;
  subject: string;
  teacher: string;
  room: string;
}
```

---

## 7. Ready-to-Use API Client Service

Place this file at `src/services/apiClient.ts` in the new repo. It handles base URLs, token attachment, tenant header resolution, and token persistence:

```typescript
import axios, { AxiosInstance } from 'axios';
import { LoginResponse, StudentProfile, TeacherProfile } from '@/types/api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'https://alphaeduhub.in';

class CampusApiClient {
  private client: AxiosInstance;
  private token: string | null = null;
  private tenantId: string | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      timeout: 15000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Request interceptor to automatically inject Authorization and Tenant headers
    this.client.interceptors.request.use((config) => {
      if (this.token) {
        config.headers.Authorization = `Bearer ${this.token}`;
      }
      if (this.tenantId) {
        config.headers['x-institution-id'] = this.tenantId;
      }
      return config;
    });

    // Response interceptor for session expiration
    this.client.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response?.status === 401) {
          this.clearSession();
          if (typeof window !== 'undefined') {
            window.location.href = '/login?session_expired=1';
          }
        }
        return Promise.reject(error);
      }
    );
  }

  public setSession(token: string, tenantId: string) {
    this.token = token;
    this.tenantId = tenantId;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('campus_token', token);
      localStorage.setItem('campus_tenant_id', tenantId);
    }
  }

  public restoreSession() {
    if (typeof localStorage !== 'undefined') {
      this.token = localStorage.getItem('campus_token');
      this.tenantId = localStorage.getItem('campus_tenant_id');
    }
  }

  public clearSession() {
    this.token = null;
    this.tenantId = null;
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('campus_token');
      localStorage.removeItem('campus_tenant_id');
      localStorage.removeItem('campus_user');
    }
  }

  // --- Auth APIs ---
  public async login(email: string, password: string): Promise<LoginResponse> {
    const res = await this.client.post<LoginResponse>('/api/auth/login', { email, password });
    if (res.data.success && res.data.token && res.data.user) {
      this.setSession(res.data.token, res.data.user.tenantId);
    }
    return res.data;
  }

  // --- Student APIs ---
  public async getStudentProfile(studentId: string): Promise<StudentProfile> {
    const res = await this.client.get<{ success: boolean; student: StudentProfile }>(
      `/api/institution/students/${studentId}`
    );
    return res.data.student;
  }

  public async getTimetable(): Promise<any> {
    const res = await this.client.get('/api/institution/timetable');
    return res.data;
  }

  public async getNotices(): Promise<any> {
    const res = await this.client.get('/api/institution/notices');
    return res.data.notices;
  }

  // --- Teacher APIs ---
  public async getTeacherDashboard(teacherId: string): Promise<any> {
    const res = await this.client.get(`/api/teacher/dashboard?staff_id=${teacherId}`);
    return res.data;
  }

  public async getTeacherAssignments(teacherId: string): Promise<any> {
    const res = await this.client.get(`/api/teacher/assignments?teacher_id=${teacherId}`);
    return res.data;
  }
}

export const campusApi = new CampusApiClient();
```

---

## 8. Summary Checklist for the New Repo

1. **Clone / Initialize:** Start your clean frontend repository (Next.js, Vite React, React Native, or Flutter).
2. **Copy Specification:** Keep this file as `STUDENT_TEACHER_APP_INTEGRATION_SPEC.md` for reference.
3. **Set Base URL:** Set `NEXT_PUBLIC_API_URL=https://alphaeduhub.in` in `.env`.
4. **Copy Client:** Place `apiClient.ts` in your services folder.
5. **No DB Config Needed:** The new repo needs **no database credentials, Supabase keys, or Prisma setup**. All business logic and database transactions remain hosted and secured on the Alpha Edu Hub backend.
