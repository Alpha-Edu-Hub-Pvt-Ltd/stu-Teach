import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  StatusBar as RNStatusBar,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { haptics } from '@/utils/haptics';

const DEFAULT_ALPHYN_LOGO = require('../../assets/icon.png');

// ---------------------------------------------------------------------------
// Types & Defaults
// ---------------------------------------------------------------------------

export type BrandFeatures = Record<string, boolean>;

export interface BrandConfig {
  institutionId?: string | null;
  appName: string;
  tagline: string;
  logoUrl?: string | null;
  primaryColor: string;
  teacherPrimaryColor: string;
  accentColor: string;
  features?: BrandFeatures;
}

export interface BrandTheme extends BrandConfig {
  primary: string;
  primaryDark: string;
  primarySoft: string;
  primaryBorder: string;
  teacherPrimary: string;
  teacherDark: string;
  teacherSoft: string;
  teacherBorder: string;
  driverPrimary: string;
  driverDark: string;
  driverSoft: string;
  driverBorder: string;
  studentGradient: readonly [string, string, string];
  teacherGradient: readonly [string, string, string];
  driverGradient: readonly [string, string, string];
  surface: string;
  surfaceMuted: string;
  cardBg: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  success: string;
  successSoft: string;
  features: BrandFeatures;
}

export const DEFAULT_BRAND_CONFIG: BrandConfig = {
  institutionId: null,
  appName: 'Alphyn',
  tagline: 'Institutional Academic Gateway',
  logoUrl: null,
  primaryColor: '#0066FF',
  teacherPrimaryColor: '#059669',
  accentColor: '#0EA5E9',
  features: {},
};

// ---------------------------------------------------------------------------
// Color & Theme Tools
// ---------------------------------------------------------------------------

