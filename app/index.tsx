import { Redirect } from 'expo-router';

/**
 * This is the entry point of the app. 
 * It redirects the user to the SplashScreen.
 */
export default function Index() {
  return <Redirect href="/SplashScreen" />;
}
