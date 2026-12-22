import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Calendar,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  FileText,
  GraduationCap,
  Hourglass,
  IdCard,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import { studentService } from '@/services/auth';
import { getApiErrorMessage } from '@/services/api';
import { QueryErrorBanner } from '@/components/ui/QueryErrorBanner';
import { SkeletonList } from '@/components/ui/SkeletonCard';
import { fetchWithLocalFallback } from '@/utils/localCache';
import { exportAdmitCardPdf, exportReportCardPdf } from '@/utils/pdfExport';
import {
  StudentExamLifecycleItem,
  StudentExamReportCard,
  supabaseDataService,
} from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { haptics } from '@/utils/haptics';
import { showAppAlert } from '@/store/dialogStore';

type ExamPortalTab = 'OVERVIEW' | 'DATESHEET' | 'ADMIT_CARD' | 'RESULTS';

function formatShortDate(raw?: string | null): string {
  if (!raw) return 'TBA';
  const parsed = new Date(`${raw}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function getCountdownBadge(rawDate?: string | null): string | null {
  if (!rawDate) return null;
  const today = new Date();
  const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const target = new Date(`${rawDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const diffDays = Math.round((target.getTime() - todayMid.getTime()) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays > 1 && diffDays <= 30) return `In ${diffDays}d`;
  return null;
}

export default function StudentExaminationScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [activeTab, setActiveTab] = useState<ExamPortalTab>('OVERVIEW');
  const [selectedReport, setSelectedReport] =
    useState<StudentExamReportCard | null>(null);
  const [selectedExamItem, setSelectedExamItem] =
    useState<StudentExamLifecycleItem | null>(null);
  const [admitExamId, setAdmitExamId] = useState<string>('');

  const profileQuery = useQuery({
    queryKey: ['student-profile', user?.userId],
    queryFn: () =>
      fetchWithLocalFallback(
        `student-profile:${user!.userId}`,
        () => studentService.getProfile(user!.userId)
      ),
    enabled: Boolean(user?.userId),
    staleTime: 1000 * 60 * 60 * 6,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });

  const studentBundleQuery = useQuery({
    queryKey: ['student-bundle', user?.userId, user?.tenantId],
    queryFn: () =>
      fetchWithLocalFallback(
        `student-bundle:${user!.userId}:${user?.tenantId || 'default'}`,
        () => supabaseDataService.getStudentBundle(user!.userId, user?.tenantId)
      ),
    enabled: Boolean(user?.userId),
    staleTime: 1000 * 60 * 60 * 6,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });

  const profile =
    profileQuery.data ??
    (studentBundleQuery.data?.student as typeof profileQuery.data);
  const resolvedInstitutionId =
    profile?.institution_id || user?.tenantId || '';
  const effectiveGrade =
    studentBundleQuery.data?.homeroom?.class_grade || profile?.class_grade || '';
  const effectiveSection =
    studentBundleQuery.data?.homeroom?.section || profile?.section || '';

  const examBundleQuery = useQuery({
    queryKey: [
      'student-exam-reports',
      resolvedInstitutionId,
      profile?.id,
      profile?.student_code,
      effectiveGrade,
      effectiveSection,
    ],
    queryFn: () =>
      fetchWithLocalFallback(
        `student-exam-reports:${resolvedInstitutionId}:${profile!.id}:${effectiveGrade}:${effectiveSection}`,
        () =>
          supabaseDataService.getStudentExamReports({
            institutionId: resolvedInstitutionId,
            studentId: profile!.id,
            studentCode: profile!.student_code,
            classGrade: effectiveGrade,
            section: effectiveSection,
          })
      ),
    enabled: Boolean(
      resolvedInstitutionId &&
        profile?.id &&
        profile?.student_code &&
        effectiveGrade &&
        effectiveSection
    ),
    staleTime: 1000 * 60 * 60 * 2,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });

  const hasExamError =
    (examBundleQuery.isError && !examBundleQuery.data) ||
    (studentBundleQuery.isError &&
      !studentBundleQuery.data &&
      profileQuery.isError &&
      !profileQuery.data);

  const handleBack = useCallback(() => {
    if (selectedReport) {
      setSelectedReport(null);
      return;
    }
    if (selectedExamItem) {
      setSelectedExamItem(null);
      return;
    }
    if (router.canGoBack()) {
      router.back();
    }
  }, [router, selectedExamItem, selectedReport]);

  useEffect(() => {
    const onBackPress = () => {
      if (selectedReport) {
        setSelectedReport(null);
        return true;
      }
      if (selectedExamItem) {
        setSelectedExamItem(null);
        return true;
      }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [selectedExamItem, selectedReport]);

  const appInstitutionName =
    studentBundleQuery.data?.institution?.app_display_name?.trim() || '';
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const handleDownloadTranscript = async (report: StudentExamReportCard) => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await exportReportCardPdf({
        institutionName: appInstitutionName || 'Alpha Edu Hub',
        termTitle: report.termTitle,
        academicYear: report.academicYear,
        studentName:
          profile?.full_name ||
          `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() ||
          'Student',
        studentCode: profile?.student_code || '—',
        classLabel: `${profile?.class_grade || effectiveGrade || '—'}-${profile?.section || effectiveSection || '—'}`,
        rollNumber: profile?.roll_number || '—',
        totalMarksObtained: report.totalMarksObtained,
        maxTotalMarks: report.maxTotalMarks,
        overallPercentage: report.overallPercentage,
        overallGrade: report.overallGrade,
        classRank: report.classRank ?? undefined,
        totalClassStudents: report.totalClassStudents ?? undefined,
        subjects: report.subjects.map((s) => ({
          subject: s.subject,
          marksObtained: s.marksObtained,
          maxMarks: s.maxMarks,
          grade: s.grade,
          isAbsent: s.isAbsent,
        })),
      });
    } catch (err) {
      console.warn('Transcript PDF export failed:', err);
      showAppAlert(
        'Export Error',
        err instanceof Error && err.message
          ? `Unable to generate transcript PDF: ${err.message}`
          : 'Unable to generate or share transcript PDF.'
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const examBundleData = examBundleQuery.data;
  const bundleExaminations = studentBundleQuery.data?.examinations;

  const reports = useMemo(() => examBundleData?.reports ?? [], [examBundleData]);
  const lifecycleExams = useMemo(() => examBundleData?.exams ?? [], [examBundleData]);
  const upcomingPapers = useMemo(
    () => examBundleData?.upcomingPapers ?? [],
    [examBundleData]
  );
  const seatingRecords = useMemo(
    () => bundleExaminations?.seating ?? [],
    [bundleExaminations]
  );

  const upcomingOrOngoingExams = useMemo(
    () =>
      lifecycleExams.filter(
        (item) => item.stage === 'UPCOMING' || item.stage === 'ONGOING'
      ),
    [lifecycleExams]
  );
  const inProgressExams = useMemo(
    () => lifecycleExams.filter((item) => item.stage === 'RESULT_IN_PROGRESS'),
    [lifecycleExams]
  );

  const allScheduledPapers = useMemo(() => {
    const seen = new Set<string>();
    const list: {
      paper: StudentExamLifecycleItem['papers'][number];
      examTitle: string;
      stage: StudentExamLifecycleItem['stage'];
    }[] = [];
    for (const item of lifecycleExams) {
      for (const p of item.papers) {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          list.push({ paper: p, examTitle: item.exam.title, stage: item.stage });
        }
      }
    }
    if (list.length === 0) {
      for (const p of upcomingPapers) {
        list.push({ paper: p, examTitle: 'Scheduled Examination', stage: 'UPCOMING' });
      }
    }
    return list.sort((a, b) => {
      const dA = a.paper.exam_date || '9999-99-99';
      const dB = b.paper.exam_date || '9999-99-99';
      if (dA !== dB) return dA.localeCompare(dB);
      return (a.paper.start_time || '').localeCompare(b.paper.start_time || '');
    });
  }, [lifecycleExams, upcomingPapers]);

  const activeAdmitExam = useMemo(() => {
    if (admitExamId) {
      const picked = lifecycleExams.find((item) => item.exam.id === admitExamId);
      if (picked) return picked;
    }
    return upcomingOrOngoingExams[0] ?? lifecycleExams[0] ?? null;
  }, [admitExamId, lifecycleExams, upcomingOrOngoingExams]);

  const admitSeatingForExam = useMemo(() => {
    if (!activeAdmitExam) return [];
    return seatingRecords.filter((s) => s.exam_id === activeAdmitExam.exam.id);
  }, [activeAdmitExam, seatingRecords]);

  const hasAssignedClass = Boolean(effectiveGrade && effectiveSection);
  const activeReport = reports[0] ?? null;
  const isLoading = profileQuery.isLoading || examBundleQuery.isLoading;

  const handleDownloadAdmitCard = async () => {
    if (!activeAdmitExam || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await exportAdmitCardPdf({
        institutionName: appInstitutionName || 'Alpha Edu Hub',
        examTitle: activeAdmitExam.exam.title,
        studentName:
          profile?.full_name ||
          `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() ||
          'Student',
        studentCode: profile?.student_code || '—',
        classLabel: `${effectiveGrade || '—'}-${effectiveSection || '—'}`,
        rollNumber: profile?.roll_number || '—',
        instructions: activeAdmitExam.exam.instructions || undefined,
        papers: (activeAdmitExam.papers ?? []).map((p) => {
          const matchedSeat =
            admitSeatingForExam.find(
              (s) =>
                (s.paper_id && s.paper_id === p.id) ||
                (s.exam_date && p.exam_date && s.exam_date === p.exam_date)
            ) ?? admitSeatingForExam.find((s) => !s.paper_id);
          return {
            subject: p.subject,
            examDate: p.exam_date || 'TBA',
            timeSlot: p.start_time || 'TBA',
            room: p.room_number || matchedSeat?.room_number || '—',
            seat: matchedSeat?.seat_label
              ? matchedSeat.seat_label
              : matchedSeat?.desk_number
                ? `Desk ${matchedSeat.desk_number}`
                : '—',
          };
        }),
      });
    } catch (err) {
      console.warn('Admit card PDF export failed:', err);
      showAppAlert(
        'Export Error',
        err instanceof Error && err.message
          ? `Unable to generate admit card PDF: ${err.message}`
          : 'Unable to generate or share admit card PDF.'
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleShareDatesheet = async () => {
    if (allScheduledPapers.length === 0) return;
    void haptics.selection();
    const lines = [
      `${appInstitutionName || 'Institutional'} Examination Datesheet`,
      `Class: ${effectiveGrade || '—'}-${effectiveSection || '—'}`,
      '',
      ...allScheduledPapers.map(
        ({ paper, examTitle }) =>
          `• ${paper.exam_date || 'TBA'} ${paper.start_time ? `(${paper.start_time})` : ''} — ${paper.subject} [${examTitle}]${paper.room_number ? ` • Room ${paper.room_number}` : ''}`
      ),
    ];
    try {
      await Share.share({
        title: 'Examination Datesheet',
        message: lines.join('\n'),
      });
    } catch {
      showAppAlert('Share Error', 'Unable to open system share sheet.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Header */}
      <View style={styles.topHeader}>
        <View style={styles.headerLeftCol}>
          {router.canGoBack() && (
            <Pressable
              onPress={handleBack}
              style={styles.headerBackCircle}
              accessibilityLabel="Go back"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <ArrowLeft size={18} color="#0066FF" strokeWidth={2.5} />
            </Pressable>
          )}
          <View style={styles.headerIconCircle}>
            <ClipboardList size={20} color="#0066FF" strokeWidth={2.4} />
          </View>
          <View style={styles.headerTitleTextGroup}>
            <Text style={styles.headerTitle}>Examination</Text>
            <Text style={styles.headerSubtitle}>
              {effectiveGrade && effectiveSection
                ? `${effectiveGrade} - Section ${effectiveSection} • Campus Portal`
                : 'Campus Portal'}
            </Text>
          </View>
        </View>

        <View style={styles.verifiedBadge}>
          <ShieldCheck size={12} color="#0066FF" strokeWidth={2.5} />
          <Text style={styles.verifiedText}>
            {lifecycleExams.length > 0
              ? `${lifecycleExams.length} Exam${lifecycleExams.length === 1 ? '' : 's'}`
              : 'Synced'}
          </Text>
        </View>
      </View>

      {/* Top Segmented Switcher */}
      <View style={styles.segmentedTrack}>
        {(
          [
            { key: 'OVERVIEW', label: 'Exams' },
            { key: 'DATESHEET', label: 'Schedule' },
            { key: 'ADMIT_CARD', label: 'Hall Pass' },
            { key: 'RESULTS', label: 'Results', count: reports.length },
          ] as { key: ExamPortalTab; label: string; count?: number }[]
        ).map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => {
                void haptics.selection();
                setActiveTab(tab.key);
              }}
              style={[styles.segmentBtn, isActive && styles.segmentBtnActive]}
            >
              <Text style={[styles.segmentBtnText, isActive && styles.segmentBtnTextActive]}>
                {tab.label}
              </Text>
              {Boolean(tab.count && tab.count > 0) && (
                <View style={styles.segmentCountPill}>
                  <Text style={styles.segmentCountText}>{tab.count}</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          hasExamError && styles.centeredScrollContent,
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={
              profileQuery.isRefetching ||
              examBundleQuery.isRefetching ||
              studentBundleQuery.isRefetching
            }
            onRefresh={() => {
              void profileQuery.refetch();
              void examBundleQuery.refetch();
              void studentBundleQuery.refetch();
            }}
          />
        }
      >
        {isLoading ? (
          <SkeletonList count={3} />
        ) : hasExamError ? (
          <View style={styles.centeredErrorContainer}>
            <QueryErrorBanner
              message={getApiErrorMessage(
                examBundleQuery.error || studentBundleQuery.error,
                'Unable to load examination records'
              )}
              onRetry={() => {
                void profileQuery.refetch();
                void studentBundleQuery.refetch();
                void examBundleQuery.refetch();
              }}
              isRetrying={
                profileQuery.isRefetching ||
                studentBundleQuery.isRefetching ||
                examBundleQuery.isRefetching
              }
            />
          </View>
        ) : !hasAssignedClass ? (
          <View style={styles.emptyStateCard}>
            <GraduationCap size={36} color="#94A3B8" />
            <Text style={styles.emptyStateTitle}>Class Not Assigned Yet</Text>
            <Text style={styles.emptyStateDesc}>
              Your institution administrator will assign your class and section. Once assigned, your exam datesheet, admit card, and results will appear here automatically.
            </Text>
          </View>
        ) : activeTab === 'OVERVIEW' ? (
          <>
            {/* Summary Strip */}
            <View style={styles.statsStrip}>
              <View style={styles.statMiniCard}>
                <Text style={[styles.statMiniNum, { color: '#0066FF' }]}>
                  {upcomingOrOngoingExams.length}
                </Text>
                <Text style={styles.statMiniLabel}>Upcoming</Text>
              </View>
              <View style={styles.statMiniCard}>
                <Text style={[styles.statMiniNum, { color: '#B45309' }]}>
                  {inProgressExams.length}
                </Text>
                <Text style={styles.statMiniLabel}>In Progress</Text>
              </View>
              <View style={styles.statMiniCard}>
                <Text style={[styles.statMiniNum, { color: '#059669' }]}>
                  {reports.length}
                </Text>
                <Text style={styles.statMiniLabel}>Published</Text>
              </View>
            </View>

            {lifecycleExams.length > 0 ? (
              <View style={styles.reportsList}>
                {lifecycleExams.map((item) => {
                  const isPublished = item.stage === 'RESULT_PUBLISHED' && Boolean(item.report);
                  const isInProgress = item.stage === 'RESULT_IN_PROGRESS';
                  const isOngoing = item.stage === 'ONGOING';
                  const nextPaper = item.papers[0] ?? null;
                  const countdown = getCountdownBadge(item.exam.start_date || nextPaper?.exam_date);
                  const dateWindow =
                    item.exam.start_date && item.exam.end_date
                      ? `${formatShortDate(item.exam.start_date)} – ${formatShortDate(item.exam.end_date)}`
                      : item.exam.start_date
                        ? formatShortDate(item.exam.start_date)
                        : nextPaper?.exam_date
                          ? `From ${formatShortDate(nextPaper.exam_date)}`
                          : 'Schedule TBA';

                  return (
                    <View key={item.exam.id} style={styles.examLifecycleCard}>
                      <View style={styles.examCardTop}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.examTermText}>
                            {item.exam.term || '—'}
                            {item.exam.phase ? ` • ${item.exam.phase}` : ''}
                          </Text>
                          <Text style={styles.examCardTitle}>{item.exam.title}</Text>
                          <Text style={styles.examDateMeta}>
                            {dateWindow}
                            {countdown && !isPublished && !isInProgress ? ` • ${countdown}` : ''}
                          </Text>
                        </View>

                        <View
                          style={[
                            styles.stagePill,
                            isPublished
                              ? styles.stagePublishedBg
                              : isInProgress
                                ? styles.stageProgressBg
                                : isOngoing
                                  ? styles.stageOngoingBg
                                  : styles.stageUpcomingBg,
                          ]}
                        >
                          <Text
                            style={[
                              styles.stagePillText,
                              isPublished
                                ? styles.stagePublishedText
                                : isInProgress
                                  ? styles.stageProgressText
                                  : isOngoing
                                    ? styles.stageOngoingText
                                    : styles.stageUpcomingText,
                            ]}
                          >
                            {isPublished
                              ? 'PUBLISHED'
                              : isInProgress
                                ? 'IN PROGRESS'
                                : isOngoing
                                  ? 'ONGOING'
                                  : 'UPCOMING'}
                          </Text>
                        </View>
                      </View>

                      {/* Subjects chips */}
                      {item.subjects.length > 0 && (
                        <View style={styles.subjectChipsWrap}>
                          {item.subjects.slice(0, 4).map((sub) => (
                            <View key={sub.name} style={styles.subjectChip}>
                              <Text style={styles.subjectChipText}>
                                {sub.name}
                                {sub.max_marks ? ` (${sub.max_marks})` : ''}
                              </Text>
                            </View>
                          ))}
                          {item.subjects.length > 4 && (
                            <View style={styles.subjectChip}>
                              <Text style={styles.subjectChipText}>
                                +{item.subjects.length - 4} more
                              </Text>
                            </View>
                          )}
                        </View>
                      )}

                      {/* Status Banner / Action */}
                      {isPublished && item.report ? (
                        <View style={styles.publishedActionBar}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.publishedScoreHeadline}>
                              {item.report.overallPercentage}% • Grade {item.report.overallGrade}
                            </Text>
                            <Text style={styles.publishedScoreSub}>
                              {item.report.totalMarksObtained}/{item.report.maxTotalMarks} Marks
                              {item.report.classRank ? ` • Rank #${item.report.classRank}` : ''}
                            </Text>
                          </View>
                          <Pressable
                            onPress={() => {
                              void haptics.selection();
                              setSelectedReport(item.report);
                            }}
                            style={styles.viewResultBtn}
                          >
                            <Award size={14} color="#FFFFFF" />
                            <Text style={styles.viewResultBtnText}>View Result</Text>
                          </Pressable>
                        </View>
                      ) : isInProgress ? (
                        <View style={styles.inProgressRow}>
                          <View style={styles.inProgressInfo}>
                            <Hourglass size={15} color="#B45309" />
                            <Text style={styles.inProgressText}>Result in Progress</Text>
                          </View>
                          <Pressable
                            onPress={() => {
                              void haptics.selection();
                              setSelectedExamItem(item);
                            }}
                            style={styles.outlineActionBtn}
                          >
                            <Text style={styles.outlineActionBtnText}>Details</Text>
                            <ChevronRight size={13} color="#0066FF" />
                          </Pressable>
                        </View>
                      ) : (
                        <View style={styles.upcomingFooterRow}>
                          <Text style={styles.upcomingPaperTeaser} numberOfLines={1}>
                            {item.papers.length > 0
                              ? `${item.papers.length} paper${item.papers.length === 1 ? '' : 's'} scheduled`
                              : `${item.subjects.length} subject${item.subjects.length === 1 ? '' : 's'} configured`}
                          </Text>
                          <Pressable
                            onPress={() => {
                              void haptics.selection();
                              setSelectedExamItem(item);
                            }}
                            style={styles.schedulePrimaryBtn}
                          >
                            <BookOpen size={13} color="#0066FF" />
                            <Text style={styles.schedulePrimaryBtnText}>Schedule & Subjects</Text>
                          </Pressable>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptyStateCard}>
                <View style={styles.heroIconBox}>
                  <Calendar size={26} color="#0066FF" />
                </View>
                <Text style={styles.emptyStateTitle}>No Examinations Scheduled</Text>
                <Text style={styles.emptyStateDesc}>
                  Upcoming exams, subject datesheets, and published results for{' '}
                  {effectiveGrade}-{effectiveSection} appear here.
                </Text>
              </View>
            )}
          </>
        ) : activeTab === 'DATESHEET' ? (
          <>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Exam Datesheet</Text>
              {allScheduledPapers.length > 0 && (
                <Pressable onPress={() => void handleShareDatesheet()} style={styles.shareLinkBtn}>
                  <Download size={13} color="#0066FF" />
                  <Text style={styles.sectionMeta}>Share</Text>
                </Pressable>
              )}
            </View>

            {allScheduledPapers.length > 0 ? (
              <View style={styles.scheduleCard}>
                {allScheduledPapers.map(({ paper, examTitle }, idx) => {
                  const countdown = getCountdownBadge(paper.exam_date);
                  return (
                    <View
                      key={paper.id}
                      style={[
                        styles.scheduleRow,
                        idx === allScheduledPapers.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      <View style={styles.reportIconCircle}>
                        <Calendar size={17} color="#0066FF" />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={styles.reportTitle}>{paper.subject}</Text>
                          {Boolean(countdown) && (
                            <View style={styles.countdownTag}>
                              <Text style={styles.countdownTagText}>{countdown}</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.reportMeta}>
                          {examTitle}
                          {paper.paper_code ? ` • ${paper.paper_code}` : ''}
                        </Text>
                        <Text style={styles.reportMeta}>
                          {formatShortDate(paper.exam_date)}
                          {paper.start_time
                            ? ` • ${paper.start_time}${paper.end_time ? ` - ${paper.end_time}` : ''}`
                            : ''}
                          {paper.duration_minutes ? ` (${paper.duration_minutes}m)` : ''}
                        </Text>
                        <Text style={styles.reportMeta}>
                          {paper.room_number ? `Room ${paper.room_number} • ` : ''}
                          {paper.exam_mode || '—'} • Pass {paper.passing_marks}
                        </Text>
                      </View>
                      <Text style={styles.scheduleMaxText}>Max {paper.max_marks}</Text>
                    </View>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptyStateCard}>
                <Calendar size={28} color="#94A3B8" />
                <Text style={styles.emptyStateTitle}>No Papers Scheduled</Text>
                <Text style={styles.emptyStateDesc}>
                  Subject dates and room timings will appear once published by administration.
                </Text>
              </View>
            )}
          </>
        ) : activeTab === 'ADMIT_CARD' ? (
          <>
            {lifecycleExams.length > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {lifecycleExams.map((item) => {
                  const selected = activeAdmitExam?.exam.id === item.exam.id;
                  return (
                    <Pressable
                      key={item.exam.id}
                      onPress={() => setAdmitExamId(item.exam.id)}
                      style={[styles.admitExamChip, selected && styles.admitExamChipActive]}
                    >
                      <Text
                        style={[
                          styles.admitExamChipText,
                          selected && styles.admitExamChipTextActive,
                        ]}
                      >
                        {item.exam.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            <View style={styles.admitCard}>
              <View style={styles.admitCardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.admitSchoolName}>
                    {appInstitutionName || '—'}
                  </Text>
                  <Text style={styles.admitTitle}>HALL TICKET • ADMIT CARD</Text>
                  <Text style={styles.admitExamName}>
                    {activeAdmitExam?.exam.title || '—'}
                  </Text>
                </View>
                <View style={styles.admitIconCircle}>
                  <IdCard size={24} color="#0066FF" />
                </View>
              </View>

              <View style={styles.admitDetailsGrid}>
                <View style={styles.admitDetailRow}>
                  <Text style={styles.admitLabel}>Student Name</Text>
                  <Text style={styles.admitValue}>
                    {profile?.full_name ||
                      `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() ||
                      '—'}
                  </Text>
                </View>
                <View style={styles.admitDetailRow}>
                  <Text style={styles.admitLabel}>Student Code</Text>
                  <Text style={styles.admitValue}>{profile?.student_code || '—'}</Text>
                </View>
                <View style={styles.admitDetailRow}>
                  <Text style={styles.admitLabel}>Class & Roll No.</Text>
                  <Text style={styles.admitValue}>
                    {effectiveGrade}-{effectiveSection}
                    {profile?.roll_number ? ` • Roll ${profile.roll_number}` : ''}
                  </Text>
                </View>
                <View style={[styles.admitDetailRow, { borderBottomWidth: 0 }]}>
                  <Text style={styles.admitLabel}>Attendance</Text>
                  <Text style={[styles.admitValue, { color: '#059669' }]}>
                    {examBundleData?.attendancePercent !== null &&
                    examBundleData?.attendancePercent !== undefined
                      ? `${examBundleData.attendancePercent}%`
                      : 'Verified'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Assigned Hall / Seating */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Hall & Seat Allocation</Text>
              <Text style={styles.sectionMeta}>{admitSeatingForExam.length} Assigned</Text>
            </View>
            {admitSeatingForExam.length > 0 ? (
              <View style={styles.scheduleCard}>
                {admitSeatingForExam.map((seat, idx) => (
                  <View
                    key={seat.id}
                    style={[
                      styles.scheduleRow,
                      idx === admitSeatingForExam.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <View style={styles.reportIconCircle}>
                      <MapPin size={17} color="#0066FF" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.reportTitle}>
                        Room {seat.room_number} • Desk {seat.desk_number}
                      </Text>
                      <Text style={styles.reportMeta}>
                        {seat.seat_label ? `Seat ${seat.seat_label} • ` : ''}
                        {seat.exam_date ? formatShortDate(seat.exam_date) : 'Exam Session'}
                      </Text>
                    </View>
                    <Text style={styles.scheduleMaxText}>ASSIGNED</Text>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.compactInfoBanner}>
                <MapPin size={16} color="#0066FF" />
                <Text style={styles.compactInfoText}>
                  Exam room and desk seating have not been allocated yet.
                </Text>
              </View>
            )}

            {/* Admin Instructions */}
            <View style={styles.regulationsCard}>
              <ShieldCheck size={20} color="#0066FF" />
              <View style={{ flex: 1 }}>
                <Text style={styles.regulationsTitle}>Candidate Instructions</Text>
                <Text style={styles.regulationsText}>
                  {activeAdmitExam?.exam.instructions?.trim() ||
                    `Official hall ticket synced from ${appInstitutionName || 'institution records'}.`}
                </Text>
              </View>
            </View>

            {activeAdmitExam && (
              <AnimatedPressable
                scaleTo={0.96}
                haptic="selection"
                enableHaptics
                disabled={isExportingPdf}
                android_ripple={{ color: 'rgba(255,255,255,0.22)', foreground: true }}
                onPress={() => {
                  void haptics.selection();
                  void handleDownloadAdmitCard();
                }}
                style={[
                  styles.dossierPrimaryBtn,
                  { marginTop: 12 },
                  isExportingPdf && { opacity: 0.78 },
                ]}
              >
                {isExportingPdf ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Download size={16} color="#FFFFFF" strokeWidth={2.4} />
                )}
                <Text style={styles.dossierPrimaryBtnText}>
                  {isExportingPdf ? 'Generating PDF...' : 'Download Admit Card PDF'}
                </Text>
              </AnimatedPressable>
            )}
          </>
        ) : (
          /* TAB 4: RESULTS */
          <>
            {activeReport && (
              <AnimatedPressable
                style={styles.heroCard}
                scaleTo={0.97}
                haptic="selection"
                onPress={() => {
                  void haptics.selection();
                  setSelectedReport(activeReport);
                }}
              >
                <View style={styles.heroTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.heroSub}>
                      LATEST RESULT • {activeReport.academicYear}
                    </Text>
                    <Text style={styles.heroTitle}>{activeReport.termTitle}</Text>
                    <Text style={styles.heroGradeText}>
                      Grade {activeReport.overallGrade} ({activeReport.overallPercentage}%)
                    </Text>
                  </View>
                  <View style={styles.heroIconBox}>
                    <Award size={28} color="#0066FF" strokeWidth={2} />
                  </View>
                </View>

                <View style={styles.heroStatsRow}>
                  <View style={styles.heroStatItem}>
                    <Text style={[styles.heroStatVal, { color: '#0066FF' }]}>
                      {activeReport.overallPercentage}%
                    </Text>
                    <Text style={styles.heroStatLabel}>Aggregate</Text>
                  </View>
                  <View style={styles.heroStatDivider} />
                  <View style={styles.heroStatItem}>
                    <Text style={styles.heroStatVal}>
                      {activeReport.classRank ? `#${activeReport.classRank}` : '—'}
                    </Text>
                    <Text style={styles.heroStatLabel}>Class Rank</Text>
                  </View>
                  <View style={styles.heroStatDivider} />
                  <View style={styles.heroStatItem}>
                    <Text style={styles.heroStatVal}>
                      {activeReport.totalMarksObtained} / {activeReport.maxTotalMarks}
                    </Text>
                    <Text style={styles.heroStatLabel}>Total Score</Text>
                  </View>
                </View>

                <View style={styles.heroActionRow}>
                  <Text style={styles.heroActionText}>View Result Card</Text>
                  <ChevronRight size={14} color="#0066FF" />
                </View>
              </AnimatedPressable>
            )}

            {inProgressExams.length > 0 && (
              <>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>Evaluation Pending</Text>
                  <Text style={[styles.sectionMeta, { color: '#B45309' }]}>
                    {inProgressExams.length} In Progress
                  </Text>
                </View>
                <View style={styles.reportsList}>
                  {inProgressExams.map((item) => (
                    <View key={item.exam.id} style={styles.progressReportCard}>
                      <View style={styles.progressIconCircle}>
                        <Hourglass size={18} color="#B45309" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.reportTitle}>{item.exam.title}</Text>
                        <Text style={styles.reportMeta}>
                          Result in Progress • {item.subjects.length} subjects
                        </Text>
                      </View>
                      <View style={[styles.stagePill, styles.stageProgressBg]}>
                        <Text style={[styles.stagePillText, styles.stageProgressText]}>
                          IN PROGRESS
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </>
            )}

            {reports.length > 0 ? (
              <>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>Published Results</Text>
                  <Text style={styles.sectionMeta}>{reports.length} Available</Text>
                </View>
                <View style={styles.reportsList}>
                  {reports.map((rep) => (
                    <AnimatedPressable
                      key={rep.examId}
                      style={styles.reportCardRow}
                      scaleTo={0.97}
                      haptic="selection"
                      onPress={() => {
                        void haptics.selection();
                        setSelectedReport(rep);
                      }}
                    >
                      <View style={styles.reportIconCircle}>
                        <FileText size={18} color="#0066FF" strokeWidth={2.2} />
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text style={styles.reportTitle}>{rep.termTitle}</Text>
                        <Text style={styles.reportMeta}>
                          {rep.academicYear} • Score {rep.totalMarksObtained}/
                          {rep.maxTotalMarks} ({rep.overallPercentage}%)
                        </Text>
                      </View>

                      <View style={styles.reportRightCol}>
                        <View style={styles.gradeBadge}>
                          <Text style={styles.gradeBadgeText}>{rep.overallGrade}</Text>
                        </View>
                        <ChevronRight size={15} color="#94A3B8" />
                      </View>
                    </AnimatedPressable>
                  ))}
                </View>
              </>
            ) : inProgressExams.length === 0 ? (
              <View style={styles.emptyStateCard}>
                <View style={styles.heroIconBox}>
                  <Award size={26} color="#0066FF" />
                </View>
                <Text style={styles.emptyStateTitle}>No Results Released</Text>
                <Text style={styles.emptyStateDesc}>
                  Results for {effectiveGrade}-{effectiveSection} will appear here once published by administration.
                </Text>
              </View>
            ) : null}
          </>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Exam Schedule & Subjects Detail Modal (lazy-mounted) */}
      {Boolean(selectedExamItem) && (
        <Modal
          visible={Boolean(selectedExamItem)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedExamItem(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={styles.modalBackdropPressable}
            onPress={() => setSelectedExamItem(null)}
          />
          <View style={styles.modalSheetContainer}>
            <View style={styles.modalHandle} />
            <View style={styles.dossierHeaderRow}>
              <View style={styles.dossierIconBox}>
                <Calendar size={22} color="#0066FF" strokeWidth={2.4} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.dossierTitle}>
                  {selectedExamItem?.exam.title || 'Examination Details'}
                </Text>
                <Text style={styles.dossierSubtitle}>
                  {selectedExamItem?.exam.term || '—'}
                  {selectedExamItem?.exam.phase ? ` • ${selectedExamItem.exam.phase}` : ''}
                </Text>
              </View>
              <AnimatedPressable
                onPress={() => setSelectedExamItem(null)}
                scaleTo={0.88}
                haptic="selection"
                style={styles.dossierCloseBtn}
                hitSlop={10}
              >
                <X size={18} color="#64748B" strokeWidth={2.4} />
              </AnimatedPressable>
            </View>

            <ScrollView
              style={styles.dossierScroll}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24, gap: 14 }}
            >
              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>
                  Exam Subjects ({selectedExamItem?.subjects.length ?? 0})
                </Text>
                {selectedExamItem?.subjects.length ? (
                  <View style={styles.subjectChipsWrap}>
                    {selectedExamItem.subjects.map((s) => (
                      <View key={s.name} style={styles.subjectChip}>
                        <Text style={styles.subjectChipText}>
                          {s.name} • Max {s.max_marks ?? 100} (Pass {s.passing_marks ?? 33})
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.reportMeta}>Subjects not configured yet.</Text>
                )}
              </View>

              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>
                  Paper Schedule ({selectedExamItem?.papers.length ?? 0})
                </Text>
                {selectedExamItem?.papers.length ? (
                  selectedExamItem.papers.map((p, idx) => (
                    <View
                      key={p.id}
                      style={[
                        styles.subjectScoreRow,
                        idx === selectedExamItem.papers.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.subjectScoreName}>{p.subject}</Text>
                        <Text style={styles.subjectScoreMeta}>
                          {formatShortDate(p.exam_date)}
                          {p.start_time ? ` • ${p.start_time}${p.end_time ? `-${p.end_time}` : ''}` : ''}
                          {p.room_number ? ` • Room ${p.room_number}` : ''}
                        </Text>
                      </View>
                      <View style={styles.timeMiniPill}>
                        <Clock size={11} color="#0066FF" />
                        <Text style={styles.timeMiniText}>Max {p.max_marks}</Text>
                      </View>
                    </View>
                  ))
                ) : (
                  <Text style={styles.reportMeta}>
                    Individual paper dates & rooms have not been released yet.
                  </Text>
                )}
              </View>

              {Boolean(selectedExamItem?.exam.instructions?.trim()) && (
                <View style={styles.dossierSectionCard}>
                  <Text style={styles.dossierSectionTitle}>Instructions</Text>
                  <Text style={styles.regulationsText}>
                    {selectedExamItem?.exam.instructions}
                  </Text>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
        </Modal>
      )}

      {/* Official Report Card Modal (lazy-mounted) */}
      {Boolean(selectedReport) && (
        <Modal
          visible={Boolean(selectedReport)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedReport(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={styles.modalBackdropPressable}
            onPress={() => setSelectedReport(null)}
          />
          <View style={styles.modalSheetContainer}>
            <View style={styles.modalHandle} />

            {/* Dossier Header */}
            <View style={styles.dossierHeaderRow}>
              <View style={styles.dossierIconBox}>
                <Award size={22} color="#0066FF" strokeWidth={2.4} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.dossierTitle}>
                  {selectedReport?.termTitle || 'Report Card'}
                </Text>
                <Text style={styles.dossierSubtitle}>
                  Academic Year {selectedReport?.academicYear} • Official Transcripts
                </Text>
              </View>
              <AnimatedPressable
                onPress={() => {
                  void haptics.selection();
                  setSelectedReport(null);
                }}
                scaleTo={0.88}
                haptic="selection"
                style={styles.dossierCloseBtn}
                hitSlop={10}
              >
                <X size={18} color="#64748B" strokeWidth={2.4} />
              </AnimatedPressable>
            </View>

            <ScrollView
              style={styles.dossierScroll}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24, gap: 14 }}
            >
              {/* Summary Metrics */}
              <View style={styles.dossierMetricsCard}>
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>AGGREGATE</Text>
                  <Text style={[styles.dossierMetricVal, { color: '#0066FF' }]}>
                    {selectedReport?.overallPercentage}%
                  </Text>
                </View>
                <View style={styles.dossierMetricDivider} />
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>GRADE</Text>
                  <Text style={styles.dossierMetricVal}>
                    {selectedReport?.overallGrade}
                  </Text>
                </View>
                <View style={styles.dossierMetricDivider} />
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>RANK</Text>
                  <Text style={styles.dossierMetricVal}>
                    {selectedReport?.classRank ? `#${selectedReport.classRank}` : '—'}
                  </Text>
                </View>
              </View>

              {/* Student Candidate Identification */}
              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>Candidate Credentials</Text>
                <View style={styles.infoRow}>
                  <Text style={styles.infoRowLabel}>Candidate Name</Text>
                  <Text style={styles.infoRowVal}>
                    {profile?.full_name ||
                      (user ? `${user.firstName} ${user.lastName}`.trim() : '—')}
                  </Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoRowLabel}>Student Code</Text>
                  <Text style={styles.infoRowVal}>
                    {profile?.student_code || '—'}
                  </Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoRowLabel}>Class & Roll No.</Text>
                  <Text style={styles.infoRowVal}>
                    {profile?.class_grade && profile?.section
                      ? `${profile.class_grade}-${profile.section}`
                      : '—'}
                    {profile?.roll_number ? ` • Roll ${profile.roll_number}` : ''}
                  </Text>
                </View>
                <View style={[styles.infoRow, { borderBottomWidth: 0 }]}>
                  <Text style={styles.infoRowLabel}>Total Points</Text>
                  <Text style={[styles.infoRowVal, { color: '#0066FF', fontWeight: '800' }]}>
                    {selectedReport?.totalMarksObtained} / {selectedReport?.maxTotalMarks}
                  </Text>
                </View>
              </View>

              {/* Subject Scores Breakdown Table */}
              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>Curriculum Subject Breakdown</Text>
                {selectedReport?.subjects.map((sub, idx) => (
                  <View
                    key={`${sub.subject}-${idx}`}
                    style={[
                      styles.subjectScoreRow,
                      idx === selectedReport.subjects.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.subjectScoreName}>{sub.subject}</Text>
                      <Text style={styles.subjectScoreMeta}>
                        {sub.paperCode ? `${sub.paperCode} • ` : ''}
                        {sub.remarks ||
                          (sub.isAbsent
                            ? 'Marked Absent'
                            : sub.isPass
                              ? `Passed (Min ${sub.passingMarks})`
                              : `Below Passing (${sub.passingMarks})`)}
                      </Text>
                    </View>
                    <View style={styles.subjectScoreBadgeCol}>
                      <Text style={styles.subjectScoreVal}>
                        {sub.isAbsent ? 'AB' : `${sub.marksObtained}/${sub.maxMarks}`}
                      </Text>
                      <View style={styles.subjectGradeChip}>
                        <Text style={styles.subjectGradeText}>{sub.grade}</Text>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            </ScrollView>

            <AnimatedPressable
              scaleTo={0.96}
              haptic="selection"
              enableHaptics
              disabled={isExportingPdf}
              android_ripple={{ color: 'rgba(255,255,255,0.22)', foreground: true }}
              onPress={() => {
                void haptics.selection();
                if (selectedReport) {
                  void handleDownloadTranscript(selectedReport);
                }
              }}
              style={[
                styles.dossierPrimaryBtn,
                isExportingPdf && { opacity: 0.78 },
              ]}
            >
              {isExportingPdf ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Download size={16} color="#FFFFFF" strokeWidth={2.4} />
              )}
              <Text style={styles.dossierPrimaryBtnText}>
                {isExportingPdf ? 'Generating PDF...' : 'Share / Save Official Transcript'}
              </Text>
            </AnimatedPressable>
          </View>
        </View>
        </Modal>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 14,
    minHeight: 72,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerLeftCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  headerBackCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  headerIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  headerTitleTextGroup: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  verifiedText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0066FF',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 18,
    gap: 16,
  },
  centeredScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  centeredErrorContainer: {
    width: '100%',
    paddingVertical: 24,
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 14,
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  heroSub: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0066FF',
    letterSpacing: 0.6,
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 3,
  },
  heroGradeText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
    marginTop: 2,
  },
  heroIconBox: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroStatsRow: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  heroStatItem: {
    alignItems: 'center',
    flex: 1,
  },
  heroStatVal: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  heroStatLabel: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  heroStatDivider: {
    width: 1,
    height: 22,
    backgroundColor: '#E2E8F0',
  },
  heroActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  heroActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0066FF',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  sectionMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0066FF',
  },
  reportsList: {
    gap: 10,
  },
  reportCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  reportIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  reportMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  reportRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  gradeBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  gradeBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0066FF',
  },
  regulationsCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  regulationsTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#1E40AF',
  },
  regulationsText: {
    fontSize: 12,
    color: '#1E3A8A',
    lineHeight: 18,
    marginTop: 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalBackdropPressable: {
    ...StyleSheet.absoluteFill,
  },
  modalSheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingBottom: 32,
    paddingHorizontal: 20,
    maxHeight: '85%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 20,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 16,
  },
  dossierHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dossierIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EFF6FF',
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dossierTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  dossierSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  dossierCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dossierScroll: {
    marginTop: 16,
    marginBottom: 12,
  },
  dossierMetricsCard: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'space-around',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  dossierMetricItem: {
    alignItems: 'center',
    flex: 1,
  },
  dossierMetricLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  dossierMetricVal: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  dossierMetricDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  dossierSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  dossierSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  infoRowLabel: {
    fontSize: 12.5,
    color: '#64748B',
  },
  infoRowVal: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  subjectScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
    gap: 12,
  },
  subjectScoreName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  subjectScoreMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  subjectScoreBadgeCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  subjectScoreVal: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  subjectGradeChip: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  subjectGradeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0066FF',
  },
  dossierPrimaryBtn: {
    flexDirection: 'row',
    backgroundColor: '#0066FF',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  dossierPrimaryBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  emptyStateCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyStateTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  emptyStateDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
    textAlign: 'center',
    fontWeight: '500',
  },
  scheduleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  scheduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  scheduleMaxText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0066FF',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  segmentedTrack: {
    flexDirection: 'row',
    backgroundColor: '#EFF4FB',
    marginHorizontal: 18,
    marginTop: 12,
    borderRadius: 14,
    padding: 3,
    gap: 2,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 9,
    borderRadius: 11,
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  segmentBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  segmentBtnTextActive: {
    color: '#0066FF',
    fontWeight: '800',
  },
  segmentCountPill: {
    backgroundColor: '#0066FF',
    borderRadius: 9,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  segmentCountText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  statsStrip: {
    flexDirection: 'row',
    gap: 10,
  },
  statMiniCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    gap: 2,
  },
  statMiniNum: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  statMiniLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  examLifecycleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  examCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  examTermText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#0066FF',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  examCardTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  examDateMeta: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 2,
  },
  stagePill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  stagePillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  stageUpcomingBg: { backgroundColor: '#EFF6FF' },
  stageUpcomingText: { color: '#0066FF' },
  stageOngoingBg: { backgroundColor: '#EEF2FF' },
  stageOngoingText: { color: '#4F46E5' },
  stageProgressBg: { backgroundColor: '#FEF3C7' },
  stageProgressText: { color: '#B45309' },
  stagePublishedBg: { backgroundColor: '#ECFDF5' },
  stagePublishedText: { color: '#059669' },
  subjectChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  subjectChip: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  subjectChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  publishedActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ECFDF5',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  publishedScoreHeadline: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#065F46',
  },
  publishedScoreSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#047857',
    marginTop: 1,
  },
  viewResultBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  viewResultBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  inProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFBEB',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 10,
  },
  inProgressInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  inProgressText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#B45309',
  },
  outlineActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  outlineActionBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0066FF',
  },
  upcomingFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
    gap: 10,
  },
  upcomingPaperTeaser: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
    flex: 1,
  },
  schedulePrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
  },
  schedulePrimaryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0066FF',
  },
  shareLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  countdownTag: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  countdownTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B45309',
  },
  admitExamChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  admitExamChipActive: {
    backgroundColor: '#0066FF',
    borderColor: '#0066FF',
  },
  admitExamChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  admitExamChipTextActive: {
    color: '#FFFFFF',
  },
  admitCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    gap: 12,
  },
  admitCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 12,
  },
  admitSchoolName: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  admitTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0066FF',
    marginTop: 2,
  },
  admitExamName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  admitIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  admitDetailsGrid: {
    gap: 2,
  },
  admitDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  admitLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  admitValue: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  compactInfoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  compactInfoText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#1E40AF',
    flex: 1,
  },
  progressReportCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 12,
  },
  progressIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeMiniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  timeMiniText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0066FF',
  },
});
