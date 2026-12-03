import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import firebaseConfig from '../../firebase-applet-config.json';
import { ADMIN_EMAIL, auth, googleProvider } from '../firebase';
import { Language } from '../i18n/translations';
import { syncAuthenticatedUserProfile } from '../utils/analytics';
import { syncUserProgressOnLogin } from '../utils/cloudSync';

type AuthContextValue = {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  isSigningIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function formatGoogleAuthError(error: unknown, lang: Language): string | null {
  const errObj = error as { code?: string; message?: string } | undefined;
  const code = errObj?.code ?? '';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return null;
  }

  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  if (code === 'auth/unauthorized-domain') {
    return lang === 'en'
      ? `Domain "${host}" is not authorized in Firebase project "${firebaseConfig.projectId}" (Authentication → Settings → Authorized domains).`
      : `El dominio "${host}" no está autorizado en el proyecto Firebase "${firebaseConfig.projectId}". Agrégalo (sin https://) en Authentication → Settings → Authorized domains.`;
  }

  if (code === 'auth/popup-blocked') {
    return lang === 'en'
      ? 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.'
      : 'El navegador bloqueó la ventana emergente de Google. Permite las ventanas emergentes para este sitio e inténtalo de nuevo.';
  }

  if (code === 'auth/operation-not-allowed') {
    return lang === 'en'
      ? 'Google sign-in is not enabled in Firebase Authentication for this project.'
      : 'El inicio de sesión con Google no está habilitado en Firebase Authentication para este proyecto.';
  }

  if (code === 'auth/network-request-failed') {
    return lang === 'en'
      ? 'Network error connecting to Google. Check your internet connection.'
      : 'Error de red al conectar con Google. Revisa tu conexión a internet.';
  }

  const detail = code || errObj?.message || 'unknown';
  return lang === 'en'
    ? `Could not sign in with Google (${detail}). Please try again.`
    : `No se pudo iniciar sesión con Google (${detail}). Inténtalo de nuevo.`;
}

export const AuthProvider: React.FC<{
  lang: Language;
  children: React.ReactNode;
}> = ({ lang, children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const langRef = useRef<Language>(lang);

  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser && nextUser.emailVerified) {
        void syncAuthenticatedUserProfile(nextUser, langRef.current).catch((err) => {
          console.warn('Could not sync user profile:', err);
        });
        void syncUserProgressOnLogin(nextUser.uid).catch((err) => {
          console.warn('Could not sync user progress:', err);
        });
      }
    });
    return () => unsubscribe();
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signingInRef = useRef(false);

  const signInWithGoogle = useCallback(async () => {
    if (signingInRef.current) return null;
    signingInRef.current = true;
    setIsSigningIn(true);
    setAuthError(null);
    try {
      auth.languageCode = langRef.current;
      const result = await signInWithPopup(auth, googleProvider);
      return result.user;
    } catch (error) {
      const code = (error as { code?: string } | undefined)?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return null;
      }
      console.error('Firebase Google Sign-In error:', error);
      const formatted = formatGoogleAuthError(error, langRef.current);
      if (formatted) {
        setAuthError(formatted);
      }
      return null;
    } finally {
      signingInRef.current = false;
      setIsSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const isAdmin = Boolean(user?.emailVerified && user.email === ADMIN_EMAIL);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        isSigningIn,
        authError,
        clearAuthError,
        signInWithGoogle,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
