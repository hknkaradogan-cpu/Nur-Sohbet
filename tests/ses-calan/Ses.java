package test.ses;
import android.app.*; import android.content.*; import android.media.*; import android.os.*; import android.widget.TextView;
/** Sınama için küçük bir müzik uygulaması: 900 Hz ton çalar. Gerçek müzik uygulamaları gibi ses önceliği ister, önceliği yitirirse durur. */
public class Ses extends Activity {
  protected void onCreate(Bundle b) { super.onCreate(b); TextView t = new TextView(this); t.setText("Sınama müziği"); t.setPadding(60, 200, 60, 60); setContentView(t); startForegroundService(new Intent(this, Calar.class)); }
  public static class Calar extends Service {
    volatile boolean calis = true, sus = false;
    public IBinder onBind(Intent i) { return null; }
    public int onStartCommand(Intent i, int f, int id) {
      NotificationManager n = getSystemService(NotificationManager.class); n.createNotificationChannel(new NotificationChannel("s", "Ses", NotificationManager.IMPORTANCE_LOW));
      startForeground(1, new Notification.Builder(this, "s").setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("Sınama müziği").build());
      AudioAttributes a = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
      AudioManager m = getSystemService(AudioManager.class);
      int s = m.requestAudioFocus(new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(a).setOnAudioFocusChangeListener(d -> { sus = d < 0; android.util.Log.i("nur-sinama", getPackageName() + (d < 0 ? " DURDU " : " SURUYOR ") + d); }).build());
      android.util.Log.i("nur-sinama", getPackageName() + " CALIYOR " + s);
      new Thread(() -> { int r = 44100, k = AudioTrack.getMinBufferSize(r, 12, 2) * 2; AudioTrack t = new AudioTrack.Builder().setAudioAttributes(a).setAudioFormat(new AudioFormat.Builder().setSampleRate(r).setChannelMask(12).setEncoding(2).build()).setBufferSizeInBytes(k).build(); t.play(); short[] v = new short[2048]; double p = 0;
        while (calis) { for (int j = 0; j < v.length; j += 2) { v[j] = v[j + 1] = (short) (sus ? 0 : Math.sin(p) * 9000); p += 2 * Math.PI * 900 / r; } t.write(v, 0, v.length); } t.release(); }).start();
      return START_NOT_STICKY; }
    public void onDestroy() { calis = false; }
  }
}
