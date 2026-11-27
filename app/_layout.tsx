import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { auth } from '../firebaseConfig';
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';

export default function RootLayout() {
  useEffect(() => {
    // This is the original anonymous auth logic. We can keep it for now.
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) {
        signInAnonymously(auth).catch((error) => {
          console.error('Anonymous sign-in error:', error);
        });
      }
    });
    return () => unsubscribe();
  }, []);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="SplashScreen" />
      <Stack.Screen name="WelcomeScreen" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="Photo360Screen" />
    </Stack>
  );
}
