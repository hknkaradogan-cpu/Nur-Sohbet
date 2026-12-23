import { Alert, Platform } from 'react-native';
export function sor(title: string, body: string, ok: string, fn: () => void) { if (Platform.OS === 'web') { if (window.confirm(`${title}\n${body}`)) fn(); } else Alert.alert(title, body, [{ text: 'Vazgeç', style: 'cancel' }, { text: ok, style: 'destructive', onPress: fn }]); }
