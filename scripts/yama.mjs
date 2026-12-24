// npm kurulumundan sonra çalışır. expo-audio 58: kayıt servisi, bekleyen iş kaydedilmeden bağlanırsa (hızlı telefonlarda)
// bağlantı 5 sn sonra "kurulamadı" sayılıyor ve mikrofon açılmıyor. Bekleyen işi servisi başlatmadan ÖNCE kaydeder.
import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../node_modules/expo-audio/android/src/main/java/expo/modules/audio/service/AudioRecordingServiceConnection.kt', import.meta.url);
const eski = `        val serviceRunning = startServiceAndBind(appContext, reactContext, this, AudioRecordingService::class.java, AudioRecordingService.ACTION_START_RECORDING)

        if (!serviceRunning) {
          continuation.resumeWithException(AudioRecordingServiceException("Failed to start the recording service"))
          return@suspendCoroutine
        }

        transitionToState(ServiceBindingState.BINDING)
        bindingContinuation = continuation
        // Without a timeout, the promise would never settle if the system never calls back.
        startBindingTimeout()
`;
const yeni = `        // yama: bekleyen iş önce kaydedilir, yoksa onServiceConnected ondan önce gelebilir
        transitionToState(ServiceBindingState.BINDING)
        synchronized(this) { bindingContinuation = continuation }
        startBindingTimeout()
        val serviceRunning = try {
          startServiceAndBind(appContext, reactContext, this, AudioRecordingService::class.java, AudioRecordingService.ACTION_START_RECORDING)
        } catch (e: Exception) {
          false
        }

        if (!serviceRunning) {
          cancelBindingTimeout()
          transitionToState(ServiceBindingState.FAILED)
          takeBindingContinuation()?.resumeWithException(AudioRecordingServiceException("Failed to start the recording service"))
          return@suspendCoroutine
        }
`;
const s = readFileSync(p, 'utf8');
if (s.includes('// yama:')) process.exit(0);
if (!s.includes(eski)) { console.error('yama: expo-audio değişmiş, scripts/yama.mjs gözden geçirilmeli'); process.exit(1); }
writeFileSync(p, s.replace(eski, yeni)); console.log('yama: expo-audio kayıt servisi düzeltildi');
