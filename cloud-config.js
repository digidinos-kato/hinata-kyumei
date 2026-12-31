/* クラウド保存（Firebase）の接続設定。
   firebase が null の間は、ログイン機能を出さず、これまでどおり端末の中だけに記録を保存する。
   設定の手順は docs/ログイン設定手順.md を見る。
   ここに書く apiKey などは公開してよい値（Firebase の仕様）。パスワードや秘密鍵は書かない。 */
window.HINATA_CLOUD = {
  firebase: {
    apiKey: 'AIzaSyB1jU6Jz__FfEDmtK2hdcmVNk-1DFX1U8g',
    authDomain: 'hinata-kyumei.firebaseapp.com',
    projectId: 'hinata-kyumei',
    storageBucket: 'hinata-kyumei.firebasestorage.app',
    messagingSenderId: '675473490003',
    appId: '1:675473490003:web:f56398e8d4f0b267d406a6'
  },
  /* ログインIDの後ろに付ける文字。Firebase のユーザーは「ID@hinata.example」で登録する */
  idDomain: 'hinata.example',
  sdk: 'https://www.gstatic.com/firebasejs/13.5.1/'
};
