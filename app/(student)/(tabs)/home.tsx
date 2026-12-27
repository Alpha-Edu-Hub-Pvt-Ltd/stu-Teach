import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Svg, { Path } from 'react-native-svg';
import {
  ArrowRight,
  Award,
  Bell,
  Bus,
  Calendar,
  ClipboardCheck,
  ClipboardList,
  DoorOpen,
  FileText,
  FolderOpen,
  GraduationCap,
  IndianRupee,
  Megaphone,
  Sparkles,
  User,
} from 'lucide-react-native';
import { studentService } from '@/services/auth';
import { transportService } from '@/services/transport';
import { supabaseDataService } from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { showAppAlert } from '@/store/dialogStore';
import { PasswordNoticeModal } from '@/components/ui/PasswordNoticeModal';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import {
  type InstitutionBrandPayload,
  useSyncInstitutionBrand,
} from '@/components/ui/BrandTheme';
import { InlineRingLoader } from '@/components/ui/InlineRingLoader';
import { haptics } from '@/utils/haptics';
import { countUnreadNotices, getLastSeenNoticeAt } from '@/utils/noticeReadState';
import { getNoticeCategoryTheme } from '@/utils/noticeTheme';

interface SpotlightBanner {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  chips: string[];
  accentColor: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  bgGradient: [string, string];
  iconType: 'exam' | 'event' | 'fees';
}

function getBannerTheme(category: string): Pick<
  SpotlightBanner,
  'accentColor' | 'badgeBg' | 'badgeBorder' | 'bgGradient' | 'iconType'
> {
  const lower = category.toLowerCase();
  if (lower.includes('fee')) {
    return {
      accentColor: '#059669',
      badgeBg: '#D1FAE5',
      badgeBorder: '#A7F3D0',
      bgGradient: ['#ECFDF5', '#FFFFFF'],
      iconType: 'fees',
    };
  }
  if (lower.includes('event') || lower.includes('activit')) {
    return {
      accentColor: '#7C3AED',
      badgeBg: '#EDE9FE',
      badgeBorder: '#DDD6FE',
      bgGradient: ['#F5F3FF', '#FFFFFF'],
      iconType: 'event',
    };
  }
  return {
    accentColor: '#0066FF',
    badgeBg: '#EFF6FF',
    badgeBorder: '#DBEAFE',
    bgGradient: ['#F0F7FF', '#FFFFFF'],
    iconType: 'exam',
  };
}

interface QuickActionItem {
  key: string;
  label: string;
  badge?: number;
  icon: React.ReactNode;
  target: 'academic' | 'examination' | 'profile' | 'notices' | 'attendance' | 'fees' | 'leave' | 'calendar' | 'grievances' | 'bus';
}

function formatFeeStatus(status?: string): string {
  if (!status) return '—';
  return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
}

