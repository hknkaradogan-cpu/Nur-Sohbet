import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import React from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { IconName } from './icons';
import { c, Icon, T } from './ui';
export const tabBar = (icons: Record<string, IconName>, top?: (sekme: string) => React.ReactNode, badge?: Record<string, number>) => function Bar({ state, navigation }: BottomTabBarProps) {
  const i = useSafeAreaInsets(); const e = useWindowDimensions();
  if (e.width > e.height && e.height < 560) return null; // yatay telefonda ekranın tamamı yayın konsolunundur
  return <View style={{ backgroundColor: '#0d1a38' }}><View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>{top?.(state.routes[state.index].name)}<View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: '#4d4228', paddingBottom: i.bottom }}>
    {state.routes.map((r, n) => { if (!icons[r.name]) return null; const on = state.index === n; const k = on ? c.goldL : '#8e9ab3'; const b = badge?.[r.name]; return <Pressable key={r.key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={r.name} onPress={() => { const e = navigation.emit({ type: 'tabPress', target: r.key, canPreventDefault: true }); if (!on && !e.defaultPrevented) navigation.navigate(r.name); }} style={{ flex: 1, height: 60, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
      <Icon n={icons[r.name]} s={24} k={k} /><T s={11} w={on ? 700 : 500} k={k}>{r.name}</T>{b ? <View style={{ position: 'absolute', top: 5, left: '56%', minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#b93227', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><T s={11} w={700} k="#fff">{b > 99 ? '99+' : b}</T></View> : null}</Pressable>; })}</View></View></View>;
};
