import React, { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  Check,
  CheckCircle2,
  FileText,
  X,
  XCircle,
} from 'lucide-react-native';
import { StudentSubmission, TestQuestion } from '@/features/assignments';
import { haptics } from '@/utils/haptics';
import { openStoredOrExternalFile } from '@/services/storage';
import { AppDialogPortalHost } from '@/components/ui/AppDialog';
import { showAppAlert } from '@/store/dialogStore';

interface GradingSheetModalProps {
  submission: StudentSubmission;
  isTest: boolean;
  questions?: TestQuestion[];
  isSaving: boolean;
  graderName: string;
  onClose: () => void;
  onSave: (payload: {
    submissionId: string;
    obtainedMarks: number;
    feedback: string;
    gradedBy: string;
  }) => void;
}

export function GradingSheetModal({
  submission,
  isTest,
  questions,
  isSaving,
  graderName,
  onClose,
  onSave,
}: GradingSheetModalProps) {
  const insets = useSafeAreaInsets();
  const [gradeMarks, setGradeMarks] = useState(() =>
    submission.obtainedMarks !== undefined ? String(submission.obtainedMarks) : ''
  );
  const [gradeFeedback, setGradeFeedback] = useState(() => submission.feedback || '');

  const handleSaveGrade = () => {
    const marksNum = Number(gradeMarks);
    if (isNaN(marksNum) || marksNum < 0 || marksNum > submission.maxMarks) {
      void haptics.warning();
      showAppAlert(
        'Invalid Marks',
        `Enter a numeric score between 0 and ${submission.maxMarks}.`
      );
      return;
    }

    onSave({
      submissionId: submission.id,
      obtainedMarks: marksNum,
      feedback: gradeFeedback.trim() || 'Reviewed and verified by subject faculty.',
      gradedBy: graderName,
    });
  };

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalOverlay}
      >
        <View style={[styles.gradingSheet, { paddingBottom: Math.max(insets.bottom + 14, 20) }]}>
          <View style={styles.gradingHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.gradingTitle}>Evaluate &amp; Inspect Response</Text>
              <Text style={styles.gradingSubtitle}>
                {submission.studentName} • Roll {submission.rollNumber}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeCircleBtn}
              hitSlop={10}
            >
              <X size={18} color="#475569" strokeWidth={2.4} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            style={{ maxHeight: 460 }}
          >
            <View style={{ gap: 14, paddingVertical: 10 }}>
              {/* Written Answer */}
              {Boolean(submission.writtenAnswer) && (
                <View style={styles.gradingAnswerBox}>
                  <Text style={styles.gradingBoxLabel}>STUDENT WRITTEN RESPONSE</Text>
                  <Text style={styles.gradingBoxText}>{submission.writtenAnswer}</Text>
                </View>
              )}

              {/* Attached File */}
              {Boolean(submission.attachedFileName) && (
                <Pressable
                  onPress={() => {
                    if (!submission.attachedFileUrl) {
                      showAppAlert(
                        'Attachment Metadata',
                        `File "${submission.attachedFileName}" has no hosted link.`
                      );
                      return;
                    }
                    void openStoredOrExternalFile(submission.attachedFileUrl).catch((err) =>
                      showAppAlert(
                        'Cannot Open Attachment',
                        err instanceof Error && err.message
                          ? err.message
                          : 'Unable to open the submitted file.'
                      )
                    );
                  }}
                  style={styles.fileChip}
                >
                  <FileText size={13} color="#0066FF" />
                  <Text style={[styles.fileChipText, { flex: 1 }]} numberOfLines={1}>
                    {submission.attachedFileUrl
                      ? `Open Attachment: ${submission.attachedFileName}`
                      : `Attachment: ${submission.attachedFileName}`}
                  </Text>
                </Pressable>
              )}

              {/* Question-by-Question Student MCQ Breakdown (for ONLINE_TEST) */}
              {isTest &&
                (questions?.length ?? 0) > 0 &&
                submission.selectedAnswers && (
                  <View style={{ gap: 8 }}>
                    <Text style={styles.gradingBoxLabel}>QUESTION-BY-QUESTION BREAKDOWN</Text>
                    {questions!.map((q, idx) => {
                      const chosenIdx = submission.selectedAnswers?.[q.id];
                      const isRight = chosenIdx === q.correctOptionIndex;
                      return (
                        <View
                          key={q.id}
                          style={[
                            styles.mcqInspectRow,
                            isRight
                              ? { borderColor: '#A7F3D0', backgroundColor: '#F0FDF4' }
                              : { borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
                          ]}
                        >
                          <View style={styles.mcqInspectTop}>
                            <Text style={styles.mcqInspectNum}>
                              Q{idx + 1} ({isRight ? `+${q.marks}` : '0'}/{q.marks} Marks)
                            </Text>
                            {isRight ? (
                              <CheckCircle2 size={14} color="#059669" />
                            ) : (
                              <XCircle size={14} color="#DC2626" />
                            )}
                          </View>
                          <Text style={styles.mcqInspectPrompt}>{q.question}</Text>
                          <Text style={styles.mcqInspectMeta}>
                            Student Selected:{' '}
                            <Text style={{ fontWeight: '700' }}>
                              {chosenIdx !== undefined
                                ? q.options[chosenIdx] ?? 'Unknown'
                                : 'Skipped'}
                            </Text>
                          </Text>
                          {!isRight && (
                            <Text style={[styles.mcqInspectMeta, { color: '#059669' }]}>
                              Correct Answer:{' '}
                              <Text style={{ fontWeight: '700' }}>
                                {q.options[q.correctOptionIndex]}
                              </Text>
                            </Text>
                          )}
                        </View>
                      );
                    })}
                  </View>
                )}

              {/* Marks Input */}
              <View style={{ gap: 4 }}>
                <Text style={styles.inputLabel}>
                  Score Obtained (Max: {submission.maxMarks}) *
                </Text>
                <TextInput
                  style={styles.inputField}
                  keyboardType="numeric"
                  placeholder={`0 - ${submission.maxMarks}`}
                  placeholderTextColor="#94A3B8"
                  value={gradeMarks}
                  onChangeText={setGradeMarks}
                />
              </View>

              {/* Feedback Input */}
              <View style={{ gap: 4 }}>
                <Text style={styles.inputLabel}>Teacher Feedback / Remarks</Text>
                <TextInput
                  style={[styles.inputField, { height: 78, textAlignVertical: 'top' }]}
                  multiline
                  placeholder="Enter constructive academic remarks..."
                  placeholderTextColor="#94A3B8"
                  value={gradeFeedback}
                  onChangeText={setGradeFeedback}
                />
              </View>
            </View>
          </ScrollView>

          <View style={styles.gradingActionsRow}>
            <Pressable
              onPress={onClose}
              style={styles.gradingCancelBtn}
            >
              <Text style={styles.gradingCancelBtnText}>Cancel</Text>
            </Pressable>

            <Pressable
              onPress={handleSaveGrade}
              disabled={isSaving}
              style={styles.gradingSaveBtn}
            >
              {isSaving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Check size={16} color="#FFFFFF" strokeWidth={2.6} />
                  <Text style={styles.gradingSaveBtnText}>Save Grade</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
      <AppDialogPortalHost />
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  gradingSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 32,
  },
  gradingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  gradingTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  gradingSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  closeCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradingAnswerBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  gradingBoxLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  gradingBoxText: {
    fontSize: 13,
    color: '#0F172A',
    lineHeight: 19,
  },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  fileChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0066FF',
  },
  mcqInspectRow: {
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    gap: 4,
  },
  mcqInspectTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mcqInspectNum: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F172A',
  },
  mcqInspectPrompt: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E293B',
  },
  mcqInspectMeta: {
    fontSize: 11,
    color: '#475569',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  inputField: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  gradingActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  gradingCancelBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  gradingCancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  gradingSaveBtn: {
    flex: 2,
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#059669',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradingSaveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
