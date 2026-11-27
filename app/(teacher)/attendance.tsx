import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck } from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

export default function TeacherAttendanceScreen() {
  const user = useAuthStore((s) => s.user);

  const { data } = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const students = data?.students ?? [];

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <ScrollView className="flex-1" contentContainerClassName="px-5 pt-4 pb-8">
        <View className="w-full max-w-[640px] self-center">
          <View className="flex-row items-center">
            <CalendarCheck size={22} color="#0066FF" />
            <Text className="ml-2.5 text-2xl font-extrabold text-slate-900">
              Class Roster & Attendance
            </Text>
          </View>
          <Text className="mt-1 text-sm text-slate-500">
            Homeroom: {data?.assignedHomeroom || 'All Assigned Classes'}
          </Text>

          <View className="mt-5 gap-3">
            {students.map((student) => (
              <View
                key={student.id}
                className="flex-row items-center justify-between rounded-2xl border border-slate-200 bg-white p-4"
              >
                <View>
                  <Text className="text-base font-bold text-slate-900">
                    {student.full_name}
                  </Text>
                  <Text className="text-xs text-slate-500">
                    {student.student_code} · Roll {student.roll_number}
                  </Text>
                </View>
                <Text className="text-sm font-bold text-[#0066FF]">
                  {student.attendance_percentage}%
                </Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
