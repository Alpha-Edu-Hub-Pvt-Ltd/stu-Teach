import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, ArrowRight, Clock, Sparkles, X } from 'lucide-react-native';
import { AssignmentItem } from '@/features/assignments';
import { haptics } from '@/utils/haptics';
import { AppDialogPortalHost } from '@/components/ui/AppDialog';
import { showAppAlert } from '@/store/dialogStore';

interface OnlineTestModalProps {
  assignment: AssignmentItem | null;
  onClose: () => void;
  onSubmitTest: (payload: {
    assignment: AssignmentItem;
    selectedAnswers: Record<string, number>;
    obtainedMarks: number;
    maxMarks: number;
    percentage: number;
    correctCount: number;
    totalCount: number;
  }) => void;
}

function formatCountdown(secs: number): string {
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function OnlineTestModal({
  assignment,
  onClose,
  onSubmitTest,
}: OnlineTestModalProps) {
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    assignment ? Math.max(1, assignment.timeLimitMinutes || 20) * 60 : 0
  );
  const timerActiveForIdRef = useRef<string | null>(assignment?.id ?? null);
  const hasAutoSubmittedRef = useRef(false);

  useEffect(() => {
    if (!assignment) {
      timerActiveForIdRef.current = null;
      hasAutoSubmittedRef.current = false;
      return;
    }

    timerActiveForIdRef.current = assignment.id;
    hasAutoSubmittedRef.current = false;

    const interval = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [assignment]);

  const finalizeAndSubmit = useCallback(() => {
    if (!assignment || !assignment.questions) return;
    const questions = assignment.questions;
    let totalObtained = 0;
    let correctCount = 0;

    questions.forEach((q) => {
      if (selectedAnswers[q.id] === q.correctOptionIndex) {
        totalObtained += q.marks;
        correctCount++;
      }
    });

    const maxMarks = assignment.totalMarks || 20;
    const percentage = Math.round((totalObtained / maxMarks) * 100);

    onSubmitTest({
      assignment,
      selectedAnswers: { ...selectedAnswers },
      obtainedMarks: totalObtained,
      maxMarks,
      percentage,
      correctCount,
      totalCount: questions.length,
    });
  }, [assignment, onSubmitTest, selectedAnswers]);

  const finalizeRef = useRef(finalizeAndSubmit);
  useEffect(() => {
    finalizeRef.current = finalizeAndSubmit;
  }, [finalizeAndSubmit]);

  useEffect(() => {
    if (
      assignment &&
      timerActiveForIdRef.current === assignment.id &&
      remainingSeconds === 0 &&
      !hasAutoSubmittedRef.current
    ) {
      hasAutoSubmittedRef.current = true;
      void haptics.warning();
      finalizeRef.current();
      showAppAlert(
        'Time Expired',
        'Your test time limit reached 00:00 and your answers have been automatically submitted.'
      );
    }
  }, [assignment, remainingSeconds]);

  const handleRequestClose = useCallback(() => {
    showAppAlert(
      'Abandon Online Test?',
      'Your current progress will be lost if you exit before submitting.',
      [
        { text: 'Resume Test', style: 'cancel' },
        {
          text: 'Exit Test',
          style: 'destructive',
          onPress: onClose,
        },
      ]
    );
  }, [onClose]);

  const handleConfirmSubmit = useCallback(() => {
    if (!assignment?.questions) return;
    const answeredCount = Object.keys(selectedAnswers).length;
    showAppAlert(
      'Submit Online Test',
      `You have answered ${answeredCount} of ${assignment.questions.length} questions. Are you ready to submit your test for evaluation?`,
      [
        { text: 'Review Answers', style: 'cancel' },
        { text: 'Confirm & Submit', onPress: finalizeAndSubmit },
      ]
    );
  }, [assignment, finalizeAndSubmit, selectedAnswers]);

  if (!assignment || !assignment.questions) return null;

  const isLowTimeWarning = remainingSeconds > 0 && remainingSeconds <= 60;
  const currentQuestion = assignment.questions[activeQuestionIndex];

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={handleRequestClose}
    >
      <SafeAreaView style={styles.testModalSafe} edges={['top', 'bottom']}>
        <View style={styles.testContainer}>
          <View style={styles.testHeader}>
            <Pressable onPress={handleRequestClose} style={styles.closeTestBtn}>
              <X size={18} color="#475569" strokeWidth={2.4} />
            </Pressable>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={styles.testSubjectTag}>{assignment.subject}</Text>
              <Text style={styles.testHeaderTitle} numberOfLines={1}>
                {assignment.title}
              </Text>
            </View>
            <View style={[styles.timerBadge, isLowTimeWarning && styles.timerBadgeWarning]}>
              <Clock size={11} color={isLowTimeWarning ? '#DC2626' : '#0066FF'} />
              <Text
                style={[
                  styles.timerBadgeText,
                  isLowTimeWarning && styles.timerBadgeTextWarning,
                ]}
              >
                {formatCountdown(remainingSeconds)}
              </Text>
            </View>
          </View>

          <View style={styles.progressBarTrack}>
            <View
              style={[
                styles.progressBarFill,
                {
                  width: `${Math.round(
                    ((activeQuestionIndex + 1) / assignment.questions.length) * 100
                  )}%`,
                },
              ]}
            />
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.testBodyContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.questionIndexRow}>
              <Text style={styles.questionCountText}>
                Question {activeQuestionIndex + 1} of {assignment.questions.length}
              </Text>
              <Text style={styles.questionMarksBadge}>{currentQuestion.marks} Marks</Text>
            </View>

            <View style={styles.questionCard}>
              <Text style={styles.questionPromptText}>{currentQuestion.question}</Text>
            </View>

            <View style={styles.optionsList}>
              {currentQuestion.options.map((option, optIdx) => {
                const currentQId = currentQuestion.id;
                const isSelected = selectedAnswers[currentQId] === optIdx;
                const optionLetters = ['A', 'B', 'C', 'D'];
                const letter = optionLetters[optIdx] || String(optIdx + 1);

                return (
                  <Pressable
                    key={`${currentQId}-opt-${optIdx}`}
                    onPress={() => {
                      void haptics.selection();
                      setSelectedAnswers((prev) => ({ ...prev, [currentQId]: optIdx }));
                    }}
                    style={[styles.optionCard, isSelected && styles.optionCardSelected]}
                  >
                    <View
                      style={[
                        styles.optionLetterCircle,
                        isSelected && styles.optionLetterCircleSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.optionLetterText,
                          isSelected && styles.optionLetterTextSelected,
                        ]}
                      >
                        {letter}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.optionContentText,
                        isSelected && styles.optionContentTextSelected,
                      ]}
                    >
                      {option}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.testFooterRow}>
            <Pressable
              onPress={() => {
                void haptics.selection();
                setActiveQuestionIndex((prev) => Math.max(prev - 1, 0));
              }}
              disabled={activeQuestionIndex === 0}
              style={[
                styles.testNavBtn,
                activeQuestionIndex === 0 && styles.testNavBtnDisabled,
              ]}
            >
              <ArrowLeft
                size={16}
                color={activeQuestionIndex === 0 ? '#94A3B8' : '#475569'}
              />
              <Text
                style={[
                  styles.testNavBtnText,
                  activeQuestionIndex === 0 && { color: '#94A3B8' },
                ]}
              >
                Previous
              </Text>
            </Pressable>

            {activeQuestionIndex < assignment.questions.length - 1 ? (
              <Pressable
                onPress={() => {
                  void haptics.selection();
                  setActiveQuestionIndex((prev) => prev + 1);
                }}
                style={styles.testNextBtn}
              >
                <Text style={styles.testNextBtnText}>Next Question</Text>
                <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.4} />
              </Pressable>
            ) : (
              <Pressable onPress={handleConfirmSubmit} style={styles.testSubmitBtn}>
                <Sparkles size={16} color="#FFFFFF" />
                <Text style={styles.testSubmitBtnText}>Submit Test</Text>
              </Pressable>
            )}
          </View>
        </View>
      </SafeAreaView>
      <AppDialogPortalHost />
    </Modal>
  );
}

