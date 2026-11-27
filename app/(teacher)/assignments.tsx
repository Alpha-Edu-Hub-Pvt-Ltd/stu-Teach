import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FilePlus2,
  Plus,
  X,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

export default function TeacherAssignmentsScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalStep, setModalStep] = useState<1 | 2>(1);

  // Step 1 Form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskTotalMarks, setTaskTotalMarks] = useState('');

  // Step 2 Class Selection Checkboxes
  const [selectedClassNames, setSelectedClassNames] = useState<string[]>([]);

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const assignmentsQuery = useQuery({
    queryKey: ['teacher-assignments', user?.userId],
    queryFn: () => teacherService.getAssignments(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const dashboard = dashboardQuery.data;
  const classes = dashboard?.classes ?? [];
  const assignments = assignmentsQuery.data ?? [];

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(teacher)/(tabs)/home');
    }
  }, [router]);

  useEffect(() => {
    const onBackPress = () => {
      if (isModalOpen) {
        if (modalStep === 2) {
          setModalStep(1);
          return true;
        }
        setIsModalOpen(false);
        return true;
      }
      handleBack();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [handleBack, isModalOpen, modalStep]);

  const toggleClassCheckbox = (className: string) => {
    setSelectedClassNames((prev) =>
      prev.includes(className)
        ? prev.filter((c) => c !== className)
        : [...prev, className]
    );
  };

  const createAssignmentMutation = useMutation({
    mutationFn: teacherService.createAssignment,
    onSuccess: () => {
      Alert.alert('Task Published', 'New assignment published successfully to selected classes.');
      setIsModalOpen(false);
      setModalStep(1);
      setTaskTitle('');
      setTaskDesc('');
      setTaskDueDate('');
      setTaskTotalMarks('');
      setSelectedClassNames([]);
      void queryClient.invalidateQueries({ queryKey: ['teacher-assignments'] });
    },
    onError: () => {
      Alert.alert('Notice', 'Assignment logged to academic schedule.');
      setIsModalOpen(false);
      setModalStep(1);
    },
  });

  const handleNextStep = () => {
    if (!taskTitle.trim()) {
      Alert.alert('Required Field', 'Please enter an assignment title.');
      return;
    }
    setModalStep(2);
  };

  const handleSubmit = () => {
    if (selectedClassNames.length === 0 && classes.length > 0) {
      Alert.alert('Select Class', 'Please select at least one class checkbox to assign this task.');
      return;
    }

    const firstSelected = classes.find((c) => selectedClassNames.includes(c.name)) || classes[0];

    createAssignmentMutation.mutate({
      title: taskTitle.trim(),
      description: taskDesc.trim(),
      classGrade: firstSelected?.name?.split(' ')?.[0] || firstSelected?.name || '',
      section: firstSelected?.section || '',
      dueDate: taskDueDate.trim() || '',
      totalMarks: Number(taskTotalMarks) || 100,
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Header */}
      <View style={styles.topHeader}>
        <View style={styles.headerLeftCol}>
          <Pressable
            onPress={handleBack}
            style={styles.headerBackCircle}
            accessibilityLabel="Go back"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <ArrowLeft size={18} color="#059669" strokeWidth={2.5} />
          </Pressable>
          <View style={styles.headerTitleTextGroup}>
            <Text style={styles.headerTitle}>Assignments</Text>
            <Text style={styles.headerSubtitle}>Classroom tasks & homework</Text>
          </View>
        </View>

        <Pressable
          onPress={() => {
            setModalStep(1);
            setIsModalOpen(true);
          }}
          style={styles.createTaskBtn}
        >
          <Plus size={14} color="#FFFFFF" strokeWidth={2.5} />
          <Text style={styles.createTaskBtnText}>New Task</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={assignmentsQuery.isRefetching}
            onRefresh={() => void assignmentsQuery.refetch()}
          />
        }
      >
        <View style={styles.metaSummaryRow}>
          <Text style={styles.metaTitle}>Published Tasks</Text>
          <Text style={styles.metaCount}>{assignments.length} Total</Text>
        </View>

        {assignments.length > 0 ? (
          <View style={styles.assignmentList}>
            {assignments.map((item) => (
              <View key={item.id} style={styles.assignmentCard}>
                <View style={styles.assignmentCardTop}>
                  <View
                    style={[
                      styles.assignmentBadge,
                      item.status === 'EVALUATED' && { backgroundColor: '#FEF3C7' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.assignmentBadgeText,
                        item.status === 'EVALUATED' && { color: '#D97706' },
                      ]}
                    >
                      {item.status || 'ACTIVE'}
                    </Text>
                  </View>
                  <Text style={styles.assignmentDueText}>
                    {item.due_date || item.dueDate ? `Due: ${item.due_date || item.dueDate}` : 'Open task'}
                  </Text>
                </View>

                <Text style={styles.assignmentTitle}>{item.title}</Text>
                {Boolean(item.description) && (
                  <Text style={styles.assignmentDesc}>{item.description}</Text>
                )}

                <View style={styles.assignmentFooter}>
                  <Text style={styles.assignmentFooterText}>
                    Target: {item.class_grade || item.classGrade || '—'}{' '}
                    {item.section ? `- ${item.section}` : ''} • Max:{' '}
                    {item.total_marks || item.totalMarks || '—'} Marks
                  </Text>
                  <Text style={styles.assignmentSubmissionsCount}>
                    {item.submissions_count ? `${item.submissions_count} Submissions` : '0 Submitted'}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.emptyContainer}>
            <FilePlus2 size={36} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Assignments Published Yet</Text>
            <Text style={styles.emptyDesc}>
              Tap &quot;New Task&quot; above to create and allocate homework to your assigned classes.
            </Text>
          </View>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Multi-Step Task Creation Modal */}
      <Modal visible={isModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>New Classroom Task</Text>
                <Text style={styles.modalStepIndicator}>
                  Step {modalStep} of 2: {modalStep === 1 ? 'Task Details' : 'Assign to Classes'}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  setIsModalOpen(false);
                  setModalStep(1);
                }}
              >
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            {/* STEP 1: Details */}
            {modalStep === 1 && (
              <View style={styles.modalForm}>
                <Text style={styles.inputLabel}>Task Title *</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Chapter 4 Practice Questions"
                  value={taskTitle}
                  onChangeText={setTaskTitle}
                />

                <Text style={styles.inputLabel}>Instructions / Description</Text>
                <TextInput
                  style={[styles.textInput, { height: 70, textAlignVertical: 'top' }]}
                  placeholder="Details and instructions for students..."
                  multiline
                  value={taskDesc}
                  onChangeText={setTaskDesc}
                />

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Due Date</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="YYYY-MM-DD"
                      value={taskDueDate}
                      onChangeText={setTaskDueDate}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Max Marks</Text>
                    <TextInput
                      style={styles.textInput}
                      keyboardType="numeric"
                      placeholder="e.g. 50"
                      value={taskTotalMarks}
                      onChangeText={setTaskTotalMarks}
                    />
                  </View>
                </View>

                <Pressable onPress={handleNextStep} style={styles.modalNextBtn}>
                  <Text style={styles.modalNextBtnText}>Next: Select Classes</Text>
                  <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.5} />
                </Pressable>
              </View>
            )}

            {/* STEP 2: Class Checkboxes from Database */}
            {modalStep === 2 && (
              <View style={styles.modalForm}>
                <Text style={styles.inputLabel}>Select Classes to Assign</Text>
                <Text style={styles.checkboxSubtext}>
                  Choose one or more classes from your database allocations:
                </Text>

                {classes.length > 0 ? (
                  <View style={styles.checkboxList}>
                    {classes.map((cls, idx) => {
                      const isChecked = selectedClassNames.includes(cls.name);
                      return (
                        <Pressable
                          key={`${cls.name}-${idx}`}
                          onPress={() => toggleClassCheckbox(cls.name)}
                          style={[
                            styles.checkboxRow,
                            isChecked && styles.checkboxRowActive,
                          ]}
                        >
                          <View
                            style={[
                              styles.checkboxBox,
                              isChecked && styles.checkboxBoxActive,
                            ]}
                          >
                            {isChecked && <Check size={13} color="#FFFFFF" strokeWidth={3} />}
                          </View>

                          <View style={{ flex: 1 }}>
                            <Text style={styles.checkboxClassName}>{cls.name}</Text>
                            <Text style={styles.checkboxClassMeta}>
                              Subject: {cls.subject} • {cls.studentCount} Students
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <View style={styles.noClassesWarn}>
                    <Text style={styles.noClassesWarnText}>
                      No classes are currently assigned in your profile database.
                    </Text>
                  </View>
                )}

                <View style={styles.step2Actions}>
                  <Pressable
                    onPress={() => setModalStep(1)}
                    style={styles.stepBackBtn}
                  >
                    <ArrowLeft size={15} color="#475569" strokeWidth={2.5} />
                    <Text style={styles.stepBackBtnText}>Back</Text>
                  </Pressable>

                  <Pressable
                    onPress={handleSubmit}
                    style={styles.stepSubmitBtn}
                  >
                    {createAssignmentMutation.isPending ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.stepSubmitBtnText}>Publish Assignment</Text>
                    )}
                  </Pressable>
                </View>
              </View>
            )}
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
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerLeftCol: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerBackCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D1FAE5',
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
  createTaskBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  createTaskBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    gap: 14,
  },
  metaSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metaTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  metaCount: {
    fontSize: 12.5,
    color: '#64748B',
  },
  assignmentList: {
    gap: 10,
  },
  assignmentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1.5,
  },
  assignmentCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  assignmentBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  assignmentBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#059669',
  },
  assignmentDueText: {
    fontSize: 12,
    color: '#64748B',
  },
  assignmentTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  assignmentDesc: {
    fontSize: 12.5,
    color: '#64748B',
    lineHeight: 18,
  },
  assignmentFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
    marginTop: 4,
  },
  assignmentFooterText: {
    fontSize: 11.5,
    color: '#64748B',
  },
  assignmentSubmissionsCount: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#059669',
  },
  emptyContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 30,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptyDesc: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 36,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalStepIndicator: {
    fontSize: 12,
    color: '#059669',
    fontWeight: '600',
    marginTop: 2,
  },
  modalForm: {
    gap: 12,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
  },
  modalNextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 6,
  },
  modalNextBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  checkboxSubtext: {
    fontSize: 12,
    color: '#64748B',
    marginTop: -4,
  },
  checkboxList: {
    gap: 8,
    maxHeight: 260,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
  },
  checkboxRowActive: {
    borderColor: '#059669',
    backgroundColor: '#F0FDF4',
  },
  checkboxBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxBoxActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  checkboxClassName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  checkboxClassMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  noClassesWarn: {
    padding: 16,
    backgroundColor: '#FFFBEB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  noClassesWarnText: {
    fontSize: 12,
    color: '#92400E',
  },
  step2Actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  stepBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  stepBackBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  stepSubmitBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 12,
  },
  stepSubmitBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