export default function StudentHomeScreen() {
  const user = useAuthStore((s) => s.user);
  const hasDismissedPasswordReminder = useAuthStore(
    (s) => s.hasDismissedPasswordReminder
  );
  const dismissPasswordReminder = useAuthStore(
    (s) => s.dismissPasswordReminder
  );
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const noticesYRef = useRef<number>(0);
  const showPasswordNotice =
    Boolean(user?.mustChangePassword) && !hasDismissedPasswordReminder;

  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const { width: windowWidth } = useWindowDimensions();
  const cardContainerWidth = Math.min(windowWidth - 32, 600 - 32);

  // Generous, robust status bar clearance
  const statusBarHeight =
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? insets.top) : insets.top;
  const headerTopPadding = Math.max(statusBarHeight, insets.top) + 12;

  const studentTransportQuery = useQuery({
    queryKey: ['student-transport', user?.userId, user?.tenantId],
    queryFn: () => transportService.getStudentTransport(),
    enabled: Boolean(user?.userId),
    staleTime: 60_000,
  });

  const handleQuickAction = useCallback((target: QuickActionItem['target'], key?: string) => {
    void haptics.selection();
    if (key === 'bus' || target === 'bus') {
      if (
        !studentTransportQuery.isLoading &&
        studentTransportQuery.data &&
        !studentTransportQuery.data.assigned
      ) {
        showAppAlert(
          'No Bus Assigned',
          'No school bus has been assigned to your account yet.'
        );
        return;
      }
      router.push('/(student)/bus' as never);
      return;
    }
    if (key === 'attendance' || target === 'attendance') {
      router.push('/(student)/attendance');
      return;
    }
    if (key === 'calendar' || target === 'calendar') {
      router.push('/(student)/calendar' as never);
      return;
    }
    if (key === 'grievances' || target === 'grievances') {
      router.push('/(student)/grievances' as never);
      return;
    }
    if (key === 'notices' || target === 'notices') {
      router.push('/(student)/notices');
      return;
    }
    if (key === 'fees' || target === 'fees') {
      router.push('/(student)/fees');
      return;
    }
    if (key === 'leave' || target === 'leave') {
      router.push('/(student)/leave');
      return;
    }
    if (key === 'assignments') {
      router.push({ pathname: '/(student)/(tabs)/academic', params: { tab: 'assignments' } });
      return;
    }
    if (key === 'materials') {
      router.push({ pathname: '/(student)/(tabs)/academic', params: { tab: 'materials' } });
      return;
    }
    if (key === 'timetable') {
      router.push({ pathname: '/(student)/(tabs)/academic', params: { tab: 'timetable' } });
      return;
    }
    if (['home', 'academic', 'examination', 'profile'].includes(target)) {
      router.navigate(`/(student)/(tabs)/${target}` as never);
      return;
    }
    router.push(`/(student)/${target}` as never);
  }, [studentTransportQuery.data, studentTransportQuery.isLoading]);

  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light', true);
      return () => {
        setStatusBarStyle('dark', true);
      };
    }, [])
  );

  const queryClient = useQueryClient();
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);

  const studentBundleQuery = useQuery({
    queryKey: ['student-bundle', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getStudentBundle(user!.userId, user?.tenantId),
    enabled: Boolean(user?.userId),
    staleTime: 1000 * 60 * 30,
  });

  const profileQuery = useQuery({
    queryKey: ['student-profile', user?.userId],
    queryFn: () => studentService.getProfile(user!.userId),
    enabled:
      Boolean(user?.userId) &&
      !studentBundleQuery.isLoading &&
      !studentBundleQuery.data?.student,
    staleTime: 1000 * 60 * 30,
  });

  const student =
    profileQuery.data ??
    (studentBundleQuery.data?.student as typeof profileQuery.data);
  const resolvedInstitutionId = student?.institution_id || user?.tenantId || '';

  const institutionNicknameQuery = useQuery({
    queryKey: ['institution-app-display-name', resolvedInstitutionId],
    queryFn: () =>
      supabaseDataService.getInstitutionAppDisplayName(resolvedInstitutionId),
    enabled:
      Boolean(resolvedInstitutionId) &&
      !studentBundleQuery.isLoading &&
      !studentBundleQuery.data?.institution?.app_display_name,
    staleTime: 1000 * 60 * 60 * 6,
  });

  const attendanceQuery = useQuery({
    queryKey: ['student-attendance', student?.student_code, student?.institution_id || user?.tenantId],
    queryFn: () =>
      studentService.getAttendance(),
    enabled:
      Boolean(student?.student_code) &&
      !studentBundleQuery.isLoading &&
      !studentBundleQuery.data?.attendance,
    staleTime: 1000 * 60 * 15,
  });

  const noticesQuery = useQuery({
    queryKey: ['campus-notices', user?.tenantId, 'STUDENT'],
    queryFn: () => studentService.getNotices(),
    enabled:
      Boolean(user?.userId) &&
      !studentBundleQuery.isLoading &&
      studentBundleQuery.data?.notices === undefined,
    staleTime: 1000 * 60 * 10,
  });

  const [lastSeenNoticeAt, setLastSeenNoticeAt] = useState<number | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void getLastSeenNoticeAt(user?.userId).then((ts) => {
        if (active) setLastSeenNoticeAt(ts);
      });
      return () => {
        active = false;
      };
    }, [user?.userId])
  );

  const isRefreshing =
    isManualRefreshing ||
    profileQuery.isRefetching ||
    studentBundleQuery.isRefetching ||
    noticesQuery.isRefetching ||
    attendanceQuery.isRefetching ||
    institutionNicknameQuery.isRefetching;

  const onRefresh = async () => {
    if (!user?.userId) return;
    setIsManualRefreshing(true);
    try {
      const freshBundle = await queryClient.fetchQuery({
        queryKey: ['student-bundle', user.userId, user?.tenantId],
        queryFn: () =>
          supabaseDataService.getStudentBundle(user.userId, user?.tenantId, {
            forceRefresh: true,
          }),
        staleTime: 0,
      });
      if (!freshBundle?.student) void profileQuery.refetch();
      if (!freshBundle?.attendance) void attendanceQuery.refetch();
      void queryClient.invalidateQueries({ queryKey: ['student-fee-overview'] });
      if (freshBundle?.notices === undefined) void noticesQuery.refetch();
      if (!freshBundle?.institution?.app_display_name) {
        void institutionNicknameQuery.refetch();
      }
    } finally {
      setIsManualRefreshing(false);
    }
  };

  const bundleNotices = useMemo(() => {
    const raw = studentBundleQuery.data?.notices ?? [];
    return raw.map((n) => {
      const rawPriority = String(n.priority || '').toLowerCase();
      const priority =
        rawPriority === 'high' ? 'High' : rawPriority === 'low' ? 'Low' : 'Medium';
      return {
        id: n.id,
        title: n.title,
        content: n.content,
        category: n.category || 'Academic',
        targetAudience: n.target_audience || 'all',
        priority,
        date: n.created_at ? n.created_at.split('T')[0] : '',
        createdAt: n.created_at,
        isBanner: Boolean(n.is_banner),
        bannerTitle: n.banner_title ?? null,
        bannerSubtitle: n.banner_subtitle ?? null,
        bannerTag1: n.banner_tag_1 ?? null,
        bannerTag2: n.banner_tag_2 ?? null,
        bannerTag3: n.banner_tag_3 ?? null,
      };
    });
  }, [studentBundleQuery.data?.notices]);

  const allNotices = useMemo(
    () => (bundleNotices.length > 0 ? bundleNotices : (noticesQuery.data ?? [])),
    [bundleNotices, noticesQuery.data]
  );
  const bannerNotices = useMemo(
    () => allNotices.filter((n) => Boolean(n.isBanner)),
    [allNotices]
  );
  const notices = useMemo(
    () => allNotices.filter((n) => !n.isBanner),
    [allNotices]
  );
  const unreadNoticesCount = useMemo(
    () => countUnreadNotices(notices, lastSeenNoticeAt),
    [lastSeenNoticeAt, notices]
  );

  const spotlightBanners = useMemo<SpotlightBanner[]>(() => {
    const list = bannerNotices;
    if (list.length === 0) {
      return [
        {
          id: 'empty-notice-banner',
          category: 'CAMPUS BANNERS',
          title: 'No Active Banners Yet',
          subtitle: 'Featured banners published by your institution will appear here.',
          chips: [],
          accentColor: '#0066FF',
          badgeBg: '#EFF6FF',
          badgeBorder: '#DBEAFE',
          badgeText: 'SYNCED',
          bgGradient: ['#F0F7FF', '#FFFFFF'],
          iconType: 'exam',
        },
      ];
    }

    return list.map((n) => {
      const cat = (n.category || '—').toUpperCase();
      const theme = getBannerTheme(cat);
      const chips = [n.bannerTag1, n.bannerTag2, n.bannerTag3]
        .map((t) => (typeof t === 'string' ? t.trim() : ''))
        .filter(Boolean);
      return {
        id: n.id,
        category: cat,
        title: (n.bannerTitle && n.bannerTitle.trim()) || n.title,
        subtitle: typeof n.bannerSubtitle === 'string' ? n.bannerSubtitle.trim() : '',
        chips,
        badgeText: cat.slice(0, 10),
        ...theme,
      };
    });
  }, [bannerNotices]);

  const handleBannerScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const contentOffsetX = e.nativeEvent.contentOffset.x;
    const index = Math.round(contentOffsetX / cardContainerWidth);
    if (index !== activeBannerIndex && index >= 0 && index < spotlightBanners.length) {
      setActiveBannerIndex(index);
    }
  };

  const campusName =
    studentBundleQuery.data?.institution?.app_display_name?.trim() ||
    institutionNicknameQuery.data ||
    '—';
  useSyncInstitutionBrand(
    studentBundleQuery.data?.institution as InstitutionBrandPayload | undefined,
    campusName,
    user?.tenantId
  );

  const displayName =
    student?.full_name ||
    `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() ||
    '—';
  const initialLetter = displayName !== '—' ? displayName.charAt(0).toUpperCase() : '—';

  const effectiveGrade =
    studentBundleQuery.data?.homeroom?.class_grade || student?.class_grade || '';
  const effectiveSection =
    studentBundleQuery.data?.homeroom?.section || student?.section || '';
  const classAndSection =
    effectiveGrade && effectiveSection
      ? `${effectiveGrade} - Section ${effectiveSection}`
      : effectiveGrade || '—';

  const liveAttendanceSummary = attendanceQuery.data ?? studentBundleQuery.data?.attendance;
  const attendanceValue =
    liveAttendanceSummary && liveAttendanceSummary.totalWorkingDays > 0
      ? `${liveAttendanceSummary.attendancePercentage}%`
      : student?.attendance_percentage !== null && student?.attendance_percentage !== undefined
      ? `${student.attendance_percentage}%`
      : '—';
  const submittedIds = new Set(
    (studentBundleQuery.data?.submissions ?? []).map((s: any) => s.assignment_id)
  );
  const bundleAssignments = studentBundleQuery.data?.assignments ?? [];
  const pendingTasksCount = bundleAssignments.filter(
    (a: any) => !submittedIds.has(a.id)
  ).length;
  const rawBundleFeeStatus =
    studentBundleQuery.data?.fees?.fee_status || student?.fee_status;
  const bundlePaidAmount = Number(
    studentBundleQuery.data?.fees?.amount_paid ?? student?.fee_amount_paid ?? 0
  );
  const bundleDueAmount =
    studentBundleQuery.data?.fees?.amount_due ?? student?.fee_amount_due;
  const hasExplicitDue =
    bundleDueAmount !== undefined && bundleDueAmount !== null;
  const dueNum = hasExplicitDue ? Number(bundleDueAmount) : NaN;
  const effectiveHomeFeeStatus =
    hasExplicitDue && Number.isFinite(dueNum) && dueNum <= 0
      ? 'paid'
      : String(rawBundleFeeStatus || '').toLowerCase() === 'paid' && bundlePaidAmount <= 0
        ? 'unpaid'
        : rawBundleFeeStatus || 'unpaid';
  const feeStatusLabel = formatFeeStatus(effectiveHomeFeeStatus);

  const quickActions = useMemo<QuickActionItem[]>(
    () => [
      {
        key: 'attendance',
        label: 'Attendance',
        icon: <ClipboardCheck size={22} color="#1D6FE8" strokeWidth={2} />,
        target: 'attendance',
      },
      {
        key: 'assignments',
        label: 'Assignments',
        badge: pendingTasksCount > 0 ? pendingTasksCount : undefined,
        icon: <FileText size={22} color="#1D6FE8" strokeWidth={2} />,
        target: 'academic',
      },
      {
        key: 'examination',
        label: 'Examination',
        icon: <ClipboardList size={22} color="#1D6FE8" strokeWidth={2} />,
        target: 'examination',
      },
      {
        key: 'materials',
        label: 'Materials',
        icon: <FolderOpen size={22} color="#1D6FE8" strokeWidth={2} />,
        target: 'academic',
      },
      {
        key: 'timetable',
        label: 'Timetable',
        icon: <Calendar size={22} color="#1D6FE8" strokeWidth={2} />,
        target: 'academic',
      },
      {
        key: 'fees',
        label: 'Fees',
        icon: <IndianRupee size={22} color="#1D6FE8" strokeWidth={2} />,
        target: 'fees',
      },
      {
        key: 'notices',
        label: 'Notices',
        badge:
          unreadNoticesCount > 0 ? unreadNoticesCount : undefined,
        icon: <Megaphone size={22} color="#1D6FE8" strokeWidth={2} />,
        target: 'notices',
      },
      {
        key: 'leave',
        label: 'Leave',
        icon: <DoorOpen size={22} color="#1D6FE8" strokeWidth={2} />,
        target: 'leave',
      },
      {
        key: 'calendar',
        label: 'Calendar',
        icon: <Calendar size={22} color="#1D6FE8" strokeWidth={2} />,
        target: 'calendar',
      },
      {
        key: 'grievances',
        label: 'Grievances',
        icon: <FileText size={22} color="#1D6FE8" strokeWidth={2} />,
        target: 'grievances',
      },
      {
        key: 'bus',
        label: 'Bus',
        icon: <Bus size={22} color="#1D6FE8" strokeWidth={2} />,
        target: 'bus',
      },
      {
        key: 'profile',
        label: 'Profile',
        icon: <User size={22} color="#1D6FE8" strokeWidth={2} />,
        target: 'profile',
      },
    ],
    [pendingTasksCount, unreadNoticesCount]
  );

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />
        }
      >
        {/* Full-bleed Sky-Blue Header with explicitly styled bottom curve and side padding */}
        <LinearGradient
          colors={['#1872F6', '#227BF6', '#1A6DE8']}
          start={{ x: 0.2, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={[
            styles.headerGradient,
            {
              paddingTop: headerTopPadding,
            },
          ]}
        >
          <View style={styles.headerInner}>
            {/* Top Row: Campus Name & Action Icons */}
            <View style={styles.topRow}>
              <View style={styles.titleColumn}>
                <Text numberOfLines={1} style={styles.campusTitle}>
                  {campusName}
                </Text>
                <Text style={styles.campusSubtitle}>
                  CAMPUS PORTAL
                </Text>
              </View>

              <View style={styles.actionButtonsRow}>
                <AnimatedPressable
                  onPress={() => handleQuickAction('notices')}
                  scaleTo={0.88}
                  haptic="selection"
                  style={styles.bellButton}
                  accessibilityLabel="View notices"
                >
                  <Bell size={19} color="#FFFFFF" strokeWidth={2.2} />
                  {unreadNoticesCount > 0 && <View style={styles.bellUnreadDot} />}
                </AnimatedPressable>

                <AnimatedPressable
                  onPress={() => handleQuickAction('profile')}
                  scaleTo={0.88}
                  haptic="selection"
                  style={styles.avatarButton}
                  accessibilityLabel="Open profile"
                >
                  <Text style={styles.avatarText}>
                    {initialLetter}
                  </Text>
                </AnimatedPressable>
              </View>
            </View>

            {/* Student Name, Class & Section with Yellow Curve */}
            <View style={styles.taglineSection}>
              <Text numberOfLines={1} style={styles.taglineText}>
                {displayName}
              </Text>
              <View style={styles.taglineSecondLine}>
                <Text numberOfLines={1} style={styles.taglineText}>
                  {classAndSection}
                </Text>
                {/* Yellow hand-drawn curve underline directly under class and section */}
                <Svg width={96} height={10} viewBox="0 0 96 10" style={styles.yellowCurve}>
                  <Path
                    d="M 2 2 Q 48 8 94 3"
                    stroke="#FBBF24"
                    strokeWidth={2.8}
                    strokeLinecap="round"
                    fill="none"
                  />
                </Svg>
              </View>
            </View>
          </View>
        </LinearGradient>

        {/* Floating White Stats Capsule (Half on Header, Half on Body) */}
        <View style={styles.cardContainer}>
          <View style={styles.statsCard}>
            <View style={styles.statColumn}>
              {profileQuery.isLoading || studentBundleQuery.isLoading ? (
                <InlineRingLoader size={18} color="#0066FF" />
              ) : (
                <Text style={styles.statValue}>
                  {attendanceValue}
                </Text>
              )}
              <Text style={styles.statLabel}>
                Attendance
              </Text>
            </View>

            <View style={styles.statDivider} />

            <View style={styles.statColumn}>
              {studentBundleQuery.isLoading && !studentBundleQuery.data ? (
                <InlineRingLoader size={18} color="#0066FF" />
              ) : (
                <Text style={styles.statValue}>
                  {pendingTasksCount}
                </Text>
              )}
              <Text style={styles.statLabel}>
                Pending tasks
              </Text>
            </View>

            <View style={styles.statDivider} />

            <View style={styles.statColumn}>
              {(profileQuery.isLoading || studentBundleQuery.isLoading) && !student ? (
                <InlineRingLoader size={18} color="#0066FF" />
              ) : (
                <Text
                  style={[
                    styles.statValue,
                    feeStatusLabel === 'Paid' && styles.statValuePaid,
                  ]}
                >
                  {feeStatusLabel}
                </Text>
              )}
              <Text style={styles.statLabel}>
                Fee Status
              </Text>
            </View>
          </View>

          {/* Admin Spotlight Banner Carousel */}
          <View style={styles.bannerCarouselContainer}>
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              snapToInterval={cardContainerWidth}
              decelerationRate="fast"
              onScroll={handleBannerScroll}
              scrollEventThrottle={16}
              style={{ width: cardContainerWidth }}
            >
              {spotlightBanners.map((banner) => (
                <Pressable
                  key={banner.id}
                  onPress={() => handleQuickAction('notices')}
                  style={[styles.bannerSlide, { width: cardContainerWidth }]}
                >
                  <LinearGradient
                    colors={banner.bgGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.bannerCard}
                  >
                    {/* Left Column: Category, Banner Title, Short Description, Custom Spaces */}
                    <View style={styles.bannerLeftCol}>
                      <Text
                        style={[
                          styles.bannerCategory,
                          { color: banner.accentColor },
                        ]}
                      >
                        {banner.category}
                      </Text>
                      <Text numberOfLines={2} style={styles.bannerTitle}>
                        {banner.title}
                      </Text>
                      {banner.subtitle ? (
                        <Text numberOfLines={2} style={styles.bannerSubtitle}>
                          {banner.subtitle}
                        </Text>
                      ) : null}

                      {banner.chips.slice(0, 2).length > 0 && (
                        <View style={styles.bannerChipRow}>
                          {banner.chips.slice(0, 2).map((chip, idx) => (
                            <View
                              key={`${banner.id}-chip-${idx}`}
                              style={[
                                styles.bannerChip,
                                { borderColor: banner.badgeBorder, marginRight: 6 },
                              ]}
                            >
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.bannerChipText,
                                  { color: banner.accentColor },
                                ]}
                              >
                                {chip}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}

                      {banner.chips[2] ? (
                        <View
                          style={[
                            styles.bannerChipBottom,
                            { borderColor: banner.badgeBorder },
                          ]}
                        >
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.bannerChipText,
                              { color: banner.accentColor },
                            ]}
                          >
                            {banner.chips[2]}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {/* Right Column: Stylized ERP 3D Graphic */}
                    <View style={styles.bannerRightVisual}>
                      <View
                        style={[
                          styles.illustrationBubble,
                          {
                            backgroundColor: `${banner.accentColor}12`,
                            borderColor: `${banner.accentColor}25`,
                          },
                        ]}
                      >
                        <View style={styles.illustrationContent}>
                          <View
                            style={[
                              styles.illustrationIconBox,
                              { backgroundColor: banner.accentColor },
                            ]}
                          >
                            {banner.iconType === 'exam' && (
                              <GraduationCap
                                size={26}
                                color="#FFFFFF"
                                strokeWidth={2.2}
                              />
                            )}
                            {banner.iconType === 'event' && (
                              <Sparkles
                                size={26}
                                color="#FFFFFF"
                                strokeWidth={2.2}
                              />
                            )}
                            {banner.iconType === 'fees' && (
                              <Award
                                size={26}
                                color="#FFFFFF"
                                strokeWidth={2.2}
                              />
                            )}
                          </View>
                          <View
                            style={[
                              styles.illustrationSubBadge,
                              {
                                backgroundColor: banner.badgeBg,
                                borderColor: banner.badgeBorder,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.illustrationBadgeText,
                                { color: banner.accentColor },
                              ]}
                            >
                              {banner.badgeText}
                            </Text>
                          </View>
                        </View>
                      </View>
                    </View>
                  </LinearGradient>
                </Pressable>
              ))}
            </ScrollView>

            {/* Carousel Pagination Dots */}
            <View style={styles.bannerPaginationRow}>
              {spotlightBanners.map((banner, i) => (
                <View
                  key={banner.id}
                  style={[
                    styles.bannerDot,
                    activeBannerIndex === i && [
                      styles.bannerDotActive,
                      { backgroundColor: banner.accentColor },
                    ],
                  ]}
                />
              ))}
            </View>
          </View>

          {/* 3x3 Quick Action Grid */}
          <View style={styles.gridContainer}>
            {quickActions.map((item) => (
              <AnimatedPressable
                key={item.key}
                onPress={() => handleQuickAction(item.target, item.key)}
                scaleTo={0.93}
                haptic="selection"
                style={styles.gridItem}
              >
                {item.badge !== undefined && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>
                      {item.badge}
                    </Text>
                  </View>
                )}

                <View style={styles.gridIconBox}>
                  {item.icon}
                </View>
                <Text numberOfLines={1} style={styles.gridLabel}>
                  {item.label}
                </Text>
              </AnimatedPressable>
            ))}
          </View>

          {/* Campus Notices Section */}
          <View
            style={styles.noticesSection}
            onLayout={(e) => {
              noticesYRef.current = e.nativeEvent.layout.y;
            }}
          >
            <View style={styles.noticesHeader}>
              <Text style={styles.noticesTitle}>
                Recent Notices
              </Text>
              <Pressable
                onPress={() => {
                  void haptics.selection();
                  router.push('/(student)/notices');
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <Text style={{ fontSize: 13, fontWeight: '600', color: '#0066FF' }}>
                  View All ({notices.length})
                </Text>
                <ArrowRight size={14} color="#0066FF" strokeWidth={2.4} />
              </Pressable>
            </View>

            {noticesQuery.isLoading ? (
              <ActivityIndicator color="#0066FF" style={{ marginVertical: 16 }} />
            ) : notices.length === 0 ? (
              <View style={styles.emptyNoticeBox}>
                <Text style={styles.emptyNoticeText}>
                  No campus notices posted yet.
                </Text>
              </View>
            ) : (
              <View style={styles.noticesList}>
                {notices.slice(0, 5).map((notice) => {
                  const categoryTheme = getNoticeCategoryTheme(notice.category);
                  return (
                    <Pressable
                      key={notice.id}
                      style={styles.noticeCard}
                      onPress={() => {
                        void haptics.selection();
                        router.push('/(student)/notices');
                      }}
                    >
                      <View style={styles.noticeCardTop}>
                        <View
                          style={[
                            styles.noticeCategoryPill,
                            {
                              backgroundColor: categoryTheme.bg,
                              borderColor: categoryTheme.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.noticeCategory,
                              { color: categoryTheme.text },
                            ]}
                          >
                            {notice.category}
                          </Text>
                        </View>
                        <Text style={styles.noticeDate}>
                          {notice.date}
                        </Text>
                      </View>
                      <Text style={styles.noticeCardTitle}>
                        {notice.title}
                      </Text>
                      <Text style={styles.noticeContent}>
                        {notice.content}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Password Change Guidance Modal */}
      <PasswordNoticeModal
        visible={showPasswordNotice}
        onClose={dismissPasswordReminder}
        onGoToProfile={() => {
          dismissPasswordReminder();
          router.navigate('/(student)/(tabs)/profile');
        }}
        role="STUDENT"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F7FB',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 110,
  },
  headerGradient: {
    width: '100%',
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  headerInner: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleColumn: {
    flex: 1,
    paddingRight: 12,
  },
  campusTitle: {
    fontSize: 23,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  campusSubtitle: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: 'rgba(255, 255, 255, 0.8)',
    textTransform: 'uppercase',
    marginTop: 2,
  },
  actionButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bellButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellUnreadDot: {
    position: 'absolute',
    top: 7,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  avatarButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1868E8',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  taglineSection: {
    marginTop: 14,
  },
  taglineText: {
    fontSize: 17,
    fontWeight: '600',
    fontStyle: 'italic',
    color: '#FFFFFF',
  },
  taglineSecondLine: {
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  yellowCurve: {
    marginTop: 2,
  },
  cardContainer: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    paddingHorizontal: 16,
  },
  statsCard: {
    marginTop: -22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 8,
  },
  statColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  statValuePaid: {
    color: '#059669',
  },
  statLabel: {
    fontSize: 10.5,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#E2E8F0',
  },
  gridContainer: {
    marginTop: 18,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  gridItem: {
    width: '31.5%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
    paddingVertical: 16,
    paddingHorizontal: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  badge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  gridIconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#EEF4FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
    marginTop: 8,
  },
  noticesSection: {
    marginTop: 24,
  },
  noticesHeader: {
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  noticesTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  noticesBadge: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0066FF',
  },
  emptyNoticeBox: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
    padding: 16,
  },
  emptyNoticeText: {
    fontSize: 13,
    color: '#64748B',
  },
  noticesList: {
    gap: 10,
  },
  noticeCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  noticeCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  noticeCategoryPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  noticeCategory: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#0066FF',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  noticeDate: {
    fontSize: 11,
    color: '#94A3B8',
  },
  noticeCardTitle: {
    marginTop: 4,
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  noticeContent: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 18,
    color: '#475569',
  },
  bannerCarouselContainer: {
    marginTop: 14,
    alignItems: 'center',
  },
  bannerSlide: {
    paddingHorizontal: 0,
  },
  bannerCard: {
    minHeight: 162,
    flexDirection: 'row',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bannerLeftCol: {
    flex: 1,
    paddingRight: 10,
    justifyContent: 'center',
  },
  bannerCategory: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  bannerTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 21,
    marginBottom: 4,
  },
  bannerSubtitle: {
    fontSize: 12,
    lineHeight: 17,
    color: '#475569',
    marginBottom: 8,
  },
  bannerChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginBottom: 6,
  },
  bannerChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  bannerChipBottom: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  bannerChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0066FF',
  },
  bannerRightVisual: {
    width: 90,
    alignItems: 'center',
    justifyContent: 'center',
  },
  illustrationBubble: {
    width: 84,
    height: 84,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  illustrationContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  illustrationIconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 3,
  },
  illustrationSubBadge: {
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: -6,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    zIndex: 5,
  },
  illustrationBadgeText: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#0066FF',
    letterSpacing: 0.5,
  },
  bannerPaginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 10,
    marginBottom: 8,
  },
  bannerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#CBD5E1',
  },
  bannerDotActive: {
    width: 20,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#0066FF',
  },
});
