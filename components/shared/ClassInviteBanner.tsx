import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, KeyRound, Mail, Sparkles, X } from 'lucide-react-native';
import {
  ClassInvitationRecord,
  supabaseDataService,
} from '@/services/supabase';
import { haptics } from '@/utils/haptics';

interface ClassInviteBannerProps {
  userId?: string;
  inviteeType: 'STUDENT' | 'TEACHER';
  accentColor?: string;
  allowJoinByCode?: boolean;
  onAccepted?: () => void;
}

export function ClassInviteBanner({
  userId,
  inviteeType,
  accentColor = '#0066FF',
  allowJoinByCode = false,
  onAccepted,
}: ClassInviteBannerProps) {
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [showCodeBox, setShowCodeBox] = useState(false);

  const invitesQuery = useQuery({
    queryKey: ['pending-class-invitations', userId, inviteeType],
    queryFn: () =>
      supabaseDataService.getPendingInvitationsForUser(userId!, inviteeType),
    enabled: Boolean(userId),
  });

  const invalidateAllClassQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['pending-class-invitations'] }),
      queryClient.invalidateQueries({ queryKey: ['student-bundle'] }),
      queryClient.invalidateQueries({ queryKey: ['faculty-bundle'] }),
      queryClient.invalidateQueries({ queryKey: ['student-profile'] }),
      queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['teacher-canonical-homeroom'] }),
      queryClient.invalidateQueries({ queryKey: ['homeroom-students'] }),
      queryClient.invalidateQueries({ queryKey: ['student-fee-overview'] }),
      queryClient.invalidateQueries({ queryKey: ['student-assignments'] }),
      queryClient.invalidateQueries({ queryKey: ['student-exam-reports'] }),
    ]);
  };

  const respondMutation = useMutation({
    mutationFn: (vars: {
      invitation: ClassInvitationRecord;
      action: 'ACCEPTED' | 'DECLINED';
    }) =>
      supabaseDataService.respondToClassInvitation({
        invitationId: vars.invitation.id,
        userId: userId!,
        action: vars.action,
      }),
    onMutate: (vars) => {
      setBusyId(vars.invitation.id);
    },
    onSettled: () => {
      setBusyId(null);
    },
    onSuccess: async (res, vars) => {
      await invalidateAllClassQueries();

      const classLabel =
        res?.class_label ||
        vars.invitation.class_label ||
        `${vars.invitation.class_grade || ''} ${vars.invitation.section || ''}`.trim() ||
        'your class';

      if (vars.action === 'ACCEPTED') {
        void haptics.success();
        Alert.alert(
          'Class Invitation Accepted',
          inviteeType === 'STUDENT'
            ? `You are now enrolled in ${classLabel}. Your timetable, fees, assignments, and exams are unlocked.`
            : `You have joined ${classLabel} as ${vars.invitation.role === 'HOMEROOM' ? 'Homeroom Faculty' : 'Subject Faculty'}.`
        );
        onAccepted?.();
      } else {
        void haptics.selection();
      }
    },
    onError: (err: unknown) => {
      void haptics.error();
      Alert.alert(
        'Action Failed',
        err instanceof Error ? err.message : 'Unable to respond to invitation.'
      );
    },
  });

  const joinByCodeMutation = useMutation({
    mutationFn: (code: string) =>
      supabaseDataService.joinClassByInviteCode({
        inviteCode: code,
        userId: userId!,
      }),
    onSuccess: async (res) => {
      await invalidateAllClassQueries();
      setInviteCodeInput('');
      setShowCodeBox(false);
      void haptics.success();
      Alert.alert(
        'Joined Class Successfully',
        `You are now bound to ${res?.class_label || 'your class'}.`
      );
      onAccepted?.();
    },
    onError: (err: unknown) => {
      void haptics.error();
      Alert.alert(
        'Invalid Invite Code',
        err instanceof Error ? err.message : 'No matching pending class invite was found for that code.'
      );
    },
  });

  const invites = invitesQuery.data ?? [];
  if (!userId || (invites.length === 0 && !allowJoinByCode)) {
    return null;
  }

  return (
    <View style={styles.container}>
      {invites.map((inv) => {
        const isBusy = busyId === inv.id && respondMutation.isPending;
        const classLabel =
          inv.class_label ||
          `${inv.class_grade || 'Class'} ${inv.section || ''}`.trim();
        const roleBadge =
          inv.role === 'HOMEROOM'
            ? 'HOMEROOM FACULTY INVITE'
            : inv.role === 'SUBJECT_TEACHER'
              ? 'SUBJECT FACULTY INVITE'
              : 'CLASS ENROLLMENT INVITE';

        return (
          <View
            key={inv.id}
            style={[
              styles.card,
              {
                borderColor: `${accentColor}30`,
              },
            ]}
          >
            <View style={styles.topRow}>
              <View
                style={[
                  styles.iconBadge,
                  { backgroundColor: `${accentColor}15` },
                ]}
              >
                <Mail size={18} color={accentColor} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.eyebrowRow}>
                  <Sparkles size={11} color={accentColor} />
                  <Text style={[styles.eyebrow, { color: accentColor }]}>
                    {roleBadge}
                  </Text>
                </View>
                <Text style={styles.title}>Join {classLabel}</Text>
                <Text style={styles.subtitle}>
                  {inv.academic_year ? `Session ${inv.academic_year}` : 'Active Session'}
                  {inv.roll_number ? ` • Roll #${inv.roll_number}` : ''}
                  {inv.subjects && inv.subjects.length > 0
                    ? ` • ${inv.subjects.join(', ')}`
                    : ''}
                </Text>
              </View>
            </View>

            {Boolean(inv.message) && (
              <Text style={styles.messageText}>{inv.message}</Text>
            )}

            <View style={styles.actionsRow}>
              <Pressable
                disabled={isBusy}
                onPress={() =>
                  respondMutation.mutate({ invitation: inv, action: 'DECLINED' })
                }
                style={styles.declineBtn}
              >
                <X size={14} color="#64748B" strokeWidth={2.5} />
                <Text style={styles.declineText}>Decline</Text>
              </Pressable>

              <Pressable
                disabled={isBusy}
                onPress={() =>
                  respondMutation.mutate({ invitation: inv, action: 'ACCEPTED' })
                }
                style={[styles.acceptBtn, { backgroundColor: accentColor }]}
              >
                {isBusy ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Check size={14} color="#FFFFFF" strokeWidth={2.8} />
                    <Text style={styles.acceptText}>Accept & Join Class</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        );
      })}

      {allowJoinByCode && invites.length === 0 && (
        <View style={[styles.card, { borderColor: '#E2E8F0' }]}>
          <Pressable
            onPress={() => setShowCodeBox((prev) => !prev)}
            style={styles.topRow}
          >
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: `${accentColor}15` },
              ]}
            >
              <KeyRound size={18} color={accentColor} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Join Class via Invite Code</Text>
              <Text style={styles.subtitle}>
                Enter the 8-character class code sent by your administrator
              </Text>
            </View>
          </Pressable>

          {showCodeBox && (
            <View style={styles.codeRow}>
              <TextInput
                value={inviteCodeInput}
                onChangeText={(txt) => setInviteCodeInput(txt.toUpperCase())}
                placeholder="e.g. A1B2C3D4"
                placeholderTextColor="#94A3B8"
                autoCapitalize="characters"
                maxLength={12}
                style={styles.codeInput}
              />
              <Pressable
                disabled={
                  joinByCodeMutation.isPending || !inviteCodeInput.trim()
                }
                onPress={() => joinByCodeMutation.mutate(inviteCodeInput)}
                style={[
                  styles.joinCodeBtn,
                  {
                    backgroundColor: accentColor,
                    opacity: !inviteCodeInput.trim() ? 0.55 : 1,
                  },
                ]}
              >
                {joinByCodeMutation.isPending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.acceptText}>Join</Text>
                )}
              </Pressable>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 18,
    marginBottom: 14,
    gap: 10,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 15,
    borderWidth: 1.5,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 1,
  },
  messageText: {
    fontSize: 12.5,
    color: '#334155',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    lineHeight: 18,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  declineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingVertical: 11,
  },
  declineText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  acceptBtn: {
    flex: 1.6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 11,
  },
  acceptText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  codeRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  codeInput: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 1.2,
  },
  joinCodeBtn: {
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
