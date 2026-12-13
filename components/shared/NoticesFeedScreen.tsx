import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  Megaphone,
  Pin,
  RotateCcw,
  Search,
  UserCheck,
} from 'lucide-react-native';
import { studentService } from '@/services/auth';
import { supabaseDataService } from '@/services/supabase';
import { QueryErrorBanner } from '@/components/ui/QueryErrorBanner';
import { SkeletonList } from '@/components/ui/SkeletonCard';
import { fetchWithLocalFallback } from '@/utils/localCache';
import { markNoticesSeen } from '@/utils/noticeReadState';
import { getNoticeCategoryTheme } from '@/utils/noticeTheme';
import { useAuthStore } from '@/store/authStore';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { haptics } from '@/utils/haptics';

const CATEGORIES = ['All', 'Academic', 'Activities', 'Events', 'Fee'] as const;
type CategoryFilter = (typeof CATEGORIES)[number];

interface NoticesFeedScreenProps {
  role: 'STUDENT' | 'TEACHER';
}

function formatNoticeDateTime(dateString: string): { date: string; time: string } {
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) {
      return { date: dateString, time: '' };
    }
    const date = d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const time = d.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    return { date, time };
  } catch {
    return { date: dateString, time: '' };
  }
}

export function NoticesFeedScreen({ role }: NoticesFeedScreenProps) {
  const user = useAuthStore((s) => s.user);
  const insets = useSafeAreaInsets();
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 250);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const isTeacher = role === 'TEACHER';
  const accentColor = isTeacher ? '#059669' : '#0066FF';
  const gradientColors: readonly [string, string, string] = isTeacher
    ? ['#ECFDF5', '#F8FAFC', '#FFFFFF']
    : ['#EBF4FF', '#F8FAFC', '#FFFFFF'];

  const noticesQuery = useQuery({
    queryKey: ['campus-notices-all', selectedCategory, user?.tenantId, role],
    queryFn: () =>
      fetchWithLocalFallback(
        `campus-notices:website:${user?.tenantId || 'default'}:${role}:${selectedCategory}`,
        async () => {
          try {
            return await studentService.getNoticeRecords(selectedCategory);
          } catch (apiErr) {
            if (!user?.userId) throw apiErr;
            const bundle = isTeacher
              ? await supabaseDataService.getFacultyBundle(user.userId, user.tenantId)
              : await supabaseDataService.getStudentBundle(user.userId, user.tenantId);
            const bundleNotices = bundle?.notices ?? null;
            if (!bundleNotices) throw apiErr;
            if (selectedCategory === 'All') return bundleNotices;
            return bundleNotices.filter(
              (n) => (n.category || '').toLowerCase() === selectedCategory.toLowerCase()
            );
          }
        }
      ),
  });

  const { data: rawNotices = [], isLoading, isError, isRefetching, refetch } = noticesQuery;

  const regularNotices = useMemo(
    () => rawNotices.filter((n) => !n.is_banner),
    [rawNotices]
  );

  useEffect(() => {
    void markNoticesSeen(user?.userId, regularNotices);
  }, [regularNotices, user?.userId]);

  const notices = useMemo(() => {
    if (!debouncedSearchQuery.trim()) return regularNotices;
    const q = debouncedSearchQuery.toLowerCase();
    return regularNotices.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.author?.toLowerCase().includes(q) ||
        n.category?.toLowerCase().includes(q)
    );
  }, [regularNotices, debouncedSearchQuery]);

  const statusBarHeight =
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? insets.top) : insets.top;
  const headerTopPadding = Math.max(statusBarHeight, insets.top) + 10;

  const toggleExpand = (id: string) => {
    void haptics.selection();
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const getCategoryTheme = getNoticeCategoryTheme;

  return (
    <View style={styles.screen}>
      <LinearGradient
        colors={gradientColors}
        locations={[0, 0.35, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Top Header */}
      <View style={[styles.headerContainer, { paddingTop: headerTopPadding }]}>
        <AnimatedPressable
          onPress={() => {
            void haptics.selection();
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace(
                isTeacher ? '/(teacher)/(tabs)/home' : '/(student)/(tabs)/home'
              );
            }
          }}
          style={styles.backButton}
        >
          <ArrowLeft size={20} color="#0F172A" strokeWidth={2.4} />
        </AnimatedPressable>

        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Notices & Messages</Text>
          <Text style={styles.headerSubtitle}>
            {isTeacher
              ? 'Institutional admin circulars & broadcasts'
              : 'Official campus announcements'}
          </Text>
        </View>

        <AnimatedPressable
          onPress={() => {
            void haptics.impact('light');
            void refetch();
          }}
          style={styles.refreshButton}
        >
          {isRefetching ? (
            <ActivityIndicator size="small" color={accentColor} />
          ) : (
            <RotateCcw size={18} color={accentColor} strokeWidth={2.2} />
          )}
        </AnimatedPressable>
      </View>

      {/* Search Input Bar */}
      <View style={styles.searchBarWrap}>
        <Search size={18} color="#94A3B8" strokeWidth={2.2} />
        <TextInput
          placeholder="Search notices, broadcasts, circulars..."
          placeholderTextColor="#94A3B8"
          value={searchQuery}
          onChangeText={setSearchQuery}
          style={styles.searchInput}
          clearButtonMode="while-editing"
        />
      </View>

      {/* Filter Tabs */}
      <View style={styles.filtersWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtersScrollContent}
        >
          {CATEGORIES.map((cat) => {
            const isActive = selectedCategory === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => {
                  void haptics.selection();
                  setSelectedCategory(cat);
                }}
                style={[
                  styles.filterChip,
                  isActive && { backgroundColor: accentColor, borderColor: accentColor },
                ]}
              >
                <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>
                  {cat}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Notices List */}
      {isLoading ? (
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}
          showsVerticalScrollIndicator={false}
        >
          <SkeletonList count={4} />
        </ScrollView>
      ) : (
        <FlatList
          data={notices}
          keyExtractor={(item) => item.id}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                void haptics.impact('light');
                void refetch();
              }}
              tintColor={accentColor}
            />
          }
          ListHeaderComponent={
            isError ? (
              <QueryErrorBanner
                onRetry={() => void refetch()}
                isRetrying={isRefetching}
              />
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Megaphone size={38} color="#94A3B8" strokeWidth={1.8} />
              <Text style={styles.emptyTitle}>No notices found</Text>
              <Text style={styles.emptySubtitle}>
                There are no circulars matching category &quot;{selectedCategory}&quot; or your
                search query.
              </Text>
            </View>
          }
          renderItem={({ item: notice }) => {
            const isExpanded = expandedId === notice.id;
            const theme = getCategoryTheme(notice.category);
            const { date, time } = formatNoticeDateTime(notice.created_at);
            const isHighPriority = notice.priority === 'high';

            return (
              <Pressable
                onPress={() => toggleExpand(notice.id)}
                style={[
                  styles.noticeCard,
                  isExpanded && {
                    borderColor: isTeacher ? '#A7F3D0' : '#BFDBFE',
                    backgroundColor: isTeacher ? '#F7FEFC' : '#FAFCFF',
                  },
                ]}
              >
                {/* Notice Top Bar */}
                <View style={styles.noticeTopRow}>
                  <View style={styles.categoryAndPin}>
                    <View
                      style={[
                        styles.categoryPill,
                        { backgroundColor: theme.bg, borderColor: theme.border },
                      ]}
                    >
                      <Text style={[styles.categoryPillText, { color: theme.text }]}>
                        {notice.category}
                      </Text>
                    </View>

                    {notice.is_pinned && (
                      <View
                        style={[
                          styles.pinnedPill,
                          { backgroundColor: isTeacher ? '#ECFDF5' : '#EFF6FF' },
                        ]}
                      >
                        <Pin size={11} color={accentColor} strokeWidth={2.4} />
                        <Text style={[styles.pinnedText, { color: accentColor }]}>Pinned</Text>
                      </View>
                    )}

                    {isHighPriority && (
                      <View style={styles.priorityPill}>
                        <Text style={styles.priorityPillText}>Important</Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.dateWrap}>
                    <Clock size={12} color="#94A3B8" strokeWidth={2} />
                    <Text style={styles.dateText}>
                      {date} {time ? `• ${time}` : ''}
                    </Text>
                  </View>
                </View>

                {/* Title */}
                <Text style={styles.noticeTitle}>{notice.title}</Text>

                {/* Content excerpt or expanded */}
                <Text
                  style={[styles.noticeContent, !isExpanded && styles.noticeContentCollapsed]}
                  numberOfLines={isExpanded ? undefined : 3}
                >
                  {notice.content}
                </Text>

                {/* Footer */}
                <View style={styles.noticeFooter}>
                  <View style={styles.authorWrap}>
                    <UserCheck size={14} color="#64748B" strokeWidth={2} />
                    <Text style={styles.authorText}>{notice.author || 'Institutional Office'}</Text>
                  </View>

                  <View style={styles.readMoreWrap}>
                    <Text style={[styles.readMoreText, { color: accentColor }]}>
                      {isExpanded ? 'Collapse' : 'Read details'}
                    </Text>
                    {isExpanded ? (
                      <ChevronUp size={16} color={accentColor} strokeWidth={2.2} />
                    ) : (
                      <ChevronDown size={16} color={accentColor} strokeWidth={2.2} />
                    )}
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  headerTitleWrap: {
    flex: 1,
    marginLeft: 14,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
    fontWeight: '500',
  },
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  searchBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom: 10,
    paddingHorizontal: 14,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '500',
  },
  filtersWrapper: {
    paddingBottom: 10,
  },
  filtersScrollContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  loadingContainer: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: '#64748B',
  },
  emptyContainer: {
    paddingVertical: 80,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  noticeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  noticeTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  categoryAndPin: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  categoryPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  categoryPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  pinnedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    gap: 4,
  },
  pinnedText: {
    fontSize: 11,
    fontWeight: '600',
  },
  priorityPill: {
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  priorityPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
  },
  dateWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dateText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  noticeTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 22,
    marginBottom: 8,
  },
  noticeContent: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 20,
    marginBottom: 12,
  },
  noticeContentCollapsed: {
    color: '#475569',
  },
  noticeFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  authorWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  authorText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  readMoreWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  readMoreText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
