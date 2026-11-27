import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { initializeAuth, getReactNativePersistence } from 'firebase/auth';
import ReactNativeAsyncStorage from '@react-native-async-storage/async-storage';

// TODO: Replace the following with your app's Firebase project configuration
// See: https://firebase.google.com/docs/web/learn-more#config-object
const firebaseConfig = {
  apiKey: "AIzaSyCx0U9W9WRkY-NgDrSvnC9j86wWZLCcET8",
  authDomain: "motupe360-adccb.firebaseapp.com",
  projectId: "motupe360-adccb",
  storageBucket: "motupe360-adccb.firebasestorage.app",
  messagingSenderId: "314493784941",
  appId: "1:314493784941:web:5ea97ead5fd0737f124064",
  measurementId: "G-W2ELT5V7K9"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase services
const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(ReactNativeAsyncStorage)
});
const firestore = getFirestore(app);

export { app, auth, firestore };
