import React from 'react';
import { Pressable, Text, View } from 'react-native';

export type LoginRoleTab = 'STUDENT' | 'TEACHER';

interface RoleToggleProps {
  value: LoginRoleTab;
  onChange: (role: LoginRoleTab) => void;
}

const TABS: { label: string; value: LoginRoleTab }[] = [
  { label: 'Student', value: 'STUDENT' },
  { label: 'Teacher', value: 'TEACHER' },
];

export function RoleToggle({ value, onChange }: RoleToggleProps) {
  return (
    <View
      className="flex-row rounded-full bg-slate-100 p-1.5"
      accessibilityRole="tablist"
    >
      {TABS.map((tab) => {
        const isActive = value === tab.value;
        return (
          <Pressable
            key={tab.value}
            onPress={() => onChange(tab.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            className={`flex-1 items-center justify-center rounded-full py-3.5 ${
              isActive ? 'bg-[#0066FF] shadow-sm' : 'bg-transparent'
            }`}
          >
            <Text
              className={`text-[15px] font-bold ${
                isActive ? 'text-white' : 'text-slate-800'
              }`}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
