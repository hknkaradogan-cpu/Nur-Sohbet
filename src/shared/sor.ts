import { Alert, Platform } from 'react-native';
let acik = false; // çift dokunuş aynı soruyu iki kez açmasın
/** Onay sorusu. "ok" düğmesine basılırsa işi yapar. */
export function sor(title: string, body: string, ok: string, fn: () => void) {
  if (Platform.OS === 'web') { if (window.confirm(`${title}\n${body}`)) fn(); return; }
  if (acik) return; acik = true; const kapat = () => { acik = false; };
  Alert.alert(title, body, [{ text: 'Vazgeç', style: 'cancel', onPress: kapat }, { text: ok, style: 'destructive', onPress: () => { kapat(); fn(); } }], { cancelable: true, onDismiss: kapat });
}
