import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabaseDataService } from '@/services/supabase';
import {
  clearOfflineQueue,
  enqueueOfflineMutation,
  flushOfflineQueue,
  getOfflineQueueCount,
  isLikelyNetworkError,
  readOfflineQueue,
  setOfflineQueueScope,
} from '@/utils/offlineQueue';

jest.mock('@/services/supabase', () => ({
  supabaseDataService: {
    saveHomeroomAttendance: jest.fn(),
    createLessonLog: jest.fn(),
    upsertExamMarks: jest.fn(),
    applyStudentLeave: jest.fn(),
    applyTeacherLeave: jest.fn(),
  },
}));

const mockedSupabase = supabaseDataService as jest.Mocked<typeof supabaseDataService>;

describe('offlineQueue engine', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    setOfflineQueueScope('test-tenant', 'test-user');
    await clearOfflineQueue();
  });

  it('classifies transient network failures vs permanent HTTP errors accurately', () => {
    expect(isLikelyNetworkError(new Error('Network request failed'))).toBe(true);
    expect(isLikelyNetworkError(new Error('Request timeout after 10000ms'))).toBe(true);
    expect(isLikelyNetworkError({ code: 'ERR_NETWORK', message: 'Offline' })).toBe(true);

    expect(isLikelyNetworkError(null)).toBe(false);
    expect(isLikelyNetworkError('network')).toBe(false);
    expect(
      isLikelyNetworkError({ response: { status: 400 }, message: 'Network validation error' })
    ).toBe(false);
  });

  it('enqueues and flushes all 5 mutation types in parallel', async () => {
    mockedSupabase.saveHomeroomAttendance.mockResolvedValueOnce(undefined as any);
    mockedSupabase.createLessonLog.mockResolvedValueOnce({ id: 'log-1' } as any);
    mockedSupabase.upsertExamMarks.mockResolvedValueOnce({} as any);
    mockedSupabase.applyStudentLeave.mockResolvedValueOnce({ id: 'sl-1' } as any);
    mockedSupabase.applyTeacherLeave.mockResolvedValueOnce({ id: 'tl-1' } as any);

    await enqueueOfflineMutation({
      type: 'SAVE_HOMEROOM_ATTENDANCE',
      payload: {
        institution_id: 'inst-1',
        class_grade: 'Class 10',
        section: 'A',
        date: '2026-12-08',
        entries: [],
      } as any,
    });
    await enqueueOfflineMutation({
      type: 'CREATE_LESSON_LOG',
      payload: {
        institution_id: 'inst-1',
        teacher_code: 'FAC-1',
        subject: 'Physics',
        class_label: 'Class 10 - A',
        chapter_title: 'Optics',
        completion_pct: 50,
      } as any,
    });
    await enqueueOfflineMutation({
      type: 'UPSERT_EXAM_MARKS',
      payload: {
        institution_id: 'inst-1',
        examination_id: 'exam-1',
        student_code: 'STU-1',
        subject: 'Math',
        marks_obtained: 95,
        max_marks: 100,
      } as any,
    });
    await enqueueOfflineMutation({
      type: 'APPLY_STUDENT_LEAVE',
      payload: {
        institution_id: 'inst-1',
        student_code: 'STU-1',
        start_date: '2026-12-10',
        end_date: '2026-12-11',
        reason: 'Medical',
      } as any,
    });
    await enqueueOfflineMutation({
      type: 'APPLY_TEACHER_LEAVE',
      payload: {
        institution_id: 'inst-1',
        teacher_code: 'FAC-1',
        start_date: '2026-12-12',
        end_date: '2026-12-12',
        leave_type: 'CASUAL',
        reason: 'Personal',
      } as any,
    });

    expect(await getOfflineQueueCount()).toBe(5);

    const res = await flushOfflineQueue();
    expect(res).toEqual({ syncedCount: 5, remainingCount: 0 });
    expect(await getOfflineQueueCount()).toBe(0);
    expect(mockedSupabase.saveHomeroomAttendance).toHaveBeenCalledTimes(1);
    expect(mockedSupabase.createLessonLog).toHaveBeenCalledTimes(1);
    expect(mockedSupabase.upsertExamMarks).toHaveBeenCalledTimes(1);
    expect(mockedSupabase.applyStudentLeave).toHaveBeenCalledTimes(1);
    expect(mockedSupabase.applyTeacherLeave).toHaveBeenCalledTimes(1);
  });

  it('preserves concurrent enqueue calls triggered while flushOfflineQueue is in flight', async () => {
    let resolveInFlight!: () => void;
    const inFlightGate = new Promise<void>((resolve) => {
      resolveInFlight = resolve;
    });

    mockedSupabase.saveHomeroomAttendance.mockImplementationOnce(async () => {
      await inFlightGate;
    });

    await enqueueOfflineMutation({
      type: 'SAVE_HOMEROOM_ATTENDANCE',
      payload: { date: '2026-12-08', entries: [] } as any,
    });

    const flushPromise = flushOfflineQueue();

    // Wait a microtask so flush reads the initial queue and enters in-flight RPC
    await Promise.resolve();

    const countDuringFlush = await enqueueOfflineMutation({
      type: 'CREATE_LESSON_LOG',
      payload: { subject: 'Chemistry', chapter_title: 'Bonds' } as any,
    });
    expect(countDuringFlush).toBe(2);

    resolveInFlight();
    const res = await flushPromise;

    expect(res).toEqual({ syncedCount: 1, remainingCount: 1 });
    const remaining = await readOfflineQueue();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].type).toBe('CREATE_LESSON_LOG');
  });

  it('drops permanent 4xx errors immediately instead of poisoning future flushes', async () => {
    mockedSupabase.applyStudentLeave.mockRejectedValueOnce({
      response: { status: 400 },
      message: 'Bad payload',
    });

    await enqueueOfflineMutation({
      type: 'APPLY_STUDENT_LEAVE',
      payload: { student_code: 'STU-BAD' } as any,
    });

    const res = await flushOfflineQueue();
    expect(res).toEqual({ syncedCount: 0, remainingCount: 0 });
    expect(await getOfflineQueueCount()).toBe(0);
  });

  it('retries transient network errors up to MAX_RETRY_COUNT (5) before dropping', async () => {
    mockedSupabase.upsertExamMarks.mockRejectedValue(new Error('Network offline'));

    await enqueueOfflineMutation({
      type: 'UPSERT_EXAM_MARKS',
      payload: { student_code: 'STU-1', subject: 'Math' } as any,
    });

    for (let attempt = 1; attempt <= 4; attempt++) {
      const res = await flushOfflineQueue();
      expect(res).toEqual({ syncedCount: 0, remainingCount: 1 });
      const items = await readOfflineQueue();
      expect(items[0].retryCount).toBe(attempt);
    }

    const fifthRes = await flushOfflineQueue();
    expect(fifthRes).toEqual({ syncedCount: 0, remainingCount: 0 });
    expect(await getOfflineQueueCount()).toBe(0);
  });

  it('clearOfflineQueue empties pending mutations', async () => {
    await enqueueOfflineMutation({
      type: 'CREATE_LESSON_LOG',
      payload: { subject: 'Biology', chapter_title: 'Cells' } as any,
    });
    expect(await getOfflineQueueCount()).toBe(1);

    await clearOfflineQueue();
    expect(await getOfflineQueueCount()).toBe(0);
  });
});
