import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Bell, LogOut } from 'lucide-react-native';
import { StatCard } from '@/components/cards/StatCard';
import { useLogout } from '@/hooks/useLogout';
import { studentService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

export default function StudentHomeScreen() {
  const user = useAuthStore((s) => s.user);
  const logout = useLogout();

  const profileQuery = useQuery({
    queryKey: ['student-profile', user?.userId],
    queryFn: () => studentService.getProfile(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const noticesQuery = useQuery({
    queryKey: ['campus-notices'],
    queryFn: () => studentService.getNotices(),
    enabled: Boolean(user?.userId),
  });

  const isRefreshing = profileQuery.isRefetching || noticesQuery.isRefetching;

  const onRefresh = () => {
    void profileQuery.refetch();
    void noticesQuery.refetch();
  };

  const student = profileQuery.data;
  const notices = noticesQuery.data ?? [];

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pt-4 pb-8"
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />
        }
      >
        <View className="w-full max-w-[640px] self-center">
          {/* Header */}
          <View className="flex-row items-center justify-between">
            <View>
              <Text className="text-sm font-medium text-slate-500">
                {student?.institution_name || 'Alpha Edu Hub'}
              </Text>
              <Text className="text-2xl font-extrabold text-slate-900">
                Hi, {user?.firstName || 'Student'}
              </Text>
            </View>
            <Pressable
              onPress={logout}
              className="h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white"
              accessibilityLabel="Sign out"
            >
              <LogOut size={18} color="#334155" />
            </Pressable>
          </View>

          {/* Stats Row */}
          {profileQuery.isLoading ? (
            <View className="py-10 items-center">
              <ActivityIndicator color="#0066FF" />
            </View>
          ) : (
            <View className="mt-5 flex-row gap-3">
              <StatCard
                label="Attendance"
                value={
                  student?.attendance_percentage
                    ? `${student.attendance_percentage}%`
                    : '--'
                }
                accent="text-[#0066FF]"
              />
              <StatCard
                label="Class"
                value={
                  student
                    ? `${student.class_grade}-${student.section}`
                    : '--'
                }
              />
              <StatCard
                label="Fee Status"
                value={student?.fee_status || '--'}
                accent={
                  student?.fee_status === 'Paid'
                    ? 'text-emerald-600'
                    : 'text-amber-600'
                }
              />
            </View>
          )}

          {/* Campus Notices */}
          <View className="mt-7">
            <View className="flex-row items-center mb-3">
              <Bell size={18} color="#0066FF" />
              <Text className="ml-2 text-lg font-bold text-slate-900">
                Campus Notices
              </Text>
            </View>

            {noticesQuery.isLoading ? (
              <ActivityIndicator color="#0066FF" className="my-4" />
            ) : notices.length === 0 ? (
              <View className="rounded-2xl border border-slate-200 bg-white p-5">
                <Text className="text-sm text-slate-500">
                  No notices posted yet.
                </Text>
              </View>
            ) : (
              <View className="gap-3">
                {notices.slice(0, 5).map((notice) => (
                  <View
                    key={notice.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4"
                  >
                    <View className="flex-row items-center justify-between">
                      <Text className="text-xs font-semibold uppercase tracking-wide text-[#0066FF]">
                        {notice.category}
                      </Text>
                      <Text className="text-xs text-slate-400">
                        {notice.date}
                      </Text>
                    </View>
                    <Text className="mt-1 text-base font-bold text-slate-900">
                      {notice.title}
                    </Text>
                    <Text className="mt-1 text-sm leading-5 text-slate-600">
                      {notice.content}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
