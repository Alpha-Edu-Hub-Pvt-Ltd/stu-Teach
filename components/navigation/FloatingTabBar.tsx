import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Award, BookOpen, Bus, Calendar, GraduationCap, Home, User } from 'lucide-react-native';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { useBrandTheme } from '@/components/ui/BrandTheme';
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
  buses: (color) => <Bus size={18} color={color} strokeWidth={2.2} />,
  profile: (color) => <User size={18} color={color} strokeWidth={2.2} />,
};

const TAB_LABELS: Record<string, string> = {
  home: 'Home',
  academic: 'Academic',
  examination: 'Examination',
  classes: 'Classes',
  evaluation: 'Evaluation',
  buses: 'Buses',
  profile: 'Profile',
};

export const FloatingTabBar = React.memo(function FloatingTabBar({
  state,
  descriptors,
  activeColor,
  navigateToTab,
  navigation,
}: FloatingTabBarProps) {
  const theme = useBrandTheme();
  const resolvedActiveColor = activeColor || theme.primary;
  const insets = useSafeAreaInsets();
  // Generous bottom margin for floating Apple-style clearance
  const bottomMargin = Math.max(insets.bottom + 14, 28);
  const lastTapRef = React.useRef<{ key: string; time: number }>({ key: '', time: 0 });
  const [barWidth, setBarWidth] = useState(0);

  // Only show main tabs registered in TAB_LABELS
  const visibleRoutes = state.routes.filter((route) => {
    const descriptor = descriptors[route.key];
    if ((descriptor?.options as any)?.href === null) return false;
    return Boolean(TAB_LABELS[route.name]);
  });

  const activeRouteKey = state.routes[state.index]?.key;
  const activeVisibleIndex = Math.max(
    0,
    visibleRoutes.findIndex((r) => r.key === activeRouteKey)
  );

  const pillX = useRef(new Animated.Value(0)).current;
  const morphProgress = useRef(new Animated.Value(0)).current;
  const hasInitializedRef = useRef(false);

  const tabSlotWidth =
    barWidth > 20 && visibleRoutes.length > 0
      ? (barWidth - 20) / visibleRoutes.length
      : 0;
  const targetPillX =
    tabSlotWidth > 0 ? 10 + activeVisibleIndex * tabSlotWidth + (tabSlotWidth - 50) / 2 : 0;

  useEffect(() => {
    if (tabSlotWidth <= 0) return;
    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true;
      pillX.setValue(targetPillX);
      morphProgress.setValue(0);
      return;
    }

    Animated.parallel([
      Animated.spring(pillX, {
        toValue: targetPillX,
        tension: 210,
        friction: 22,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(morphProgress, {
          toValue: 1,
          duration: 110,
          useNativeDriver: true,
        }),
        Animated.spring(morphProgress, {
          toValue: 0,
          tension: 190,
          friction: 16,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [morphProgress, pillX, tabSlotWidth, targetPillX]);

  const pillScaleX = morphProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.42],
  });
  const pillScaleY = morphProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.84],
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
        <View
          style={styles.floatingBar}
          onLayout={(e) => {
            const nextWidth = e.nativeEvent.layout.width;
            if (nextWidth > 0 && Math.abs(nextWidth - barWidth) > 1) {
              setBarWidth(nextWidth);
            }
          }}
        >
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

          {tabSlotWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.morphPill,
                {
                  backgroundColor: resolvedActiveColor,
                  transform: [
                    { translateX: pillX },
                    { scaleX: pillScaleX },
                    { scaleY: pillScaleY },
                  ],
                },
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
                  tabSlotWidth === 0 && isFocused
                    ? [styles.iconBoxActive, { backgroundColor: resolvedActiveColor }]
                    : styles.iconBoxInactive,
                ]}
              >
                {renderIcon(isFocused ? '#FFFFFF' : '#64748B')}
              </View>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
                style={[
                  styles.tabLabel,
                  { color: isFocused ? resolvedActiveColor : '#64748B' },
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
  morphPill: {
    position: 'absolute',
    top: 9,
    left: 0,
    width: 50,
    height: 32,
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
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
