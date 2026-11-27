import React from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList } from 'lucide-react-native';
import { studentService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

export default function StudentExaminationScreen() {
  const user = useAuthStore((s) => s.user);

  const reportCardQuery = useQuery({
    queryKey: ['report-card', user?.userId],
    queryFn: () => studentService.getReportCard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <ScrollView className="flex-1" contentContainerClassName="px-5 pt-4 pb-32">
        <View className="w-full max-w-[640px] self-center">
          <View className="flex-row items-center">
            <ClipboardList size={22} color="#0066FF" />
            <Text className="ml-2.5 text-2xl font-extrabold text-slate-900">
              Examinations & Results
            </Text>
          </View>
          <Text className="mt-1 text-sm text-slate-500">
            Report card and assessment scores
          </Text>

          {reportCardQuery.isLoading ? (
            <ActivityIndicator color="#0066FF" className="mt-8" />
          ) : (
            <View className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
              <Text className="text-sm font-semibold text-slate-800">
                Report Card Status
              </Text>
              <Text className="mt-1.5 text-sm leading-5 text-slate-500">
                {reportCardQuery.isError
                  ? 'Report card data is not published yet for the current term.'
                  : 'Connected to Alpha Edu Hub report card endpoint.'}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
