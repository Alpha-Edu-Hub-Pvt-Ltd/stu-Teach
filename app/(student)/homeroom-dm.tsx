import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, MessageCircle, Send, ShieldCheck } from 'lucide-react-native';
import { dispatchPushNotification } from '@/services/notifications';
import { HomeroomMessageRecord, supabaseDataService } from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { haptics } from '@/utils/haptics';

const MessageBubble = React.memo(function MessageBubble({
  msg,
}: {
  msg: HomeroomMessageRecord;
}) {
  const isMine = msg.sender_role === 'STUDENT';
  return (
    <View
      style={[
        styles.bubbleWrap,
        isMine ? styles.bubbleWrapMine : styles.bubbleWrapTheirs,
      ]}
    >
      <View
        style={[
          styles.bubble,
          isMine ? styles.bubbleMine : styles.bubbleTheirs,
        ]}
      >
        <Text style={[styles.bubbleText, isMine && styles.bubbleTextMine]}>
          {msg.body}
        </Text>
      </View>
      <Text style={styles.bubbleTime}>
        {new Date(msg.created_at).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}
      </Text>
    </View>
  );
});

const MessageComposer = React.memo(function MessageComposer({
  teacherName,
  isSending,
  onSend,
}: {
  teacherName: string;
  isSending: boolean;
  onSend: (text: string, clear: () => void) => void;
}) {
  const [draft, setDraft] = useState('');
  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSend(trimmed, () => setDraft(''));
  };

  return (
    <View style={styles.composerBar}>
      <TextInput
        value={draft}
        onChangeText={setDraft}
        placeholder={`Message ${teacherName}...`}
        placeholderTextColor="#94A3B8"
        style={styles.composerInput}
        multiline
        maxLength={1000}
      />
      <Pressable
        disabled={!draft.trim() || isSending}
        onPress={handleSend}
        style={[
          styles.sendBtn,
          (!draft.trim() || isSending) && { opacity: 0.45 },
        ]}
      >
        {isSending ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Send size={16} color="#FFFFFF" />
        )}
      </Pressable>
    </View>
  );
});

