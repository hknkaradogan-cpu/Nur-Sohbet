import type { ExpoConfig } from 'expo/config';
// APP_VARIANT=user  -> NUR SOHBET (herkes)      APP_VARIANT=admin -> NUR SOHBET Yönetici (yalnızca ekip)
const admin = process.env.APP_VARIANT === 'admin';
const ver = require('./surum.json')[admin ? 'admin' : 'user'] as { version: string; code: number };
const config: ExpoConfig = {
  name: admin ? 'Nur Sohbet Yönetici' : 'Nur Sohbet',
  slug: 'nur-sohbet',
  scheme: admin ? 'nursohbetstudyo' : 'nursohbet',
  version: ver.version,
  orientation: 'portrait',
  userInterfaceStyle: 'dark',
  backgroundColor: '#0a1530',
  icon: admin ? './assets/icon-admin.png' : './assets/icon-user.png',
  android: {
    package: admin ? 'com.nursohbet.studyo' : 'com.nursohbet.app',
    versionCode: ver.code,
    adaptiveIcon: { foregroundImage: admin ? './assets/icon-admin.png' : './assets/icon-user.png', backgroundColor: '#0a1530' },
    permissions: ['android.permission.REQUEST_INSTALL_PACKAGES', 'android.permission.POST_NOTIFICATIONS'],
    blockedPermissions: ['CAMERA', 'SYSTEM_ALERT_WINDOW', 'READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE', ...(admin ? ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION'] : [])].map((p) => `android.permission.${p}`),
    allowBackup: false,
  },
  ios: { bundleIdentifier: admin ? 'com.nursohbet.studyo' : 'com.nursohbet.app', supportsTablet: true, buildNumber: String(ver.code) },
  web: { bundler: 'metro', output: 'single', favicon: admin ? './assets/icon-admin.png' : './assets/icon-user.png' },
  experiments: { baseUrl: process.env.WEB_BASE || '' },
  plugins: [
    ['expo-audio', { recordAudioAndroid: true, enableBackgroundPlayback: true, enableBackgroundRecording: true,
      microphonePermission: 'Canlı yayında sesini iletmek için mikrofon kullanılır.' }],
    ['expo-splash-screen', { image: admin ? './assets/mark.png' : './assets/splash-user.png', imageWidth: 190, backgroundColor: '#0a1530' }],
    ['expo-notifications', { icon: './assets/notif.png', color: '#dcb35a' }],
    ['expo-build-properties', { android: { enableMinifyInReleaseBuilds: true, enableShrinkResourcesInReleaseBuilds: true, usesCleartextTraffic: !!process.env.TEST_BUILD } }],
    ...(admin ? [] : [['expo-location', { locationWhenInUsePermission: 'Ezan vakitleri ve kıble, bulunduğun yere göre hesaplanır.' }] as [string, object]]),
    'expo-font', 'expo-asset', 'expo-web-browser', 'expo-background-task',
  ],
};
export default config;
