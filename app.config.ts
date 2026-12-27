import fs from 'node:fs';
import path from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';

interface TenantConfig {
  name: string;
  slug: string;
  scheme: string;
  iosBundleId: string;
  androidPackage: string;
  googleServicesFile?: string;
  icon: string;
  adaptiveIcon: {
    backgroundColor: string;
    foregroundImage: string;
    backgroundImage: string;
    monochromeImage: string;
  };
  splash: {
    image: string;
    backgroundColor: string;
  };
  notificationIcon: string;
  notificationColor: string;
  brand: {
    institutionId: string | null;
    appName: string;
    tagline: string;
    logoUrl: string | null;
    primaryColor: string;
    teacherPrimaryColor: string;
    accentColor: string;
  };
}

function loadTenantConfig(): TenantConfig {
  const tenantSlug = (process.env.APP_TENANT || 'alphyn').trim().toLowerCase();
  const tenantPath = path.join(__dirname, 'tenants', tenantSlug, 'config.json');
  const fallbackPath = path.join(__dirname, 'tenants', 'alphyn', 'config.json');
  const targetPath = fs.existsSync(tenantPath) ? tenantPath : fallbackPath;
  return JSON.parse(fs.readFileSync(targetPath, 'utf8')) as TenantConfig;
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const tenant = loadTenantConfig();

  return {
    ...config,
    name: tenant.name,
    slug: tenant.slug,
    scheme: tenant.scheme,
    version: '2.1.0',
    orientation: 'default',
    icon: tenant.icon,
    userInterfaceStyle: 'light',
    ios: {
      supportsTablet: true,
      bundleIdentifier: tenant.iosBundleId,
      buildNumber: '7',
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        NSFaceIDUsageDescription: `${tenant.brand.appName} uses Face ID to quickly unlock your active student or faculty session.`,
        LSApplicationQueriesSchemes: ['upi', 'tez', 'phonepe', 'paytmmp', 'gpay', 'bhim'],
      },
    },
    android: {
      package: tenant.androidPackage,
      versionCode: 7,
      ...(tenant.googleServicesFile &&
      fs.existsSync(path.join(__dirname, tenant.googleServicesFile))
        ? { googleServicesFile: tenant.googleServicesFile }
        : {}),
      softwareKeyboardLayoutMode: 'resize',
      allowBackup: false,
      blockedPermissions: ['android.permission.RECORD_AUDIO'],
      permissions: [
        'INTERNET',
        'ACCESS_NETWORK_STATE',
        'POST_NOTIFICATIONS',
        'VIBRATE',
        'NFC',
      ],
      adaptiveIcon: tenant.adaptiveIcon,
      predictiveBackGestureEnabled: false,
    },
    runtimeVersion: {
      policy: 'appVersion',
    },
    updates: {
      enabled: true,
      url: 'https://u.expo.dev/46ced145-056d-4398-83f2-267d6be3df82',
      fallbackToCacheTimeout: 0,
    },
    web: {
      bundler: 'metro',
      favicon: './assets/favicon.png',
    },
    plugins: [
      'expo-router',
      'expo-secure-store',
      [
        'expo-notifications',
        {
          icon: tenant.notificationIcon,
          color: tenant.notificationColor,
        },
      ],
      [
        'expo-splash-screen',
        {
          image: tenant.splash.image,
          imageWidth: 200,
          resizeMode: 'contain',
          backgroundColor: tenant.splash.backgroundColor,
        },
      ],
      [
        'expo-local-authentication',
        {
          faceIDPermission: `Allow ${tenant.brand.appName} to use Face ID to unlock your session.`,
        },
      ],
      'expo-updates',
      [
        'expo-build-properties',
        {
          android: {
            enableMinifyInReleaseBuilds: true,
            enableShrinkResourcesInReleaseBuilds: true,
            enablePngCrunchInReleaseBuilds: true,
            extraProguardRules: [
              '-keep class in.alphaeduhub.mobile.** { *; }',
              '-keep class expo.modules.** { *; }',
              '-keep class com.reactnativecommunity.** { *; }',
              '-keep class community.revteltech.nfc.** { *; }',
            ].join('\n'),
          },
          ios: {
            useFrameworks: 'static',
          },
        },
      ],
      '@react-native-community/datetimepicker',
      'expo-sharing',
      'react-native-nfc-manager',
      [
        '@sentry/react-native',
        {
          organization: 'alpha-edu-hub',
          project: 'alphyn-mobile',
        },
      ],
      'expo-status-bar',
      './plugins/withUpiQueries.js',
    ],
    experiments: {
      typedRoutes: true,
    },
    extra: {
      router: {
        asyncRoutes: {
          web: true,
        },
      },
      eas: {
        projectId: '46ced145-056d-4398-83f2-267d6be3df82',
      },
      apiUrl: (process.env.EXPO_PUBLIC_API_URL || 'https://alphaeduhub.in').trim(),
      supabaseUrl: (process.env.EXPO_PUBLIC_SUPABASE_URL || '').trim(),
      supabaseAnonKey: (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '').trim(),
      brand: {
        appName: tenant.brand.appName,
        tagline: tenant.brand.tagline,
        primaryColor: tenant.brand.primaryColor,
        teacherPrimaryColor: tenant.brand.teacherPrimaryColor,
        accentColor: tenant.brand.accentColor,
        ...(tenant.brand.institutionId ? { institutionId: tenant.brand.institutionId } : {}),
        ...(tenant.brand.logoUrl ? { logoUrl: tenant.brand.logoUrl } : {}),
      },
    },
    owner: 'ansh64s-team',
  };
};
