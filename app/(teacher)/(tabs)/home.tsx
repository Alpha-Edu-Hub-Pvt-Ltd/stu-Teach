import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarX2,
  Clock,
  FilePlus2,
  GraduationCap,
  Megaphone,
  Receipt,
  Sparkles,
} from 'lucide-react-native';
import { studentService, teacherService } from '@/services/auth';
import { supabaseDataService } from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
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

type TeacherRoute =
  | 'home'
  | 'academic'
  | 'evaluation'
  | 'profile'
  | 'assigned-classes'
  | 'home-class'
  | 'timetable'
  | 'assignments'
  | 'materials'
  | 'students'
  | 'leave'
  | 'salary'
  | 'enter-marks'
  | 'calendar'
  | 'grievances'
  | 'notices';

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
  iconType: 'marks' | 'event' | 'payroll';
}

function getTeacherBannerTheme(category: string): Pick<
  SpotlightBanner,
  'accentColor' | 'badgeBg' | 'badgeBorder' | 'bgGradient' | 'iconType'
> {
  const lower = category.toLowerCase();
  if (lower.includes('fee') || lower.includes('payroll')) {
    return {
      accentColor: '#D97706',
      badgeBg: '#FEF3C7',
      badgeBorder: '#FDE68A',
      bgGradient: ['#FFFBEB', '#FFFFFF'],
      iconType: 'payroll',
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
    accentColor: '#059669',
    badgeBg: '#D1FAE5',
    badgeBorder: '#A7F3D0',
    bgGradient: ['#ECFDF5', '#FFFFFF'],
    iconType: 'marks',
  };
}

interface QuickActionItem {
  key: string;
  label: string;
  badge?: number;
  icon: React.ReactNode;
  target: TeacherRoute;
}

export default function TeacherHomeScreen() {
  const user = useAuthStore((s) => s.user);
  const hasDismissedPasswordReminder = useAuthStore(
    (s) => s.hasDismissedPasswordReminder
  );
  const dismissPasswordReminder = useAuthStore(
    (s) => s.dismissPasswordReminder
  );
  const router = useRouter();
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const showPasswordNotice =
    Boolean(user?.mustChangePassword) && !hasDismissedPasswordReminder;

  // Smooth scroll to top when re-tapping active Home navigation tab
  useEffect(() => {
    const unsubscribe = nav.addListener('tabPress' as any, () => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
    return unsubscribe;
  }, [nav]);

  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const { width: windowWidth } = useWindowDimensions();
  const cardContainerWidth = Math.min(windowWidth - 32, 600 - 32);

  // Generous, robust status bar clearance (same 8% reduced proportion)
  const statusBarHeight =
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? insets.top) : insets.top;
  const headerTopPadding = Math.max(statusBarHeight, insets.top) + 12;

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

  const facultyBundleQuery = useQuery({
    queryKey: ['faculty-bundle', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getFacultyBundle(user!.userId, user?.tenantId),
    enabled: Boolean(user?.userId),
    staleTime: 1000 * 60 * 15,
  });

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled:
      Boolean(user?.userId) &&
      facultyBundleQuery.isFetched &&
      !facultyBundleQuery.data?.teacher,
  });

  const institutionNicknameQuery = useQuery({
    queryKey: ['institution-app-display-name', user?.tenantId],
    queryFn: () => supabaseDataService.getInstitutionAppDisplayName(user?.tenantId),
    enabled:
      Boolean(user?.tenantId) &&
      !facultyBundleQuery.isLoading &&
      !facultyBundleQuery.data?.institution?.app_display_name,
    staleTime: 1000 * 60 * 60 * 6,
  });

  const noticesQuery = useQuery({
    queryKey: ['campus-notices', user?.tenantId, 'TEACHER'],
    queryFn: () => studentService.getNotices(),
    enabled:
      Boolean(user?.userId) &&
      !facultyBundleQuery.isLoading &&
      facultyBundleQuery.data?.notices === undefined,
    staleTime: 1000 * 60 * 10,
  });

  const pendingQueueQuery = useQuery({
    queryKey: ['teacher-pending-evaluations', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getPendingEvaluationQueue(
        user!.userId,
        user?.tenantId
      ),
    enabled: Boolean(user?.userId),
  });

  useSyncInstitutionBrand(
    facultyBundleQuery.data?.institution as InstitutionBrandPayload | undefined,
    institutionNicknameQuery.data,
    user?.tenantId
  );

  const isRefreshing =
    isManualRefreshing ||
    facultyBundleQuery.isRefetching ||
    dashboardQuery.isRefetching ||
    noticesQuery.isRefetching ||
    institutionNicknameQuery.isRefetching ||
    pendingQueueQuery.isRefetching;

  const onRefresh = async () => {
    if (!user?.userId) return;
    setIsManualRefreshing(true);
    try {
      const freshBundle = await queryClient.fetchQuery({
        queryKey: ['faculty-bundle', user.userId, user?.tenantId],
        queryFn: () =>
          supabaseDataService.getFacultyBundle(user.userId, user?.tenantId, {
            forceRefresh: true,
          }),
        staleTime: 0,
      });
      if (!freshBundle?.teacher) void dashboardQuery.refetch();
      if (freshBundle?.notices === undefined) void noticesQuery.refetch();
      if (!freshBundle?.institution?.app_display_name) {
        void institutionNicknameQuery.refetch();
      }
      void pendingQueueQuery.refetch();
    } finally {
      setIsManualRefreshing(false);
    }
  };

  const bundle = facultyBundleQuery.data;
  const dashboard = dashboardQuery.data;
  const bundleNotices = useMemo(() => {
    const raw = bundle?.notices ?? [];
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
  }, [bundle?.notices]);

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
  const unreadNoticesCount = useMemo(
    () => countUnreadNotices(notices, lastSeenNoticeAt),
    [lastSeenNoticeAt, notices]
  );

  const spotlightBanners = useMemo<SpotlightBanner[]>(() => {
    const list = bannerNotices;
    if (list.length === 0) {
      return [
        {
          id: 'teacher-empty-notice',
          category: 'FACULTY BANNERS',
          title: 'No Active Banners Published',
          subtitle: 'Featured banners for faculty will appear here.',
          chips: [],
          accentColor: '#059669',
          badgeBg: '#D1FAE5',
          badgeBorder: '#A7F3D0',
          badgeText: 'SYNCED',
          bgGradient: ['#ECFDF5', '#FFFFFF'],
          iconType: 'marks',
        },
      ];
    }

    return list.map((n) => {
      const cat = (n.category || '—').toUpperCase();
      const theme = getTeacherBannerTheme(cat);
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
    bundle?.institution?.app_display_name ||
    institutionNicknameQuery.data ||
    bundle?.institution?.name ||
    '—';

  const teacherProfile = (bundle?.teacher as any) || dashboard?.teacher;
  const teacherName =
    teacherProfile?.full_name ||
    `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() ||
    '—';
  const initialLetter = teacherName !== '—' ? teacherName.charAt(0).toUpperCase() : '—';

  const designationAndDept = teacherProfile?.designation
    ? `${teacherProfile.designation}${teacherProfile.department ? ` • ${teacherProfile.department}` : ''}`
    : '—';

  const classesCount =
    bundle?.assigned_classes?.length ??
    dashboard?.stats?.assignedClassesCount ??
    dashboard?.classes?.length ??
    0;
  const studentsCount =
    bundle?.roster_students?.length ??
    dashboard?.stats?.totalStudentsCount ??
    dashboard?.students?.length ??
    0;
  const attendanceRate = useMemo(() => {
    const roster = bundle?.roster_students ?? [];
    const validRates = roster
      .map((s) => Number((s as any).attendance_percentage))
      .filter((n) => !Number.isNaN(n) && n > 0);
    if (validRates.length > 0) {
      const avg = Math.round(validRates.reduce((acc, v) => acc + v, 0) / validRates.length);
      return `${avg}%`;
    }
    const dashRate = dashboard?.stats?.attendanceRate;
    if (dashRate && dashRate !== 'Yet to mark') {
      return dashRate;
    }
    return '—';
  }, [bundle?.roster_students, dashboard?.stats?.attendanceRate]);
  const pendingCount =
    pendingQueueQuery.data?.length ??
    dashboard?.stats?.pendingEvaluationsCount ??
    0;

  const quickActions = useMemo<QuickActionItem[]>(
    () => [
      {
        key: 'home-class',
        label: 'Home Class',
        icon: <CalendarCheck size={22} color="#059669" strokeWidth={2.2} />,
        target: 'home-class',
      },
      {
        key: 'new-assignment',
        label: 'New Task',
        icon: <FilePlus2 size={22} color="#059669" strokeWidth={2.2} />,
        target: 'assignments',
      },
      {
        key: 'enter-marks',
        label: 'Enter Marks',
        icon: <Award size={22} color="#059669" strokeWidth={2.2} />,
        target: 'enter-marks',
      },
      {
        key: 'study-materials',
        label: 'Materials',
        icon: <BookOpen size={22} color="#059669" strokeWidth={2.2} />,
        target: 'materials',
      },
      {
        key: 'broadcast',
        label: 'Notices',
        badge: unreadNoticesCount > 0 ? unreadNoticesCount : undefined,
        icon: <Megaphone size={22} color="#059669" strokeWidth={2.2} />,
        target: 'notices',
      },
      {
        key: 'assigned-classes',
        label: 'Assigned Classes',
        icon: <GraduationCap size={22} color="#059669" strokeWidth={2.2} />,
        target: 'assigned-classes',
      },
      {
        key: 'leave',
        label: 'Apply Leave',
        icon: <CalendarX2 size={22} color="#059669" strokeWidth={2.2} />,
        target: 'leave',
      },
      {
        key: 'salary',
        label: 'Salary & Slip',
        icon: <Receipt size={22} color="#059669" strokeWidth={2.2} />,
        target: 'salary',
      },
      {
        key: 'timetable',
        label: 'Timetable',
        icon: <Clock size={22} color="#059669" strokeWidth={2.2} />,
        target: 'timetable',
      },
      {
        key: 'calendar',
        label: 'Calendar',
        icon: <CalendarCheck size={22} color="#059669" strokeWidth={2.2} />,
        target: 'calendar',
      },
      {
        key: 'grievances',
        label: 'Grievances',
        icon: <Megaphone size={22} color="#059669" strokeWidth={2.2} />,
        target: 'grievances',
      },
    ],
    [unreadNoticesCount]
  );

  const handleQuickAction = useCallback(
    (target: TeacherRoute) => {
      void haptics.selection();
      if (['home', 'academic', 'evaluation', 'profile'].includes(target)) {
        router.navigate(`/(teacher)/(tabs)/${target}` as never);
      } else {
        router.push(`/(teacher)/${target}` as never);
      }
    },
    [router]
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
        {/* Full-bleed Lush Emerald Green Header (matching UniMall design) */}
        <LinearGradient
          colors={['#145A32', '#1B6A4C', '#0D7A53']}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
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
                  FACULTY WORKSPACE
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

            {/* Teacher Name & Designation with Yellow Underline Curve */}
            <View style={styles.taglineSection}>
              <Text numberOfLines={1} style={styles.taglineText}>
                {teacherName}
              </Text>
              <View style={styles.taglineSecondLine}>
                <Text numberOfLines={1} style={styles.taglineText}>
                  {designationAndDept}
                </Text>
                {/* Yellow hand-drawn curve underline */}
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

        {/* Floating White Stats Capsule (Sitting Half on Header, Half on Body) */}
        <View style={styles.cardContainer}>
          <View style={styles.statsCard}>
            <View style={styles.statColumn}>
              {facultyBundleQuery.isLoading || dashboardQuery.isLoading ? (
                <InlineRingLoader size={18} color="#059669" />
              ) : (
                <Text style={styles.statValue}>{classesCount}</Text>
              )}
              <Text style={styles.statLabel}>Assigned</Text>
            </View>

            <View style={styles.statDivider} />

            <View style={styles.statColumn}>
              {facultyBundleQuery.isLoading || dashboardQuery.isLoading ? (
                <InlineRingLoader size={18} color="#059669" />
              ) : (
                <Text style={styles.statValue}>{studentsCount}</Text>
              )}
              <Text style={styles.statLabel}>Students</Text>
            </View>

            <View style={styles.statDivider} />

            <View style={styles.statColumn}>
              {facultyBundleQuery.isLoading || dashboardQuery.isLoading ? (
                <InlineRingLoader size={18} color="#059669" />
              ) : (
                <Text
                  style={[
                    styles.statValue,
                    attendanceRate === '—' ? styles.statValuePending : styles.statValuePaid,
                  ]}
                >
                  {attendanceRate}
                </Text>
              )}
              <Text style={styles.statLabel}>Attendance</Text>
            </View>

            <View style={styles.statDivider} />

            <View style={styles.statColumn}>
              {facultyBundleQuery.isLoading || dashboardQuery.isLoading ? (
                <InlineRingLoader size={18} color="#059669" />
              ) : (
                <Text style={styles.statValue}>{pendingCount}</Text>
              )}
              <Text style={styles.statLabel}>Pending</Text>
            </View>
          </View>
        </View>

        {/* Spotlight Announcements Carousel (Exact 162px Height Standard) */}
        <View style={styles.bannerCarouselContainer}>
          <View style={{ width: cardContainerWidth }}>
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={handleBannerScroll}
              decelerationRate="fast"
              snapToInterval={cardContainerWidth}
              snapToAlignment="center"
              contentContainerStyle={{ alignItems: 'center' }}
            >
              {spotlightBanners.map((banner) => (
                <Pressable
                  key={banner.id}
                  onPress={() => router.push('/(teacher)/notices')}
                  style={[styles.bannerSlide, { width: cardContainerWidth }]}
                >
                  <LinearGradient
                    colors={banner.bgGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.bannerCard}
                  >
                    {/* Left Column: Live Banner Information */}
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

                    {/* Right Column: Stylized 3D Graphic */}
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
                            {banner.iconType === 'marks' && (
                              <Award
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
                            {banner.iconType === 'payroll' && (
                              <Receipt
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
        </View>

        {/* Quick Actions 3x3 Grid */}
        <View style={styles.cardContainer}>
          <View style={styles.gridContainer}>
            {quickActions.map((action) => (
              <View key={action.key} style={styles.gridItem}>
                <AnimatedPressable
                  onPress={() => handleQuickAction(action.target)}
                  scaleTo={0.92}
                  haptic="selection"
                  style={styles.gridPressable}
                  accessibilityRole="button"
                  accessibilityLabel={action.label}
                >
                  {Boolean(action.badge) && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{action.badge}</Text>
                    </View>
                  )}
                  <View style={styles.gridIconBox}>{action.icon}</View>
                  <Text style={styles.gridLabel} numberOfLines={1}>
                    {action.label}
                  </Text>
                </AnimatedPressable>
              </View>
            ))}
          </View>
        </View>

        {/* Recent Admin Notices & Messages Section */}
        <View style={styles.cardContainer}>
          <View style={[styles.sectionHeaderRow, { marginTop: 24 }]}>
            <Text style={styles.sectionTitle}>Recent Notices & Messages</Text>
            <Pressable
              onPress={() => {
                void haptics.selection();
                router.push('/(teacher)/notices');
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
            >
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#059669' }}>
                View All ({notices.length})
              </Text>
              <ArrowRight size={14} color="#059669" strokeWidth={2.4} />
            </Pressable>
          </View>

          {noticesQuery.isLoading ? (
            <ActivityIndicator color="#059669" style={{ marginVertical: 16 }} />
          ) : notices.length === 0 ? (
            <View style={styles.emptyNoticeBox}>
              <Text style={styles.emptyNoticeText}>
                No admin messages or notices posted yet.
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
                      router.push('/(teacher)/notices');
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
                      <Text style={styles.noticeDate}>{notice.date}</Text>
                    </View>
                    <Text style={styles.noticeCardTitle}>{notice.title}</Text>
                    <Text style={styles.noticeContent}>{notice.content}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {/* Extra Bottom Clearance for Floating Tab Bar */}
        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Password Change Guidance Modal */}
      <PasswordNoticeModal
        visible={showPasswordNotice}
        onClose={dismissPasswordReminder}
        onGoToProfile={() => {
          dismissPasswordReminder();
          router.push('/(teacher)/(tabs)/profile');
        }}
        role="TEACHER"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 20,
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
    color: 'rgba(255, 255, 255, 0.82)',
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
  },
  avatarButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#0D7A53',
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
    paddingHorizontal: 10,
    paddingVertical: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 6,
  },
  statColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  statValuePaid: {
    color: '#059669',
  },
  statValuePending: {
    color: '#D97706',
    fontSize: 13,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 26,
    backgroundColor: '#E2E8F0',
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
    borderColor: '#A7F3D0',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  bannerChipBottom: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  bannerChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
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
    backgroundColor: '#D1FAE5',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: -6,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    zIndex: 5,
  },
  illustrationBadgeText: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.5,
  },
  bannerPaginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 10,
    marginBottom: 2,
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
    backgroundColor: '#059669',
  },
  sectionHeaderRow: {
    marginTop: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  sectionSubtitle: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  sectionLink: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#059669',
  },
  gridContainer: {
    marginTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  gridItem: {
    width: '31.5%',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
    overflow: 'hidden',
  },
  gridPressable: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 6,
    width: '100%',
  },
  badge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    zIndex: 2,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  gridIconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
    marginTop: 8,
    textAlign: 'center',
  },
  emptyNoticeBox: {
    marginTop: 10,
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
    marginTop: 10,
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
    color: '#059669',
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
});
