import React, { useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import { FileCheck2, FileText, Send, X } from 'lucide-react-native';
import { AssignmentItem } from '@/features/assignments';
import { supabaseDataService } from '@/services/supabase';
import {
  ALLOWED_R2_CONTENT_TYPES,
  StorageNotConfiguredError,
  uploadFileToR2,
} from '@/services/storage';
import { isApiError } from '@/services/api';
import { haptics } from '@/utils/haptics';
import { AppDialogPortalHost } from '@/components/ui/AppDialog';
import { showAppAlert } from '@/store/dialogStore';

interface HomeworkSubmitModalProps {
  assignment: AssignmentItem | null;
  institutionId: string;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    assignment: AssignmentItem;
    writtenAnswer: string;
    attachedFileName?: string;
    attachedFileSize?: string;
    attachedFileUrl?: string;
  }) => void;
}

export function HomeworkSubmitModal({
  assignment,
  institutionId,
  isSubmitting,
  onClose,
  onSubmit,
}: HomeworkSubmitModalProps) {
  const insets = useSafeAreaInsets();
  const [homeworkAnswerText, setHomeworkAnswerText] = useState('');
  const [pickedSubmissionFile, setPickedSubmissionFile] = useState<{
    uri: string;
    name: string;
    mimeType?: string;
    size?: number;
  } | null>(null);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);

  const handleRequestClose = () => {
    if (homeworkAnswerText.trim() || pickedSubmissionFile) {
      showAppAlert(
        'Discard Submission Draft?',
        'Your written solution or attached worksheet will be discarded.',
        [
          { text: 'Keep Editing', style: 'cancel' },
          { text: 'Discard', style: 'destructive', onPress: onClose },
        ]
      );
      return;
    }
    onClose();
  };

  const handlePickHomeworkFile = async () => {
    try {
      void haptics.selection();
      const res = await DocumentPicker.getDocumentAsync({
        type: Array.from(ALLOWED_R2_CONTENT_TYPES),
        copyToCacheDirectory: true,
      });
      if (!res.canceled && res.assets && res.assets[0]) {
        const asset = res.assets[0];
        setPickedSubmissionFile({
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType,
          size: asset.size,
        });
      }
    } catch {
      showAppAlert('File Picker', 'Unable to access device files right now.');
    }
  };

  const handleConfirmSubmit = async () => {
    if (!assignment) return;
    if (!homeworkAnswerText.trim() && !pickedSubmissionFile) {
      showAppAlert(
        'Required Content',
        'Please provide a written response or attach a solution file.'
      );
      return;
    }

    let uploadedUrl: string | undefined;
    let formattedSize: string | undefined;

    if (pickedSubmissionFile) {
      try {
        setIsUploadingAttachment(true);
        try {
          const r2Upload = await uploadFileToR2({
            uri: pickedSubmissionFile.uri,
            fileName: pickedSubmissionFile.name,
            mimeType: pickedSubmissionFile.mimeType,
            fileSize: pickedSubmissionFile.size,
            folder: 'assignments',
            institutionId: institutionId && institutionId !== 'general' ? institutionId : undefined,
          });
          uploadedUrl = r2Upload.key;
        } catch (uploadErr) {
          const shouldFallbackToSupabase =
            uploadErr instanceof StorageNotConfiguredError ||
            (isApiError(uploadErr) &&
              (uploadErr.response?.status === 403 ||
                uploadErr.response?.status === 503));
          if (!shouldFallbackToSupabase) {
            throw uploadErr;
          }
          uploadedUrl = await supabaseDataService.uploadStudyMaterialFile({
            uri: pickedSubmissionFile.uri,
            fileName: pickedSubmissionFile.name,
            mimeType: pickedSubmissionFile.mimeType,
            institutionId,
            folderPrefix: 'submissions',
          });
        }
        if (pickedSubmissionFile.size) {
          formattedSize =
            pickedSubmissionFile.size >= 1024 * 1024
              ? `${(pickedSubmissionFile.size / (1024 * 1024)).toFixed(1)} MB`
              : `${Math.max(1, Math.round(pickedSubmissionFile.size / 1024))} KB`;
        }
      } catch (err: unknown) {
        showAppAlert(
          'Attachment Upload Failed',
          err instanceof Error
            ? err.message
            : 'Unable to upload worksheet attachment. Please try again.'
        );
        return;
      } finally {
        setIsUploadingAttachment(false);
      }
    }

    onSubmit({
      assignment,
      writtenAnswer: homeworkAnswerText.trim(),
      attachedFileName: pickedSubmissionFile?.name,
      attachedFileSize: formattedSize,
      attachedFileUrl: uploadedUrl,
    });
  };

  if (!assignment) return null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={handleRequestClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalOverlay}
      >
        <View style={[styles.homeworkModalCard, { paddingBottom: Math.max(insets.bottom + 14, 20) }]}>
          <View style={styles.modalHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalHeaderTitle}>Submit Assignment</Text>
              <Text style={styles.modalHeaderSubtitle}>{assignment.title}</Text>
            </View>
            <Pressable onPress={handleRequestClose} style={styles.closeCircleBtn}>
              <X size={18} color="#475569" strokeWidth={2.4} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            style={{ maxHeight: 380 }}
          >
            <View style={{ gap: 12, paddingVertical: 8 }}>
              <View style={styles.instructionsBox}>
                <Text style={styles.instructionsTitle}>Faculty Prompt:</Text>
                <Text style={styles.instructionsText}>{assignment.description}</Text>
              </View>

              <View style={{ gap: 4 }}>
                <Text style={styles.inputLabel}>Written Response / Solution Steps *</Text>
                <TextInput
                  style={[styles.textInput, { height: 95, textAlignVertical: 'top' }]}
                  multiline
                  placeholder="Type your complete solution or response..."
                  placeholderTextColor="#94A3B8"
                  value={homeworkAnswerText}
                  onChangeText={setHomeworkAnswerText}
                />
              </View>

              <View style={{ gap: 6 }}>
                <Text style={styles.inputLabel}>Attached Worksheet / File</Text>
                {pickedSubmissionFile ? (
                  <View style={styles.attachedFilePill}>
                    <FileText size={14} color="#0066FF" />
                    <Text style={[styles.attachedFilePillText, { flex: 1 }]} numberOfLines={1}>
                      {pickedSubmissionFile.name}
                    </Text>
                    <Pressable onPress={() => setPickedSubmissionFile(null)} hitSlop={8}>
                      <X size={14} color="#DC2626" />
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    onPress={() => void handlePickHomeworkFile()}
                    style={styles.attachBtn}
                  >
                    <FileCheck2 size={15} color="#0066FF" />
                    <Text style={styles.attachBtnText}>Attach Worksheet (PDF / Image)</Text>
                  </Pressable>
                )}
              </View>
            </View>
          </ScrollView>

          <View style={styles.homeworkActionsRow}>
            <Pressable onPress={handleRequestClose} style={styles.cancelBtn}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>

            <Pressable
              onPress={() => void handleConfirmSubmit()}
              disabled={isUploadingAttachment || isSubmitting}
              style={[
                styles.confirmSubmitBtn,
                (isUploadingAttachment || isSubmitting) && { opacity: 0.75 },
              ]}
            >
              {isUploadingAttachment || isSubmitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Send size={15} color="#FFFFFF" />
                  <Text style={styles.confirmSubmitBtnText}>Submit to Faculty</Text>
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
  homeworkModalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  modalHeaderTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  modalHeaderSubtitle: { fontSize: 12, color: '#64748B', fontWeight: '600', marginTop: 2 },
  closeCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  instructionsBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  instructionsTitle: { fontSize: 11, fontWeight: '800', color: '#475569' },
  instructionsText: { fontSize: 13, color: '#334155', lineHeight: 19 },
  inputLabel: { fontSize: 12, fontWeight: '700', color: '#334155' },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 12,
    fontSize: 14,
    color: '#0F172A',
  },
  attachedFilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  attachedFilePillText: { fontSize: 13, fontWeight: '600', color: '#0066FF' },
  attachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    borderStyle: 'dashed',
    backgroundColor: '#EFF6FF',
  },
  attachBtnText: { fontSize: 13, fontWeight: '700', color: '#0066FF' },
  homeworkActionsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: { fontSize: 14, fontWeight: '700', color: '#475569' },
  confirmSubmitBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#0066FF',
  },
  confirmSubmitBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
});
