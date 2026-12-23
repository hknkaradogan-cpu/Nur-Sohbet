import { registerRootComponent } from 'expo';
// Kullanıcı paketine yönetici kodu hiç girmez: bu koşul derleme sırasında çözülür.
let App;
if (process.env.EXPO_PUBLIC_VARIANT === 'admin') App = require('./src/admin/App').default;
else App = require('./src/user/App').default;
registerRootComponent(App);
