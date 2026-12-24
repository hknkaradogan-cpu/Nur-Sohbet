import { Cinzel_700Bold } from '@expo-google-fonts/cinzel/700Bold';
import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_500Medium } from '@expo-google-fonts/figtree/500Medium';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { AmiriQuran_400Regular } from '@expo-google-fonts/amiri-quran/400Regular';
import { RobotoCondensed_500Medium } from '@expo-google-fonts/roboto-condensed/500Medium';
import { RobotoCondensed_700Bold } from '@expo-google-fonts/roboto-condensed/700Bold';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './auth';
import { c, ToastHost } from './ui';
void SplashScreen.preventAutoHideAsync().catch(() => {});
const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: c.bg, card: c.bg, primary: c.gold, text: c.text, border: c.line } };
export function Root({ children }: { children: React.ReactNode }) {
  const [ok, err] = useFonts({ Cinzel_700Bold, Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, AmiriQuran_400Regular, RobotoCondensed_500Medium, RobotoCondensed_700Bold });
  useEffect(() => { if (ok || err) void SplashScreen.hideAsync().catch(() => {}); }, [ok, err]);
  if (!ok && !err) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return <SafeAreaProvider><StatusBar style="light" /><AuthProvider><NavigationContainer theme={theme} documentTitle={{ enabled: false }}><ToastHost>{children}</ToastHost></NavigationContainer></AuthProvider></SafeAreaProvider>;
}
