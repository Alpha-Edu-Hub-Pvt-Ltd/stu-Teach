import React from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Calendar } from 'lucide-react-native';
import { studentService } from '@/services/auth';

export default function StudentAcademicScreen() {
  const timetableQuery = useQuery({
    queryKey: ['timetable'],
    queryFn: () => studentService.getTimetable(),
  });

  const schedule = timetableQuery.data?.schedule ?? {};
  const classKeys = Object.keys(schedule);

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <ScrollView className="flex-1" contentContainerClassName="px-5 pt-4 pb-32">
        <View className="w-full max-w-[640px] self-center">
          <View className="flex-row items-center">
            <Calendar size={22} color="#0066FF" />
            <Text className="ml-2.5 text-2xl font-extrabold text-slate-900">
              Class Timetable
            </Text>
          </View>
          <Text className="mt-1 text-sm text-slate-500">
            {timetableQuery.data?.academicYear ? `Academic Year ${timetableQuery.data.academicYear}` : '—'}
          </Text>

          {timetableQuery.isLoading ? (
            <ActivityIndicator color="#0066FF" className="mt-8" />
          ) : classKeys.length === 0 ? (
            <View className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
              <Text className="text-sm text-slate-500">
                No timetable slots available yet.
              </Text>
            </View>
          ) : (
            <View className="mt-5 gap-4">
              {classKeys.map((className) => {
                const days = schedule[className] ?? {};
                return (
                  <View key={className} className="gap-3">
                    <Text className="text-base font-bold text-slate-800">
                      {className}
                    </Text>
                    {Object.entries(days).map(([day, slots]) => (
                      <View
                        key={day}
                        className="rounded-2xl border border-slate-200 bg-white p-4"
                      >
                        <Text className="text-sm font-bold text-[#0066FF] mb-2">
                          {day}
                        </Text>
                        {slots.map((slot) => (
                          <View
                            key={`${day}-${slot.period}`}
                            className="flex-row items-center justify-between border-t border-slate-100 py-2.5"
                          >
                            <View className="flex-1">
                              <Text className="text-sm font-semibold text-slate-900">
                                {slot.subject}
                              </Text>
                              <Text className="text-xs text-slate-500">
                                {slot.teacher} · {slot.room}
                              </Text>
                            </View>
                            <Text className="text-xs font-medium text-slate-600">
                              {slot.time}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ))}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
