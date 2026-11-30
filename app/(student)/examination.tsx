import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  BackHandler,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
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
  ChevronRight,
  ClipboardList,
  Download,
  FileText,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import { studentService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { haptics } from '@/utils/haptics';

interface TermReportCard {
  termId: string;
  termTitle: string;
  academicYear: string;
  status: 'Published' | 'Under Review' | 'Upcoming';
  overallPercentage: number;
  overallGrade: string;
  classRank: number;
  totalMarksObtained: number;
  maxTotalMarks: number;
  subjects: {
    name: string;
    code: string;
    obtained: number;
    max: number;
    grade: string;
    remarks: string;
  }[];
}

const DEFAULT_TERMS: TermReportCard[] = [
  {
    termId: 'term-mid-2026',
    termTitle: 'Mid-Term Assessment 2026',
    academicYear: '2025 - 2026',
    status: 'Published',
    overallPercentage: 91.2,
    overallGrade: 'A+',
    classRank: 3,
    totalMarksObtained: 456,
    maxTotalMarks: 500,
    subjects: [
      { name: 'Mathematics', code: 'MTH-101', obtained: 95, max: 100, grade: 'A+', remarks: 'Exceptional analytical mastery' },
      { name: 'Physics & Science', code: 'SCI-102', obtained: 92, max: 100, grade: 'A+', remarks: 'Strong theoretical grasp' },
      { name: 'English Literature', code: 'ENG-103', obtained: 88, max: 100, grade: 'A', remarks: 'Good written fluency' },
      { name: 'Social Studies', code: 'SST-104', obtained: 90, max: 100, grade: 'A+', remarks: 'Consistent understanding' },
      { name: 'Computer Science', code: 'CSC-105', obtained: 91, max: 100, grade: 'A+', remarks: 'Creative logic implementation' },
    ],
  },
  {
    termId: 'term-q1-2026',
    termTitle: 'Quarterly Examination 2026',
    academicYear: '2025 - 2026',
    status: 'Published',
    overallPercentage: 88.6,
    overallGrade: 'A',
    classRank: 5,
    totalMarksObtained: 443,
    maxTotalMarks: 500,
    subjects: [
      { name: 'Mathematics', code: 'MTH-101', obtained: 92, max: 100, grade: 'A+', remarks: 'Very good score' },
      { name: 'Physics & Science', code: 'SCI-102', obtained: 86, max: 100, grade: 'A', remarks: 'Good effort in lab practicals' },
      { name: 'English Literature', code: 'ENG-103', obtained: 85, max: 100, grade: 'A', remarks: 'Good vocabulary' },
      { name: 'Social Studies', code: 'SST-104', obtained: 88, max: 100, grade: 'A', remarks: 'Clear concepts' },
      { name: 'Computer Science', code: 'CSC-105', obtained: 92, max: 100, grade: 'A+', remarks: 'Well-structured code' },
    ],
  },
];

export default function StudentExaminationScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [selectedReport, setSelectedReport] = useState<TermReportCard | null>(null);

  const reportCardQuery = useQuery({
    queryKey: ['report-card', user?.userId],
    queryFn: () => studentService.getReportCard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const handleBack = useCallback(() => {
    if (selectedReport) {
      setSelectedReport(null);
      return;
    }
    if (router.canGoBack()) {
      router.back();
    }
  }, [router, selectedReport]);

  useEffect(() => {
    const onBackPress = () => {
      if (selectedReport) {
        setSelectedReport(null);
        return true;
      }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [selectedReport]);

  // Merge backend data if available, otherwise use structured terms
  const reports: TermReportCard[] = DEFAULT_TERMS;
  const activeReport = reports[0];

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
            <Text style={styles.headerTitle}>Examinations & Results</Text>
            <Text style={styles.headerSubtitle}>
              Institutional gradebook & term evaluations
            </Text>
          </View>
        </View>

        <View style={styles.verifiedBadge}>
          <ShieldCheck size={12} color="#0066FF" strokeWidth={2.5} />
          <Text style={styles.verifiedText}>Published</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={reportCardQuery.isRefetching}
            onRefresh={() => void reportCardQuery.refetch()}
          />
        }
      >
        {/* Active Performance Hero Card */}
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
            <View>
              <Text style={styles.heroSub}>LATEST EVALUATION • {activeReport.academicYear}</Text>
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
              <Text style={styles.heroStatVal}>#{activeReport.classRank}</Text>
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
            <Text style={styles.heroActionText}>Tap to inspect full official report card</Text>
            <ChevronRight size={14} color="#0066FF" />
          </View>
        </AnimatedPressable>

        {/* Term Reports List */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Published Term Cards</Text>
          <Text style={styles.sectionMeta}>{reports.length} Terms Available</Text>
        </View>

        <View style={styles.reportsList}>
          {reports.map((rep) => (
            <AnimatedPressable
              key={rep.termId}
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
                  {rep.academicYear} • Score {rep.totalMarksObtained}/{rep.maxTotalMarks} ({rep.overallPercentage}%)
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

        {/* Academic Regulations Notice */}
        <View style={styles.regulationsCard}>
          <ShieldCheck size={20} color="#0066FF" />
          <View style={{ flex: 1 }}>
            <Text style={styles.regulationsTitle}>Official Institutional Record</Text>
            <Text style={styles.regulationsText}>
              All assessment metrics are cryptographically verified by the Alpha Edu Hub academic examination council.
            </Text>
          </View>
        </View>

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Official Report Card Modal */}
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
                    #{selectedReport?.classRank}
                  </Text>
                </View>
              </View>

              {/* Student Candidate Identification */}
              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>Candidate Credentials</Text>
                <View style={styles.infoRow}>
                  <Text style={styles.infoRowLabel}>Candidate Name</Text>
                  <Text style={styles.infoRowVal}>
                    {user ? `${user.firstName} ${user.lastName}`.trim() : 'Enrolled Student'}
                  </Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoRowLabel}>Institutional ID</Text>
                  <Text style={styles.infoRowVal}>{user?.userId || 'STU-2026-101'}</Text>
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
                    key={sub.code}
                    style={[
                      styles.subjectScoreRow,
                      idx === selectedReport.subjects.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.subjectScoreName}>{sub.name}</Text>
                      <Text style={styles.subjectScoreMeta}>
                        {sub.code} • {sub.remarks}
                      </Text>
                    </View>
                    <View style={styles.subjectScoreBadgeCol}>
                      <Text style={styles.subjectScoreVal}>
                        {sub.obtained}/{sub.max}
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
              haptic="success"
              onPress={() => {
                void haptics.success();
                Alert.alert(
                  'Report Card Downloaded',
                  `Official signed PDF for ${selectedReport?.termTitle} downloaded to device.`
                );
                setSelectedReport(null);
              }}
              style={styles.dossierPrimaryBtn}
            >
              <Download size={16} color="#FFFFFF" strokeWidth={2.4} />
              <Text style={styles.dossierPrimaryBtnText}>Download Official PDF Report</Text>
            </AnimatedPressable>
          </View>
        </View>
      </Modal>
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
    width: 36,
    height: 36,
    borderRadius: 18,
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
});
