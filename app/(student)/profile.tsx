import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { LogOut, User } from 'lucide-react-native';
import { useLogout } from '@/hooks/useLogout';
import { studentService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

export default function StudentProfileScreen() {
  const user = useAuthStore((s) => s.user);
  const logout = useLogout();

  const { data: student } = useQuery({
    queryKey: ['student-profile', user?.userId],
    queryFn: () => studentService.getProfile(user!.userId),
    enabled: Boolean(user?.userId),
  });

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <ScrollView className="flex-1" contentContainerClassName="px-5 pt-4 pb-32">
        <View className="w-full max-w-[640px] self-center">
          <View className="items-center rounded-3xl border border-slate-200 bg-white p-6">
            <View className="h-16 w-16 items-center justify-center rounded-full bg-blue-50">
              <User size={30} color="#0066FF" />
            </View>
            <Text className="mt-3 text-xl font-extrabold text-slate-900">
              {student?.full_name || `${user?.firstName ?? ''} ${user?.lastName ?? ''}`}
            </Text>
            <Text className="mt-0.5 text-sm text-slate-500">
              {student?.student_code || user?.email}
            </Text>
          </View>

          <View className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 gap-3">
            <InfoRow label="Email" value={student?.student_email || user?.email || '--'} />
            <InfoRow
              label="Class & Section"
              value={student ? `${student.class_grade} - ${student.section}` : '--'}
            />
            <InfoRow label="Roll Number" value={student?.roll_number || '--'} />
            <InfoRow label="Parent / Guardian" value={student?.parent_name || '--'} />
            <InfoRow label="Contact" value={student?.parent_phone || '--'} />
          </View>

          <Pressable
            onPress={logout}
            className="mt-6 h-13 flex-row items-center justify-center rounded-full border border-red-200 bg-red-50 py-3.5"
          >
            <LogOut size={18} color="#DC2626" />
            <Text className="ml-2 text-base font-bold text-red-600">
              Sign Out
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-center justify-between border-b border-slate-100 pb-2.5">
      <Text className="text-sm text-slate-500">{label}</Text>
      <Text className="text-sm font-semibold text-slate-900">{value}</Text>
    </View>
  );
}
