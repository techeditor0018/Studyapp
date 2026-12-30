// Capacitor configuration template for Android packaging.
// Install @capacitor/core @capacitor/cli @capacitor/android before running `npx cap sync`.
const config = {
  appId: 'in.studydesk.cbsecompanion',
  appName: 'StudyDesk',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // When hosting the Express backend separately, set VITE_API_BASE_URL at build time
    // and add capacitor://localhost & https://localhost to backend ALLOWED_ORIGINS.
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    backgroundColor: '#F8F5EF',
  },
  plugins: {
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
  },
};

export default config;
