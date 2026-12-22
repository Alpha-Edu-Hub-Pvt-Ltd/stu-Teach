import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BookOpen, GraduationCap } from 'lucide-react-native';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { useBrandTheme } from '@/components/ui/BrandTheme';
import { haptics } from '@/utils/haptics';

export type LoginRoleTab = 'STUDENT' | 'TEACHER';

interface RoleToggleProps {
  value: LoginRoleTab;
  onChange: (role: LoginRoleTab) => void;
}

const TABS: { label: string; value: LoginRoleTab; icon: (color: string) => React.ReactNode }[] = [
  {
    label: 'Student',
    value: 'STUDENT',
    icon: (color) => <GraduationCap size={16} color={color} strokeWidth={2.2} />,
  },
  {
    label: 'Faculty',
    value: 'TEACHER',
    icon: (color) => <BookOpen size={16} color={color} strokeWidth={2.2} />,
  },
];

export function RoleToggle({ value, onChange }: RoleToggleProps) {
  const theme = useBrandTheme();
  const handleTabPress = (tabValue: LoginRoleTab) => {
    if (tabValue !== value) {
      void haptics.selection();
      onChange(tabValue);
    }
  };

  return (
    <View style={styles.container} accessibilityRole="tablist">
      {TABS.map((tab) => {
        const isActive = value === tab.value;
        const color = isActive ? '#FFFFFF' : '#64748B';
        return (
          <AnimatedPressable
            key={tab.value}
            onPress={() => handleTabPress(tab.value)}
            scaleTo={0.95}
            haptic="selection"
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            style={[
              styles.tab,
              isActive && [
                styles.tabActive,
                { backgroundColor: theme.primary, shadowColor: theme.primary },
              ],
            ]}
          >
            {tab.icon(color)}
            <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
              {tab.label}
            </Text>
          </AnimatedPressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    padding: 4,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 10,
    paddingVertical: 10,
    backgroundColor: 'transparent',
  },
  tabActive: {
    backgroundColor: '#0066FF',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 4,
    elevation: 2,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
});