export default function StudentHomeroomDmScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const studentBundleQuery = useQuery({
    queryKey: ['student-bundle', user?.userId, user?.tenantId],
    queryFn: () => supabaseDataService.getStudentBundle(user!.userId, user?.tenantId),
    enabled: Boolean(user?.userId),
  });

  const bundle = studentBundleQuery.data;
  const homeroom = bundle?.homeroom;
  const student = bundle?.student;
  const institutionId =
    (student?.institution_id as string | undefined) || user?.tenantId || '';
  const homeroomTeacherId = homeroom?.homeroom_teacher_id || '';
  const homeroomTeacherName =
    (homeroom as { homeroom_teacher_name?: string } | null)?.homeroom_teacher_name ||
    'Homeroom Faculty';

  const messagesQuery = useQuery({
    queryKey: ['student-homeroom-messages', institutionId, user?.userId, homeroomTeacherId],
    queryFn: () =>
      supabaseDataService.getHomeroomMessages({
        institutionId,
        studentId: user!.userId,
        homeroomTeacherId,
      }),
    enabled: Boolean(institutionId && user?.userId && homeroomTeacherId),
    refetchInterval: 8000,
  });

  useEffect(() => {
    if (!institutionId || !user?.userId || !homeroomTeacherId) return;
    const hasUnread = (messagesQuery.data ?? []).some(
      (m) => m.sender_role === 'TEACHER' && !m.is_read
    );
    if (hasUnread) {
      void supabaseDataService
        .markHomeroomThreadRead({
          institutionId,
          studentId: user.userId,
          homeroomTeacherId,
          readerRole: 'STUDENT',
        })
        .then(() => {
          void queryClient.invalidateQueries({ queryKey: ['student-homeroom-messages'] });
        });
    }
  }, [homeroomTeacherId, institutionId, messagesQuery.data, queryClient, user?.userId]);

  const sendMutation = useMutation({
    mutationFn: async (text: string) => {
      if (!institutionId || !user?.userId || !homeroomTeacherId || !homeroom) {
        throw new Error('No homeroom faculty is assigned to your class yet.');
      }
      const studentName =
        (student?.full_name as string | undefined) ||
        `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() ||
        'Student';
      const studentCode = (student?.student_code as string | undefined) || '';
      return supabaseDataService.sendHomeroomMessage({
        institution_id: institutionId,
        class_id: homeroom.id,
        class_grade: homeroom.class_grade,
        section: homeroom.section,
        student_id: user.userId,
        student_name: studentName,
        student_code: studentCode,
        homeroom_teacher_id: homeroomTeacherId,
        homeroom_teacher_name: homeroomTeacherName,
        sender_role: 'STUDENT',
        sender_id: user.userId,
        body: text,
      });
    },
    onSuccess: (msg) => {
      void haptics.success();
      void queryClient.invalidateQueries({ queryKey: ['student-homeroom-messages'] });
      void dispatchPushNotification({
        institutionId,
        title: `DM from ${msg.student_name} (${msg.class_grade}-${msg.section})`,
        body: msg.body,
        category: 'circular',
        targetRoles: ['TEACHER'],
        targetUserIds: [homeroomTeacherId],
        route: '/(teacher)/home-class',
      });
    },
    onError: (err: unknown) => {
      Alert.alert(
        'Message Failed',
        err instanceof Error ? err.message : 'Unable to send message right now.'
      );
    },
  });

  const messages = useMemo(() => messagesQuery.data ?? [], [messagesQuery.data]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.topHeader}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backCircle}
          hitSlop={10}
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={18} color="#0066FF" strokeWidth={2.5} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {homeroomTeacherName}
          </Text>
          <Text style={styles.headerSub}>
            {homeroom ? `${homeroom.class_grade}-${homeroom.section} • Homeroom Faculty` : 'Homeroom DM'}
          </Text>
        </View>
      </View>

      <View style={styles.privacyBanner}>
        <ShieldCheck size={14} color="#0066FF" />
        <Text style={styles.privacyText}>
          Private direct message — only your assigned homeroom teacher can read and reply here.
        </Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {studentBundleQuery.isLoading || messagesQuery.isLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color="#0066FF" />
          </View>
        ) : !homeroomTeacherId ? (
          <View style={styles.centerBox}>
            <MessageCircle size={34} color="#94A3B8" />
            <Text style={styles.emptyTitle}>Homeroom Faculty Not Assigned</Text>
            <Text style={styles.emptyDesc}>
              Once your institution assigns a homeroom teacher to your class, you can message them directly here.
            </Text>
          </View>
        ) : messages.length === 0 ? (
          <View style={styles.centerBox}>
            <MessageCircle size={34} color="#94A3B8" />
            <Text style={styles.emptyTitle}>Message Your Homeroom Teacher</Text>
            <Text style={styles.emptyDesc}>
              Ask questions about attendance, leave, or class updates directly with {homeroomTeacherName}.
            </Text>
          </View>
        ) : (
          <FlatList
            data={messages}
            keyExtractor={(msg) => msg.id}
            renderItem={({ item }) => <MessageBubble msg={item} />}
            style={{ flex: 1 }}
            contentContainerStyle={styles.chatContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={16}
            maxToRenderPerBatch={12}
            windowSize={7}
            removeClippedSubviews={Platform.OS === 'android'}
          />
        )}

        {Boolean(homeroomTeacherId) && (
          <MessageComposer
            teacherName={homeroomTeacherName}
            isSending={sendMutation.isPending}
            onSend={(text, clear) => {
              sendMutation.mutate(text, { onSuccess: clear });
            }}
          />
        )}
      </KeyboardAvoidingView>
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
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  privacyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#DBEAFE',
  },
  privacyText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: '#1E40AF',
  },
  chatContent: {
    padding: 16,
    gap: 10,
    flexGrow: 1,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 24,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  bubbleWrap: {
    maxWidth: '82%',
  },
  bubbleWrapMine: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  bubbleWrapTheirs: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  bubble: {
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  bubbleMine: {
    backgroundColor: '#0066FF',
    borderBottomRightRadius: 4,
  },
  bubbleTheirs: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    fontSize: 13.5,
    lineHeight: 19,
    color: '#0F172A',
  },
  bubbleTextMine: {
    color: '#FFFFFF',
  },
  bubbleTime: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 3,
  },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  composerInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    backgroundColor: '#F1F5F9',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontSize: 13.5,
    color: '#0F172A',
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#0066FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