export function normalizeHex(hex: string | null | undefined, fallback = '#0066FF'): string {
  const raw = String(hex || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    const [, r, g, b] = raw;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = normalizeHex(hex).slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}

export function darkenHex(hex: string, amount = 0.16): string {
  const [r, g, b] = parseHexRgb(hex);
  const factor = Math.max(0, Math.min(1, 1 - amount));
  const toHex = (n: number) => Math.round(n * factor).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function lightenHex(hex: string, amount = 0.9): string {
  const [r, g, b] = parseHexRgb(hex);
  const t = Math.max(0, Math.min(1, amount));
  const toHex = (n: number) =>
    Math.round(n + (255 - n) * t)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function normalizeOptionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function readBuildTimeBrandConfig(): BrandConfig {
  const extraBrand = (
    Constants.expoConfig?.extra as { brand?: Partial<BrandConfig> } | undefined
  )?.brand;
  return {
    institutionId: normalizeOptionalString(extraBrand?.institutionId),
    appName:
      normalizeOptionalString(extraBrand?.appName) ||
      normalizeOptionalString(Constants.expoConfig?.name) ||
      DEFAULT_BRAND_CONFIG.appName,
    tagline: normalizeOptionalString(extraBrand?.tagline) || DEFAULT_BRAND_CONFIG.tagline,
    logoUrl: normalizeOptionalString(extraBrand?.logoUrl),
    primaryColor: normalizeHex(
      normalizeOptionalString(extraBrand?.primaryColor),
      DEFAULT_BRAND_CONFIG.primaryColor
    ),
    teacherPrimaryColor: normalizeHex(
      normalizeOptionalString(extraBrand?.teacherPrimaryColor),
      DEFAULT_BRAND_CONFIG.teacherPrimaryColor
    ),
    accentColor: normalizeHex(
      normalizeOptionalString(extraBrand?.accentColor),
      DEFAULT_BRAND_CONFIG.accentColor
    ),
    features:
      extraBrand?.features && typeof extraBrand.features === 'object'
        ? extraBrand.features
        : {},
  };
}

export function buildBrandTheme(config: BrandConfig): BrandTheme {
  const primary = normalizeHex(config.primaryColor, DEFAULT_BRAND_CONFIG.primaryColor);
  const teacherPrimary = normalizeHex(
    config.teacherPrimaryColor,
    DEFAULT_BRAND_CONFIG.teacherPrimaryColor
  );

  return {
    ...config,
    primaryColor: primary,
    teacherPrimaryColor: teacherPrimary,
    primary,
    primaryDark: darkenHex(primary, 0.16),
    primarySoft: lightenHex(primary, 0.91),
    primaryBorder: lightenHex(primary, 0.72),
    teacherPrimary,
    teacherDark: darkenHex(teacherPrimary, 0.16),
    teacherSoft: lightenHex(teacherPrimary, 0.91),
    teacherBorder: lightenHex(teacherPrimary, 0.72),
    driverPrimary: '#CA8A04',
    driverDark: '#A16207',
    driverSoft: '#FEF9C3',
    driverBorder: '#FDE047',
    studentGradient: [lightenHex(primary, 0.92), '#F8FAFC', '#FFFFFF'] as const,
    teacherGradient: [lightenHex(teacherPrimary, 0.92), '#F8FAFC', '#FFFFFF'] as const,
    driverGradient: ['#FEF9C3', '#FFFBEB', '#FFFFFF'] as const,
    surface: '#F8FAFC',
    surfaceMuted: '#F1F5F9',
    cardBg: '#FFFFFF',
    textPrimary: '#0F172A',
    textSecondary: '#334155',
    textMuted: '#64748B',
    border: '#E2E8F0',
    danger: '#DC2626',
    dangerSoft: '#FEF2F2',
    warning: '#D97706',
    warningSoft: '#FFFBEB',
    success: '#059669',
    successSoft: '#ECFDF5',
    features: config.features ?? {},
  };
}

// ---------------------------------------------------------------------------
// Context & Hooks
// ---------------------------------------------------------------------------

interface BrandThemeContextValue {
  theme: BrandTheme;
  setBrandConfig: (partial: Partial<BrandConfig>) => void;
  resetBrandConfig: () => void;
  isFeatureEnabled: (featureKey: string, defaultValue?: boolean) => boolean;
}

const DEFAULT_THEME = buildBrandTheme(DEFAULT_BRAND_CONFIG);

const BrandThemeContext = createContext<BrandThemeContextValue>({
  theme: DEFAULT_THEME,
  setBrandConfig: () => {},
  resetBrandConfig: () => {},
  isFeatureEnabled: (_key, defaultValue = true) => defaultValue,
});

export function BrandThemeProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<BrandConfig>(() => readBuildTimeBrandConfig());

  const setBrandConfig = useCallback((partial: Partial<BrandConfig>) => {
    setConfig((prev) => ({
      ...prev,
      ...partial,
      institutionId:
        partial.institutionId !== undefined
          ? normalizeOptionalString(partial.institutionId)
          : prev.institutionId,
      appName: normalizeOptionalString(partial.appName) || prev.appName,
      tagline: normalizeOptionalString(partial.tagline) || prev.tagline,
      logoUrl:
        partial.logoUrl !== undefined
          ? normalizeOptionalString(partial.logoUrl)
          : prev.logoUrl,
      primaryColor: partial.primaryColor
        ? normalizeHex(partial.primaryColor, prev.primaryColor)
        : prev.primaryColor,
      teacherPrimaryColor: partial.teacherPrimaryColor
        ? normalizeHex(partial.teacherPrimaryColor, prev.teacherPrimaryColor)
        : prev.teacherPrimaryColor,
      accentColor: partial.accentColor
        ? normalizeHex(partial.accentColor, prev.accentColor)
        : prev.accentColor,
      features: partial.features ? { ...prev.features, ...partial.features } : prev.features,
    }));
  }, []);

  const resetBrandConfig = useCallback(() => {
    setConfig(readBuildTimeBrandConfig());
  }, []);

  const theme = useMemo(() => buildBrandTheme(config), [config]);

  const isFeatureEnabled = useCallback(
    (featureKey: string, defaultValue = true) => {
      if (Object.prototype.hasOwnProperty.call(theme.features, featureKey)) {
        return Boolean(theme.features[featureKey]);
      }
      return defaultValue;
    },
    [theme.features]
  );

  const value = useMemo(
    () => ({ theme, setBrandConfig, resetBrandConfig, isFeatureEnabled }),
    [isFeatureEnabled, resetBrandConfig, setBrandConfig, theme]
  );

  return <BrandThemeContext.Provider value={value}>{children}</BrandThemeContext.Provider>;
}

export function useBrandTheme(): BrandTheme {
  return useContext(BrandThemeContext).theme;
}

export function useBrandControls() {
  return useContext(BrandThemeContext);
}

export function useFeatureFlag(featureKey: string, defaultValue = true): boolean {
  return useContext(BrandThemeContext).isFeatureEnabled(featureKey, defaultValue);
}

export interface InstitutionBrandPayload {
  id?: string;
  app_display_name?: string | null;
  name?: string | null;
  logo_url?: string | null;
  primary_color?: string | null;
  teacher_primary_color?: string | null;
  tagline?: string | null;
  features?: Record<string, boolean> | null;
}

export function useSyncInstitutionBrand(
  institution: InstitutionBrandPayload | null | undefined,
  fallbackName?: string | null,
  tenantId?: string | null
) {
  const { setBrandConfig } = useBrandControls();
  const resolvedName =
    institution?.app_display_name?.trim() ||
    (fallbackName && fallbackName !== '—' ? fallbackName.trim() : '') ||
    '';

  useEffect(() => {
    if (!resolvedName && !institution?.primary_color && !institution?.logo_url) {
      return;
    }
    setBrandConfig({
      institutionId: institution?.id ?? tenantId ?? null,
      ...(resolvedName ? { appName: resolvedName } : {}),
      ...(institution?.logo_url !== undefined ? { logoUrl: institution.logo_url } : {}),
      ...(institution?.primary_color ? { primaryColor: institution.primary_color } : {}),
      ...(institution?.teacher_primary_color
        ? { teacherPrimaryColor: institution.teacher_primary_color }
        : {}),
      ...(institution?.tagline ? { tagline: institution.tagline } : {}),
      ...(institution?.features ? { features: institution.features } : {}),
    });
  }, [
    institution?.features,
    institution?.id,
    institution?.logo_url,
    institution?.primary_color,
    institution?.tagline,
    institution?.teacher_primary_color,
    resolvedName,
    setBrandConfig,
    tenantId,
  ]);
}

export function useRoleAccent(role: 'STUDENT' | 'TEACHER' | 'DRIVER' = 'STUDENT'): {
  primary: string;
  dark: string;
  soft: string;
  border: string;
  gradient: readonly [string, string, string];
} {
  const theme = useBrandTheme();
  if (role === 'DRIVER') {
    return {
      primary: theme.driverPrimary,
      dark: theme.driverDark,
      soft: theme.driverSoft,
      border: theme.driverBorder,
      gradient: theme.driverGradient,
    };
  }
  if (role === 'TEACHER') {
    return {
      primary: theme.teacherPrimary,
      dark: theme.teacherDark,
      soft: theme.teacherSoft,
      border: theme.teacherBorder,
      gradient: theme.teacherGradient,
    };
  }
  return {
    primary: theme.primary,
    dark: theme.primaryDark,
    soft: theme.primarySoft,
    border: theme.primaryBorder,
    gradient: theme.studentGradient,
  };
}

// ---------------------------------------------------------------------------
// Reusable Branded UI Components
// ---------------------------------------------------------------------------

export function BrandLogo({
  size = 44,
  role = 'STUDENT',
  logoUrl,
  style,
}: {
  size?: number;
  role?: 'STUDENT' | 'TEACHER';
  logoUrl?: string | null;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useBrandTheme();
  const accent = useRoleAccent(role);
  const rawUrl = logoUrl !== undefined ? logoUrl : theme.logoUrl;
  const resolvedUrl = normalizeOptionalString(rawUrl);
  const isRemoteLogo = Boolean(resolvedUrl && /^https?:\/\//i.test(resolvedUrl));
  const radius = Math.round(size * 0.28);

  const resolvedSource = isRemoteLogo && resolvedUrl ? { uri: resolvedUrl } : DEFAULT_ALPHYN_LOGO;

  return (
    <View
      style={[
        styles.logoFrame,
        {
          width: size,
          height: size,
          borderRadius: radius,
          borderColor: accent.border,
        },
        style,
      ]}
    >
      <Image
        source={resolvedSource}
        style={{ width: size - 4, height: size - 4, borderRadius: Math.max(4, radius - 2) }}
        resizeMode="contain"
      />
    </View>
  );
}

export function BrandButton({
  label,
  onPress,
  role = 'STUDENT',
  variant = 'primary',
  loading = false,
  disabled = false,
  icon,
  style,
  textStyle,
}: {
  label: string;
  onPress: () => void;
  role?: 'STUDENT' | 'TEACHER';
  variant?: 'primary' | 'soft' | 'outline';
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}) {
  const accent = useRoleAccent(role);
  const isDisabled = disabled || loading;

  const bg =
    variant === 'primary'
      ? accent.primary
      : variant === 'soft'
        ? accent.soft
        : '#FFFFFF';
  const fg = variant === 'primary' ? '#FFFFFF' : accent.primary;

  return (
    <AnimatedPressable
      onPress={onPress}
      disabled={isDisabled}
      scaleTo={0.97}
      style={[
        styles.btnBase,
        {
          backgroundColor: bg,
          borderColor: variant === 'outline' ? accent.border : 'transparent',
          borderWidth: variant === 'outline' ? 1 : 0,
          opacity: isDisabled ? 0.65 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <>
          {icon}
          <Text style={[styles.btnText, { color: fg }, textStyle]}>{label}</Text>
        </>
      )}
    </AnimatedPressable>
  );
}

export function BrandHeader({
  title,
  subtitle,
  onBack,
  fallbackRoute = '/(student)/(tabs)/home',
  rightElement,
  style,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  fallbackRoute?: string;
  rightElement?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  const statusBarHeight =
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? insets.top) : insets.top;
  const topPadding = Math.max(statusBarHeight, insets.top) + 10;

  return (
    <View style={[styles.headerRow, { paddingTop: topPadding }, style]}>
      <AnimatedPressable
        onPress={() => {
          void haptics.selection();
          if (onBack) {
            onBack();
          } else if (router.canGoBack()) {
            router.back();
          } else {
            router.replace(fallbackRoute as never);
          }
        }}
        style={styles.backBtn}
      >
        <ArrowLeft size={20} color="#0F172A" strokeWidth={2.4} />
      </AnimatedPressable>

      <View style={styles.headerCenter}>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
        {Boolean(subtitle) && (
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        )}
      </View>

      {rightElement ?? <View style={styles.headerSpacer} />}
    </View>
  );
}

export function BrandBadge({
  label,
  role = 'STUDENT',
  variant = 'soft',
  style,
}: {
  label: string;
  role?: 'STUDENT' | 'TEACHER';
  variant?: 'soft' | 'solid' | 'outline';
  style?: StyleProp<ViewStyle>;
}) {
  const accent = useRoleAccent(role);
  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor:
            variant === 'solid'
              ? accent.primary
              : variant === 'soft'
                ? accent.soft
                : '#FFFFFF',
          borderColor: variant === 'outline' ? accent.border : 'transparent',
          borderWidth: variant === 'outline' ? 1 : 0,
        },
        style,
      ]}
    >
      <Text
        style={[
          styles.badgeText,
          { color: variant === 'solid' ? '#FFFFFF' : accent.primary },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export function BrandCard({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function BrandScreenBackground({
  role = 'STUDENT',
}: {
  role?: 'STUDENT' | 'TEACHER' | 'DRIVER';
}) {
  const accent = useRoleAccent(role);
  return (
    <LinearGradient
      colors={accent.gradient}
      locations={[0, 0.35, 1]}
      style={StyleSheet.absoluteFill}
    />
  );
}

const styles = StyleSheet.create({
  logoFrame: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  btnBase: {
    height: 50,
    borderRadius: 14,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
    fontWeight: '500',
  },
  headerSpacer: {
    width: 40,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
});
