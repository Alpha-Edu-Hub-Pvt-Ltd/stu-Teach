import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Award } from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

export default function TeacherMarksScreen() {
  const user = useAuthStore((s) => s.user);

  const assignmentsQuery = useQuery({
    queryKey: ['teacher-assignments', user?.userId],
    queryFn: () => teacherService.getAssignments(user!.userId),
    enabled: Boolean(user?.userId),
  });

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <ScrollView className="flex-1" contentContainerClassName="px-5 pt-4 pb-8">
        <View className="w-full max-w-[640px] self-center">
          <View className="flex-row items-center">
            <Award size={22} color="#0066FF" />
            <Text className="ml-2.5 text-2xl font-extrabold text-slate-900">
              Marks & Assignments
            </Text>
          </View>
          <Text className="mt-1 text-sm text-slate-500">
            Manage evaluations and submit student marks
          </Text>

          <View className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
            <Text className="text-sm font-semibold text-slate-800">
              Gradebook Ready
            </Text>
            <Text className="mt-1.5 text-sm leading-5 text-slate-500">
              {assignmentsQuery.isLoading
                ? 'Loading assignments...'
                : 'Connected to /api/teacher/assignments and /api/institution/results/marks.'}
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
