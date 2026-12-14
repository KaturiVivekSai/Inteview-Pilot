import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile as updateFirebaseAuthProfile,
  signOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  googleProvider,
  getUserProfile,
  createUserProfile,
} from '../lib/firebase';
import type { UserProfile, InterviewConfig } from '../types';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  emailVerified: boolean;
  pendingConfig: InterviewConfig | null;
  setPendingConfig: (cfg: InterviewConfig | null) => void;
  refreshProfile: () => Promise<void>;
  refreshAuthUser: () => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string, targetRole: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [pendingConfig, setPendingConfig] = useState<InterviewConfig | null>(null);

  const loadOrCreateProfile = useCallback(async (firebaseUser: User, fallbackRole = 'Software Engineer') => {
    try {
      const existing = await getUserProfile(firebaseUser.uid);
      if (existing) {
        setProfile(existing);
        return;
      }
      if (firebaseUser.emailVerified) {
        const created = await createUserProfile({
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Candidate',
          email: firebaseUser.email || '',
          targetRole: fallbackRole,
          experienceLevel: 'Student / B.Tech',
          organization: '',
          bio: '',
          consentAudioVideo: false,
          preferredMode: 'Text',
        });
        setProfile(created);
      } else {
        setProfile({
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Candidate',
          email: firebaseUser.email || '',
          targetRole: fallbackRole,
          experienceLevel: 'Student / B.Tech',
          organization: '',
          bio: '',
          consentAudioVideo: false,
          preferredMode: 'Text',
        });
      }
    } catch (err) {
      console.error('Error loading user profile:', err);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        await loadOrCreateProfile(firebaseUser);
      } else {
        setProfile(null);
        setPendingConfig(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadOrCreateProfile]);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    await loadOrCreateProfile(auth.currentUser);
  }, [loadOrCreateProfile]);

  const refreshAuthUser = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const updated = auth.currentUser;
    setUser(updated);
    if (updated) {
      await loadOrCreateProfile(updated);
    }
  }, [loadOrCreateProfile]);

  const loginWithGoogle = useCallback(async () => {
    const result = await signInWithPopup(auth, googleProvider);
    await loadOrCreateProfile(result.user);
  }, [loadOrCreateProfile]);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      const result = await signInWithEmailAndPassword(auth, email.trim(), password);
      await loadOrCreateProfile(result.user);
    },
    [loadOrCreateProfile]
  );

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string, targetRole: string) => {
      const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateFirebaseAuthProfile(result.user, { displayName: name.trim() });
      try {
        await sendEmailVerification(result.user);
      } catch (err) {
        console.warn('Verification email could not be sent automatically:', err);
      }
      await loadOrCreateProfile(result.user, targetRole);
    },
    [loadOrCreateProfile]
  );

  const requestPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setPendingConfig(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        emailVerified: Boolean(user?.emailVerified),
        pendingConfig,
        setPendingConfig,
        refreshProfile,
        refreshAuthUser,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        requestPasswordReset,
        resendVerificationEmail,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