const styles = StyleSheet.create({
  testModalSafe: { flex: 1, backgroundColor: '#F8FAFC' },
  testContainer: { flex: 1 },
  testHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 10,
  },
  closeTestBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  testSubjectTag: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0066FF',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  testHeaderTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  timerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  timerBadgeWarning: { backgroundColor: '#FEF2F2' },
  timerBadgeText: { fontSize: 11, fontWeight: '800', color: '#0066FF' },
  timerBadgeTextWarning: { color: '#DC2626' },
  progressBarTrack: { height: 4, backgroundColor: '#E2E8F0', width: '100%' },
  progressBarFill: { height: '100%', backgroundColor: '#0066FF' },
  testBodyContent: { padding: 18, gap: 14 },
  questionIndexRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  questionCountText: { fontSize: 13, fontWeight: '700', color: '#64748B' },
  questionMarksBadge: {
    fontSize: 12,
    fontWeight: '800',
    color: '#059669',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  questionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  questionPromptText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 24,
  },
  optionsList: { gap: 10 },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  optionCardSelected: {
    borderColor: '#0066FF',
    backgroundColor: '#EFF6FF',
  },
  optionLetterCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLetterCircleSelected: { backgroundColor: '#0066FF' },
  optionLetterText: { fontSize: 13, fontWeight: '800', color: '#475569' },
  optionLetterTextSelected: { color: '#FFFFFF' },
  optionContentText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
    lineHeight: 20,
  },
  optionContentTextSelected: { color: '#0066FF', fontWeight: '700' },
  testFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 12,
  },
  testNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  testNavBtnDisabled: { opacity: 0.5 },
  testNavBtnText: { fontSize: 14, fontWeight: '700', color: '#475569' },
  testNextBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#0066FF',
  },
  testNextBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  testSubmitBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#059669',
  },
  testSubmitBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
});
