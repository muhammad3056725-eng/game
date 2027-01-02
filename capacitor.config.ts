// Capacitor packaging config (see BUILDING.md). Kept dependency-free so the
// web/APK build works without Capacitor installed; `npx cap` reads this shape.
const config = {
  appId: 'com.moonforge.apex',
  appName: 'Project Apex',
  webDir: 'dist',
  backgroundColor: '#090b0f',
  android: { allowMixedContent: false },
};
export default config;
