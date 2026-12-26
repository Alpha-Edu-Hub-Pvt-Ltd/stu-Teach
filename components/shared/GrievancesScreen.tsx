import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Forward,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  Star,
  X,
} from 'lucide-react-native';
import { AppDialogPortalHost } from '@/components/ui/AppDialog';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { BrandScreenBackground, useRoleAccent } from '@/components/ui/BrandTheme';
import { QueryErrorBanner } from '@/components/ui/QueryErrorBanner';
import { SkeletonList } from '@/components/ui/SkeletonCard';
import {
  GrievanceCategory,
  GrievanceMessage,
  GrievancePriority,
  GrievanceTicket,
  grievancesService,
} from '@/services/grievances';
import { dispatchPushNotification } from '@/services/notifications';
import { useAuthStore } from '@/store/authStore';
import { showAppAlert } from '@/store/dialogStore';
import { showSuccessToast } from '@/store/toastStore';
import { haptics } from '@/utils/haptics';

interface GrievancesScreenProps {
  role: 'STUDENT' | 'TEACHER';
}

const CATEGORIES: GrievanceCategory[] = [
  'ACADEMICS',
  'FEES',
  'EXAMS',
  'TRANSPORT',
  'FACILITY',
  'SAFETY',
  'OTHER',
];

const PRIORITIES: GrievancePriority[] = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

type FilterTab = 'ALL' | 'OPEN' | 'FORWARDED' | 'RESOLVED';

function formatDepartmentLabel(role?: string | null): string {
  switch (String(role || '').toUpperCase()) {
    case 'HOMEROOM':
      return 'Homeroom Teacher';
    case 'FINANCE':
      return 'Finance Dept';
    case 'EXAM_CONTROLLER':
      return 'Exam Cell';
    case 'TRANSPORT_MANAGER':
      return 'Transport Desk';
    case 'ADMIN':
    default:
      return 'Principal / Admin';
  }
}

function getStatusStyle(status: string): { bg: string; border: string; text: string; label: string } {
  const s = String(status || 'OPEN').toUpperCase();
  if (s === 'RESOLVED' || s === 'CLOSED') {
    return { bg: '#ECFDF5', border: '#A7F3D0', text: '#047857', label: s === 'CLOSED' ? 'Closed' : 'Solved' };
  }
  if (s === 'FORWARDED') {
    return { bg: '#F5F3FF', border: '#DDD6FE', text: '#6D28D9', label: 'Forwarded' };
  }
  if (s === 'IN_REVIEW' || s === 'AWAITING_USER') {
    return { bg: '#FFFBEB', border: '#FDE68A', text: '#B45309', label: 'In Review' };
  }
  return { bg: '#EFF6FF', border: '#BFDBFE', text: '#1D4ED8', label: 'Open' };
}

