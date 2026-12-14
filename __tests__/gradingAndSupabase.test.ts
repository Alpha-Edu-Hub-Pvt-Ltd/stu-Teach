/// <reference types="jest" />
import {
  computeGradeFromPercentage,
  parseClassGradeSection,
  resolveExamGradingScale,
  setSupabaseClaimToken,
  supabaseDataService,
} from '@/services/supabase';

describe('parseClassGradeSection', () => {
  it('normalizes grade and section across institutional formats', () => {
    expect(parseClassGradeSection('Class 10-A')).toEqual({
      classGrade: 'Class 10',
      section: 'A',
    });
    expect(parseClassGradeSection('Class 10 - Section b')).toEqual({
      classGrade: 'Class 10',
      section: 'B',
    });
    expect(parseClassGradeSection('12 c')).toEqual({
      classGrade: '12',
      section: 'C',
    });
    expect(parseClassGradeSection('Not Assigned')).toEqual({
      classGrade: '',
      section: '',
    });
  });
});

describe('grading scale resolution and percentage computation', () => {
  const customScale = {
    id: 'gs-1',
    institution_id: 'inst-1',
    scale_name: 'Senior Honors',
    is_default: true,
    grades: [
      { grade: 'O', min_percentage: 90, max_percentage: 100, grade_point: 10 },
      { grade: 'E', min_percentage: 75, max_percentage: 89.99, grade_point: 8.5 },
      { grade: 'P', min_percentage: 40, max_percentage: 74.99, grade_point: 6 },
    ],
  };

  it('resolves named or default scale safely', () => {
    expect(resolveExamGradingScale([customScale], 'senior honors')?.id).toBe('gs-1');
    expect(resolveExamGradingScale([customScale], 'unknown')?.id).toBe('gs-1');
    expect(resolveExamGradingScale([], 'unknown')).toBeNull();
  });

  it('computes grades from custom scale bands and fallback scale', () => {
    expect(computeGradeFromPercentage(94, customScale)).toEqual({
      grade: 'O',
      gradePoint: 10,
    });
    expect(computeGradeFromPercentage(35, customScale)).toEqual({
      grade: 'F',
      gradePoint: 0,
    });
    expect(computeGradeFromPercentage(85, null)).toEqual({
      grade: 'A',
      gradePoint: 9,
    });
  });
});

describe('Supabase claim header injection', () => {
  const origFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = origFetch;
    setSupabaseClaimToken(null);
  });

  it('attaches x-alpha-claim header when claim token is active', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify([{ app_display_name: 'Alphyn' }]),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    setSupabaseClaimToken('payload.hmacsig');
    await supabaseDataService.getInstitutionAppDisplayName(
      '22222222-2222-2222-2222-222222222222'
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, options] = fetchMock.mock.calls[0];
    expect(options.headers['x-alpha-claim']).toBe('payload.hmacsig');
  });

  it('prefers Redis-cached /api/mobile/bundle before falling back to Supabase RPC', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: async () =>
        JSON.stringify({ success: true, bundle: { student: { id: 'stu-1' } } }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const bundle = await supabaseDataService.getStudentBundle(
      '11111111-1111-1111-1111-111111111111',
      '22222222-2222-2222-2222-222222222222'
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('/api/mobile/bundle');
    expect(bundle).toEqual({ student: { id: 'stu-1' } });
  });
});
