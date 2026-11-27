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
import { BookOpen, LogOut } from 'lucide-react-native';
import { StatCard } from '@/components/cards/StatCard';
import { useLogout } from '@/hooks/useLogout';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

export default function TeacherHomeScreen() {
  const user = useAuthStore((s) => s.user);
  const logout = useLogout();

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const dashboard = dashboardQuery.data;

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pt-4 pb-8"
        refreshControl={
          <RefreshControl
            refreshing={dashboardQuery.isRefetching}
            onRefresh={() => void dashboardQuery.refetch()}
          />
        }
      >
        <View className="w-full max-w-[640px] self-center">
          <View className="flex-row items-center justify-between">
            <View>
              <Text className="text-sm font-medium text-slate-500">
                {dashboard?.teacher?.department || 'Faculty Portal'}
              </Text>
              <Text className="text-2xl font-extrabold text-slate-900">
                {dashboard?.teacher?.full_name || `Welcome, ${user?.firstName || 'Teacher'}`}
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

          {dashboardQuery.isLoading ? (
            <ActivityIndicator color="#0066FF" className="my-10" />
          ) : (
            <>
              <View className="mt-5 flex-row gap-3">
                <StatCard
                  label="Classes"
                  value={String(dashboard?.stats?.assignedClassesCount ?? 0)}
                  accent="text-[#0066FF]"
                />
                <StatCard
                  label="Students"
                  value={String(dashboard?.stats?.totalStudentsCount ?? 0)}
                />
                <StatCard
                  label="Attendance"
                  value={dashboard?.stats?.attendanceRate || '--'}
                  accent="text-emerald-600"
                />
              </View>

              <View className="mt-7">
                <View className="flex-row items-center mb-3">
                  <BookOpen size={18} color="#0066FF" />
                  <Text className="ml-2 text-lg font-bold text-slate-900">
                    Assigned Classes
                  </Text>
                </View>

                <View className="gap-3">
                  {(dashboard?.classes ?? []).map((cls) => (
                    <View
                      key={`${cls.name}-${cls.subject}`}
                      className="flex-row items-center justify-between rounded-2xl border border-slate-200 bg-white p-4"
                    >
                      <View>
                        <Text className="text-base font-bold text-slate-900">
                          {cls.name}
                        </Text>
                        <Text className="text-sm text-slate-500">
                          {cls.subject}
                        </Text>
                      </View>
                      <View className="rounded-full bg-blue-50 px-3 py-1">
                        <Text className="text-xs font-bold text-[#0066FF]">
                          {cls.studentCount} Students
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