function formatDateTimeShort(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function GrievancesScreen({ role }: GrievancesScreenProps) {
  const user = useAuthStore((s) => s.user);
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const isTeacher = role === 'TEACHER';
  const roleAccent = useRoleAccent(role);
  const accentColor = roleAccent.primary;

  const [filterTab, setFilterTab] = useState<FilterTab>('ALL');
  const [isRaiseModalOpen, setIsRaiseModalOpen] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<GrievanceTicket | null>(null);

  // Raise form state
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GrievanceCategory>('ACADEMICS');
  const [priority, setPriority] = useState<GrievancePriority>('NORMAL');
  const [isAnonymous, setIsAnonymous] = useState(false);

  // Thread reply / rating state
  const [replyText, setReplyText] = useState('');
  const [ratingValue, setRatingValue] = useState(5);

  const ticketsQuery = useQuery({
    queryKey: ['rms-grievances', role, user?.tenantId, user?.userId],
    queryFn: () =>
      isTeacher
        ? grievancesService.getTeacherTickets()
        : grievancesService.getStudentTickets(),
    enabled: Boolean(user?.userId),
    staleTime: 20_000,
  });

  const threadQuery = useQuery({
    queryKey: ['rms-ticket-thread', selectedTicket?.id],
    queryFn: () => grievancesService.getTicketThread(selectedTicket!.id),
    enabled: Boolean(selectedTicket?.id),
  });

  const tickets = useMemo(() => ticketsQuery.data ?? [], [ticketsQuery.data]);

  const filteredTickets = useMemo(() => {
    if (filterTab === 'ALL') return tickets;
    return tickets.filter((t) => {
      const s = String(t.status || '').toUpperCase();
      if (filterTab === 'OPEN') return s === 'OPEN' || s === 'IN_REVIEW' || s === 'AWAITING_USER' || s === 'REOPENED';
      if (filterTab === 'FORWARDED') return s === 'FORWARDED';
      if (filterTab === 'RESOLVED') return s === 'RESOLVED' || s === 'CLOSED';
      return true;
    });
  }, [filterTab, tickets]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['rms-grievances'] });
    if (selectedTicket?.id) {
      void queryClient.invalidateQueries({ queryKey: ['rms-ticket-thread', selectedTicket.id] });
    }
  };

  const createMutation = useMutation({
    mutationFn: grievancesService.createStudentTicket,
    onSuccess: (created) => {
      void haptics.success();
      invalidateAll();
      setIsRaiseModalOpen(false);
      setSubject('');
      setDescription('');
      setCategory('ACADEMICS');
      setPriority('NORMAL');
      setIsAnonymous(false);
      showSuccessToast(`Grievance ${created.ticket_number} submitted`);
      if (created.homeroom_teacher_id && !created.is_anonymous) {
        void dispatchPushNotification({
          institutionId: user?.tenantId,
          targetRoles: ['TEACHER'],
          targetUserIds: [created.homeroom_teacher_id],
          title: 'New Student Grievance',
          body: `${created.ticket_number}: ${created.subject}`,
          category: 'circular',
          route: '/(teacher)/grievances',
        });
      }
    },
    onError: (err: unknown) => {
      void haptics.error();
      showAppAlert('Submit Failed', err instanceof Error ? err.message : 'Unable to submit grievance.');
    },
  });

  const replyMutation = useMutation({
    mutationFn: (vars: { ticketId: string; body: string; markResolved?: boolean }) =>
      grievancesService.replyToTicket(vars.ticketId, {
        body: vars.body,
        ...(vars.markResolved ? { status: 'RESOLVED' } : {}),
      }),
    onSuccess: (updated, vars) => {
      void haptics.success();
      setReplyText('');
      setSelectedTicket(updated);
      invalidateAll();
      showSuccessToast(vars.markResolved ? 'Solved & reply sent' : 'Reply sent');
      if (isTeacher && updated.reporter_id && !updated.is_anonymous) {
        void dispatchPushNotification({
          institutionId: user?.tenantId,
          targetRoles: ['STUDENT'],
          targetUserIds: [updated.reporter_id],
          title: vars.markResolved ? 'Grievance Solved' : 'Grievance Reply',
          body: `${updated.ticket_number}: ${vars.body}`,
          category: 'circular',
          route: '/(student)/grievances',
        });
      }
    },
    onError: (err: unknown) => {
      void haptics.error();
      showAppAlert('Reply Failed', err instanceof Error ? err.message : 'Could not send reply.');
    },
  });

  const forwardMutation = useMutation({
    mutationFn: (vars: { ticketId: string; note?: string }) =>
      grievancesService.forwardTicket(vars.ticketId, vars.note),
    onSuccess: (updated) => {
      void haptics.success();
      setReplyText('');
      setSelectedTicket(updated);
      invalidateAll();
      showSuccessToast(`Forwarded to ${formatDepartmentLabel(updated.assigned_department_role)}`);
      if (updated.reporter_id && !updated.is_anonymous) {
        void dispatchPushNotification({
          institutionId: user?.tenantId,
          targetRoles: ['STUDENT'],
          targetUserIds: [updated.reporter_id],
          title: 'Grievance Forwarded',
          body: `${updated.ticket_number} forwarded to ${formatDepartmentLabel(updated.assigned_department_role)}.`,
          category: 'circular',
          route: '/(student)/grievances',
        });
      }
    },
    onError: (err: unknown) => {
      void haptics.error();
      showAppAlert('Forward Failed', err instanceof Error ? err.message : 'Could not forward ticket.');
    },
  });

  const statusMutation = useMutation({
    mutationFn: (vars: { ticketId: string; status: 'RESOLVED' | 'IN_REVIEW' }) =>
      grievancesService.updateTicketStatus(vars.ticketId, vars.status),
    onSuccess: (updated) => {
      void haptics.success();
      setSelectedTicket(updated);
      invalidateAll();
      showSuccessToast(`Status updated to ${updated.status}`);
    },
    onError: (err: unknown) => {
      void haptics.error();
      showAppAlert('Update Failed', err instanceof Error ? err.message : 'Could not update status.');
    },
  });

  const rateMutation = useMutation({
    mutationFn: (vars: { ticketId: string; rating: number }) =>
      grievancesService.rateTicket(vars.ticketId, vars.rating),
    onSuccess: (updated) => {
      void haptics.success();
      setSelectedTicket(updated);
      invalidateAll();
      showSuccessToast('Thank you for rating the resolution');
    },
    onError: (err: unknown) => {
      void haptics.error();
      showAppAlert('Rating Failed', err instanceof Error ? err.message : 'Could not save rating.');
    },
  });

  const handleCreateSubmit = () => {
    const cleanSubject = subject.trim();
    const cleanDesc = description.trim();
    if (!cleanSubject || !cleanDesc) {
      showAppAlert('Required Fields', 'Please enter both a subject and details for your grievance.');
      return;
    }
    createMutation.mutate({
      subject: cleanSubject,
      description: cleanDesc,
      category,
      priority,
      is_anonymous: isAnonymous,
    });
  };

  const activeTicket = threadQuery.data?.ticket ?? selectedTicket;
  const threadMessages: GrievanceMessage[] = useMemo(
    () => threadQuery.data?.messages ?? selectedTicket?.messages ?? [],
    [selectedTicket?.messages, threadQuery.data?.messages]
  );

  const statusBarHeight =
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? insets.top) : insets.top;
  const headerTopPadding = Math.max(statusBarHeight, insets.top) + 10;

  return (
    <View style={styles.screen}>
      <BrandScreenBackground role={role} />

      {/* Header */}
      <View style={[styles.headerContainer, { paddingTop: headerTopPadding }]}>
        <AnimatedPressable
          onPress={() => {
            void haptics.selection();
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace(isTeacher ? '/(teacher)/(tabs)/home' : '/(student)/(tabs)/home');
            }
          }}
          style={styles.backButton}
        >
          <ArrowLeft size={20} color="#0F172A" strokeWidth={2.4} />
        </AnimatedPressable>

        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Grievances & RMS</Text>
          <Text style={styles.headerSubtitle}>
            {isTeacher
              ? 'Homeroom student grievances & escalations'
              : 'Raise issues & track resolution history'}
          </Text>
        </View>

        {!isTeacher && (
          <AnimatedPressable
            onPress={() => {
              void haptics.selection();
              setIsRaiseModalOpen(true);
            }}
            style={[styles.addBtn, { backgroundColor: accentColor }]}
          >
            <Plus size={16} color="#FFFFFF" strokeWidth={2.6} />
            <Text style={styles.addBtnText}>Raise</Text>
          </AnimatedPressable>
        )}

        <AnimatedPressable
          onPress={() => {
            void haptics.impact('light');
            void ticketsQuery.refetch();
          }}
          style={styles.refreshButton}
        >
          {ticketsQuery.isRefetching ? (
            <ActivityIndicator size="small" color={accentColor} />
          ) : (
            <RotateCcw size={18} color={accentColor} strokeWidth={2.2} />
          )}
        </AnimatedPressable>
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterRow}>
        {(['ALL', 'OPEN', 'FORWARDED', 'RESOLVED'] as FilterTab[]).map((tab) => {
          const active = filterTab === tab;
          const label =
            tab === 'ALL'
              ? 'All'
              : tab === 'OPEN'
                ? 'Active'
                : tab === 'FORWARDED'
                  ? 'Forwarded'
                  : 'Solved';
          return (
            <Pressable
              key={tab}
              onPress={() => {
                void haptics.selection();
                setFilterTab(tab);
              }}
              style={[
                styles.filterChip,
                active && { backgroundColor: accentColor, borderColor: accentColor },
              ]}
            >
              <Text style={[styles.filterChipText, active && { color: '#FFFFFF' }]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Tickets List */}
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 36, 48) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={ticketsQuery.isRefetching}
            onRefresh={() => void ticketsQuery.refetch()}
            tintColor={accentColor}
            colors={[accentColor]}
          />
        }
      >
        {ticketsQuery.isError ? (
          <QueryErrorBanner
            message="Could not load grievances. Pull down to retry."
            onRetry={() => void ticketsQuery.refetch()}
          />
        ) : null}

        {ticketsQuery.isLoading ? (
          <SkeletonList count={4} />
        ) : filteredTickets.length === 0 ? (
          <View style={styles.emptyCard}>
            <MessageSquare size={28} color="#94A3B8" strokeWidth={2} />
            <Text style={styles.emptyTitle}>No Grievances Found</Text>
            <Text style={styles.emptySub}>
              {isTeacher
                ? 'No student grievances are assigned to your homeroom in this filter.'
                : 'Tap Raise above whenever you need help with academics, fees, transport, or campus facilities.'}
            </Text>
          </View>
        ) : (
          filteredTickets.map((ticket) => {
            const st = getStatusStyle(ticket.status);
            const nonSystemReplies = (ticket.messages ?? []).filter(
              (m) => m.sender_role !== 'SYSTEM' && m.sender_role !== 'STUDENT'
            );
            const latestReply = nonSystemReplies[nonSystemReplies.length - 1];

            return (
              <AnimatedPressable
                key={ticket.id}
                onPress={() => {
                  void haptics.selection();
                  setReplyText('');
                  setSelectedTicket(ticket);
                }}
                style={styles.ticketCard}
              >
                <View style={styles.ticketTopRow}>
                  <Text style={styles.ticketNumber}>{ticket.ticket_number}</Text>
                  <View style={styles.categoryPill}>
                    <Text style={styles.categoryPillText}>{ticket.category}</Text>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: st.bg, borderColor: st.border },
                    ]}
                  >
                    <Text style={[styles.statusBadgeText, { color: st.text }]}>
                      {st.label}
                    </Text>
                  </View>
                </View>

                <Text style={styles.ticketSubject} numberOfLines={2}>
                  {ticket.subject}
                </Text>

                {isTeacher && ticket.reporter_name ? (
                  <Text style={styles.reporterLine}>
                    Student: {ticket.reporter_name}
                    {ticket.reporter_code ? ` (${ticket.reporter_code})` : ''}
                  </Text>
                ) : null}

                {latestReply ? (
                  <View style={[styles.replyPreviewBox, { backgroundColor: roleAccent.soft }]}>
                    <Text style={[styles.replyPreviewAuthor, { color: accentColor }]}>
                      Reply from {latestReply.sender_name || 'Staff'}:
                    </Text>
                    <Text style={styles.replyPreviewBody} numberOfLines={2}>
                      {latestReply.body}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.ticketDescPreview} numberOfLines={2}>
                    {ticket.description}
                  </Text>
                )}

                <View style={styles.ticketFooter}>
                  <Text style={styles.deptText}>
                    Routed: {formatDepartmentLabel(ticket.assigned_department_role)}
                  </Text>
                  <View style={styles.timeRow}>
                    <Clock size={12} color="#94A3B8" />
                    <Text style={styles.timeText}>
                      {formatDateTimeShort(ticket.updated_at || ticket.created_at)}
                    </Text>
                  </View>
                </View>
              </AnimatedPressable>
            );
          })
        )}
      </ScrollView>

      {/* Student Raise Grievance Modal */}
      {isRaiseModalOpen && !isTeacher && (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setIsRaiseModalOpen(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.modalOverlay}
          >
            <View
              style={[
                styles.modalSheet,
                { paddingBottom: Math.max(insets.bottom + 14, 22) },
              ]}
            >
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Raise a Grievance</Text>
                <Pressable onPress={() => setIsRaiseModalOpen(false)} hitSlop={8}>
                  <X size={20} color="#64748B" />
                </Pressable>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                style={{ maxHeight: 460 }}
              >
                <View style={{ gap: 12 }}>
                  <View>
                    <Text style={styles.inputLabel}>Category</Text>
                    <View style={styles.chipsWrap}>
                      {CATEGORIES.map((cat) => {
                        const active = category === cat;
                        return (
                          <Pressable
                            key={cat}
                            onPress={() => setCategory(cat)}
                            style={[
                              styles.selectChip,
                              active && {
                                backgroundColor: roleAccent.soft,
                                borderColor: accentColor,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.selectChipText,
                                active && { color: accentColor, fontWeight: '800' },
                              ]}
                            >
                              {cat}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View>
                    <Text style={styles.inputLabel}>Priority</Text>
                    <View style={styles.chipsWrap}>
                      {PRIORITIES.map((p) => {
                        const active = priority === p;
                        return (
                          <Pressable
                            key={p}
                            onPress={() => setPriority(p)}
                            style={[
                              styles.selectChip,
                              active && {
                                backgroundColor: roleAccent.soft,
                                borderColor: accentColor,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.selectChipText,
                                active && { color: accentColor, fontWeight: '800' },
                              ]}
                            >
                              {p}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View>
                    <Text style={styles.inputLabel}>Subject *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Brief title of your issue"
                      placeholderTextColor="#94A3B8"
                      value={subject}
                      onChangeText={setSubject}
                    />
                  </View>

                  <View>
                    <Text style={styles.inputLabel}>Details *</Text>
                    <TextInput
                      style={[styles.input, { height: 96, textAlignVertical: 'top' }]}
                      multiline
                      placeholder="Describe the issue clearly..."
                      placeholderTextColor="#94A3B8"
                      value={description}
                      onChangeText={setDescription}
                    />
                  </View>

                  <View style={styles.anonRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.anonTitle}>Submit Anonymously</Text>
                      <Text style={styles.anonSub}>
                        Hides your name and routes directly to Principal / Admin
                      </Text>
                    </View>
                    <Switch
                      value={isAnonymous}
                      onValueChange={setIsAnonymous}
                      trackColor={{ false: '#CBD5E1', true: accentColor }}
                    />
                  </View>
                </View>
              </ScrollView>

              <AnimatedPressable
                onPress={handleCreateSubmit}
                disabled={createMutation.isPending}
                style={[styles.submitBtn, { backgroundColor: accentColor }]}
              >
                {createMutation.isPending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Send size={16} color="#FFFFFF" strokeWidth={2.3} />
                    <Text style={styles.submitBtnText}>Submit Grievance</Text>
                  </>
                )}
              </AnimatedPressable>
            </View>
          </KeyboardAvoidingView>
          <AppDialogPortalHost />
        </Modal>
      )}

      {/* Ticket Detail, History, Reply, Forward & Solve Modal */}
      {Boolean(selectedTicket) && activeTicket && (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setSelectedTicket(null)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.modalOverlay}
          >
            <View
              style={[
                styles.modalSheet,
                { paddingBottom: Math.max(insets.bottom + 14, 22) },
              ]}
            >
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTicketNo}>
                    {activeTicket.ticket_number} • {activeTicket.category}
                  </Text>
                  <Text style={styles.modalTitle} numberOfLines={2}>
                    {activeTicket.subject}
                  </Text>
                </View>
                <Pressable onPress={() => setSelectedTicket(null)} hitSlop={8}>
                  <X size={20} color="#64748B" />
                </Pressable>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                style={{ maxHeight: 380 }}
              >
                <View style={{ gap: 12 }}>
                  <View style={styles.metaBanner}>
                    <Text style={styles.metaBannerText}>
                      Status: {getStatusStyle(activeTicket.status).label} • Dept:{' '}
                      {formatDepartmentLabel(activeTicket.assigned_department_role)}
                    </Text>
                    {isTeacher && activeTicket.reporter_name ? (
                      <Text style={styles.metaBannerSub}>
                        Raised by {activeTicket.reporter_name}
                        {activeTicket.reporter_code ? ` (${activeTicket.reporter_code})` : ''}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.descBox}>
                    <Text style={styles.descText}>{activeTicket.description}</Text>
                  </View>

                  {/* RMS History & Replies */}
                  <Text style={styles.historyHeading}>RMS History & Replies</Text>
                  {threadQuery.isLoading ? (
                    <ActivityIndicator size="small" color={accentColor} />
                  ) : threadMessages.length === 0 ? (
                    <Text style={styles.noHistoryText}>No updates logged yet.</Text>
                  ) : (
                    threadMessages.map((msg) => {
                      const isSystem = msg.sender_role === 'SYSTEM';
                      return (
                        <View
                          key={msg.id}
                          style={[
                            styles.msgCard,
                            isSystem ? styles.msgCardSystem : styles.msgCardUser,
                          ]}
                        >
                          <View style={styles.msgHeader}>
                            <Text style={styles.msgSender}>
                              {msg.sender_name || msg.sender_role}
                            </Text>
                            <Text style={styles.msgTime}>
                              {formatDateTimeShort(msg.created_at)}
                            </Text>
                          </View>
                          <Text style={styles.msgBody}>{msg.body}</Text>
                        </View>
                      );
                    })
                  )}

                  {/* Student 1-5 Star Resolution Rating */}
                  {!isTeacher &&
                    activeTicket.status === 'RESOLVED' &&
                    !activeTicket.rating && (
                      <View style={styles.rateCard}>
                        <Text style={styles.rateTitle}>Rate Resolution</Text>
                        <View style={styles.starsRow}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Pressable key={n} onPress={() => setRatingValue(n)} hitSlop={6}>
                              <Star
                                size={24}
                                color="#F59E0B"
                                fill={n <= ratingValue ? '#F59E0B' : 'transparent'}
                              />
                            </Pressable>
                          ))}
                        </View>
                        <Pressable
                          onPress={() =>
                            rateMutation.mutate({
                              ticketId: activeTicket.id,
                              rating: ratingValue,
                            })
                          }
                          disabled={rateMutation.isPending}
                          style={[styles.rateBtn, { backgroundColor: accentColor }]}
                        >
                          <Text style={styles.rateBtnText}>Submit Rating & Close</Text>
                        </Pressable>
                      </View>
                    )}
                </View>
              </ScrollView>

              {/* Reply & Teacher Actions */}
              {activeTicket.status !== 'CLOSED' && (
                <View style={styles.actionsFooter}>
                  <TextInput
                    style={styles.replyInput}
                    placeholder={
                      isTeacher
                        ? 'Write your reply or resolution note...'
                        : 'Add a follow-up comment...'
                    }
                    placeholderTextColor="#94A3B8"
                    value={replyText}
                    onChangeText={setReplyText}
                  />

                  <View style={styles.actionButtonsRow}>
                    <AnimatedPressable
                      onPress={() => {
                        const clean = replyText.trim();
                        if (!clean) {
                          showAppAlert('Message Required', 'Please enter a reply first.');
                          return;
                        }
                        replyMutation.mutate({ ticketId: activeTicket.id, body: clean });
                      }}
                      disabled={replyMutation.isPending}
                      style={[styles.smallBtn, { backgroundColor: accentColor }]}
                    >
                      <Send size={14} color="#FFFFFF" />
                      <Text style={styles.smallBtnText}>Reply</Text>
                    </AnimatedPressable>

                    {isTeacher && (
                      <>
                        <AnimatedPressable
                          onPress={() => {
                            const clean = replyText.trim();
                            if (clean) {
                              replyMutation.mutate({
                                ticketId: activeTicket.id,
                                body: clean,
                                markResolved: true,
                              });
                            } else {
                              statusMutation.mutate({
                                ticketId: activeTicket.id,
                                status: 'RESOLVED',
                              });
                            }
                          }}
                          disabled={replyMutation.isPending || statusMutation.isPending}
                          style={[styles.smallBtn, { backgroundColor: '#059669' }]}
                        >
                          <CheckCircle2 size={14} color="#FFFFFF" />
                          <Text style={styles.smallBtnText}>Solve</Text>
                        </AnimatedPressable>

                        <AnimatedPressable
                          onPress={() =>
                            forwardMutation.mutate({
                              ticketId: activeTicket.id,
                              note: replyText.trim() || undefined,
                            })
                          }
                          disabled={forwardMutation.isPending}
                          style={[styles.smallBtn, { backgroundColor: '#7C3AED' }]}
                        >
                          <Forward size={14} color="#FFFFFF" />
                          <Text style={styles.smallBtnText}>Forward</Text>
                        </AnimatedPressable>
                      </>
                    )}
                  </View>
                </View>
              )}
            </View>
          </KeyboardAvoidingView>
          <AppDialogPortalHost />
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F8FAFC' },
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 12,
    gap: 10,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerTitle: { fontSize: 18.5, fontWeight: '800', color: '#0F172A' },
  headerSubtitle: { fontSize: 12, color: '#64748B', fontWeight: '500', marginTop: 1 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
  },
  addBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterChipText: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
  scrollContent: { paddingHorizontal: 16, gap: 12 },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 19 },
  ticketCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  ticketTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  ticketNumber: { fontSize: 12, fontWeight: '800', color: '#475569' },
  categoryPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  categoryPillText: { fontSize: 10.5, fontWeight: '700', color: '#334155' },
  statusBadge: {
    marginLeft: 'auto',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusBadgeText: { fontSize: 10.5, fontWeight: '800' },
  ticketSubject: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  reporterLine: { fontSize: 12.5, fontWeight: '600', color: '#475569' },
  ticketDescPreview: { fontSize: 13, color: '#64748B', lineHeight: 18 },
  replyPreviewBox: { borderRadius: 10, padding: 10, gap: 2 },
  replyPreviewAuthor: { fontSize: 11.5, fontWeight: '800' },
  replyPreviewBody: { fontSize: 12.5, color: '#1E293B', lineHeight: 17 },
  ticketFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  deptText: { fontSize: 11.5, fontWeight: '600', color: '#64748B' },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  timeText: { fontSize: 11, color: '#94A3B8', fontWeight: '500' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  modalTicketNo: { fontSize: 11.5, fontWeight: '800', color: '#64748B', marginBottom: 2 },
  modalTitle: { fontSize: 17.5, fontWeight: '800', color: '#0F172A' },
  inputLabel: { fontSize: 12.5, fontWeight: '700', color: '#334155', marginBottom: 6 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  selectChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  selectChipText: { fontSize: 11.5, fontWeight: '600', color: '#475569' },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  anonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  anonTitle: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  anonSub: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  metaBanner: {
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 10,
    gap: 2,
  },
  metaBannerText: { fontSize: 12.5, fontWeight: '700', color: '#1E293B' },
  metaBannerSub: { fontSize: 12, color: '#475569' },
  descBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  descText: { fontSize: 13.5, color: '#0F172A', lineHeight: 19 },
  historyHeading: { fontSize: 12, fontWeight: '800', color: '#64748B', textTransform: 'uppercase' },
  noHistoryText: { fontSize: 12.5, color: '#94A3B8' },
  msgCard: { borderRadius: 12, padding: 10, gap: 4 },
  msgCardSystem: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  msgCardUser: { backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE' },
  msgHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  msgSender: { fontSize: 11.5, fontWeight: '800', color: '#1E293B' },
  msgTime: { fontSize: 10.5, color: '#64748B' },
  msgBody: { fontSize: 13, color: '#0F172A', lineHeight: 18 },
  rateCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    gap: 8,
  },
  rateTitle: { fontSize: 13.5, fontWeight: '800', color: '#92400E' },
  starsRow: { flexDirection: 'row', gap: 10 },
  rateBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10 },
  rateBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  actionsFooter: { gap: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  replyInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
  },
  actionButtonsRow: { flexDirection: 'row', gap: 8 },
  smallBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 11,
    borderRadius: 11,
  },
  smallBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});
