import React from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Award, BookOpen, Calendar, GraduationCap, Home, User } from 'lucide-react-native';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { haptics } from '@/utils/haptics';

export interface FloatingTabBarProps {
  state: {
    index: number;
    routes: {
      key: string;
      name: string;
    }[];
  };
  descriptors: Record<
    string,
    {
      options?: {
        title?: string;
      };
    }
  >;
  activeColor?: string;
  navigateToTab?: (routeKey: string) => void;
  navigation?: {
    emit: (event: { type: string; target: string; canPreventDefault: boolean }) => {
      defaultPrevented: boolean;
    };
    navigate: (name: string) => void;
  };
}

const TAB_ICONS: Record<string, (color: string) => React.ReactNode> = {
  home: (color) => <Home size={18} color={color} strokeWidth={2.2} />,
  academic: (color) => <BookOpen size={18} color={color} strokeWidth={2.2} />,
  examination: (color) => <Calendar size={18} color={color} strokeWidth={2.2} />,
  classes: (color) => <GraduationCap size={18} color={color} strokeWidth={2.2} />,
  evaluation: (color) => <Award size={18} color={color} strokeWidth={2.2} />,
  profile: (color) => <User size={18} color={color} strokeWidth={2.2} />,
};

const TAB_LABELS: Record<string, string> = {
  home: 'Home',
  academic: 'Academic',
  examination: 'Examination',
  classes: 'Classes',
  evaluation: 'Evaluation',
  profile: 'Profile',
};

export const FloatingTabBar = React.memo(function FloatingTabBar({
  state,
  descriptors,
  activeColor = '#0066FF',
  navigateToTab,
  navigation,
}: FloatingTabBarProps) {
  const insets = useSafeAreaInsets();
  // Generous bottom margin for floating Apple-style clearance
  const bottomMargin = Math.max(insets.bottom + 14, 28);
  const lastTapRef = React.useRef<{ key: string; time: number }>({ key: '', time: 0 });

  // Only show main tabs registered in TAB_LABELS
  const visibleRoutes = state.routes.filter((route) => {
    const descriptor = descriptors[route.key];
    if ((descriptor?.options as any)?.href === null) return false;
    return Boolean(TAB_LABELS[route.name]);
  });

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.outerContainer,
        {
          bottom: bottomMargin,
        },
      ]}
    >
      <View style={styles.floatingBarShadow}>
        <View style={styles.floatingBar}>
          {Platform.OS === 'ios' ? (
            <BlurView
              intensity={75}
              tint="light"
              style={StyleSheet.absoluteFill}
            />
          ) : (
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: 'rgba(255, 255, 255, 0.96)' },
              ]}
            />
          )}

        {visibleRoutes.map((route) => {
          const descriptor = descriptors[route.key];
          const isFocused = state.routes[state.index]?.key === route.key;
          const routeName = route.name;
          const label = TAB_LABELS[routeName] ?? descriptor?.options?.title ?? routeName;
          const renderIcon = TAB_ICONS[routeName] ?? TAB_ICONS.home;

          const onPress = () => {
            const now = Date.now();
            const isDoubleTap =
              lastTapRef.current.key === route.key && now - lastTapRef.current.time < 500;
            lastTapRef.current = { key: route.key, time: now };

            // Double tapping navigation takes the user back to the main home screen
            if (isDoubleTap && route.name !== 'home') {
              if (navigation) {
                navigation.navigate('home');
                return;
              }
            }

            const event = navigation?.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!isFocused && !event?.defaultPrevented) {
              void haptics.selection();
              if (navigation) {
                navigation.navigate(route.name);
              } else if (navigateToTab) {
                navigateToTab(route.key);
              }
            } else if (isFocused) {
              void haptics.impact('light');
            }
          };

          return (
            <AnimatedPressable
              key={route.key}
              onPress={onPress}
              scaleTo={0.88}
              haptic="none"
              accessibilityRole="tab"
              accessibilityState={{ selected: isFocused }}
              accessibilityLabel={label}
              style={styles.tabItem}
            >
              <View
                style={[
                  styles.iconBox,
                  isFocused
                    ? [styles.iconBoxActive, { backgroundColor: activeColor }]
                    : styles.iconBoxInactive,
                ]}
              >
                {renderIcon(isFocused ? '#FFFFFF' : '#64748B')}
              </View>
              <Text
                style={[
                  styles.tabLabel,
                  { color: isFocused ? activeColor : '#64748B' },
                ]}
              >
                {label}
              </Text>
            </AnimatedPressable>
          );
        })}
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  outerContainer: {
    position: 'absolute',
    left: 20,
    right: 20,
    alignItems: 'center',
    zIndex: 50,
  },
  floatingBarShadow: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 33,
    ...(Platform.OS === 'ios'
      ? {
          shadowColor: '#0F172A',
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.08,
          shadowRadius: 12,
        }
      : {
          elevation: 4,
        }),
  },
  floatingBar: {
    width: '100%',
    height: 66,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderRadius: 33,
    overflow: 'hidden',
    backgroundColor:
      Platform.OS === 'ios'
        ? 'rgba(255, 255, 255, 0.85)'
        : 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.9)',
    paddingHorizontal: 10,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  iconBox: {
    width: 50,
    height: 32,
    // Modern smooth curve squircle - perfectly rounded, continuous
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden', // REQUIRED FOR ANDROID: fixes the bug where dynamic focus reverts to square rectangle
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxActive: {
    backgroundColor: '#0066FF',
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
    ...(Platform.OS === 'ios'
      ? {
          shadowColor: '#0066FF',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.25,
          shadowRadius: 4,
        }
      : {}), // Avoid Android elevation on small dynamic child views which draws a sharp rectangular outline
  },
  iconBoxInactive: {
    backgroundColor: 'transparent',
    borderRadius: 16,
  },
  tabLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 2,
  },
});
