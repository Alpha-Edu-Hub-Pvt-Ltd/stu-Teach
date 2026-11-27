import React from 'react';
import { Text, View } from 'react-native';

interface StatCardProps {
  label: string;
  value: string;
  accent?: string;
}

export function StatCard({ label, value, accent = 'text-slate-900' }: StatCardProps) {
  return (
    <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-4">
      <Text className="text-xs font-medium text-slate-500">{label}</Text>
      <Text className={`mt-1.5 text-xl font-extrabold ${accent}`}>{value}</Text>
    </View>
  );
}
