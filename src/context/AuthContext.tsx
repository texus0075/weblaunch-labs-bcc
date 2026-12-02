import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db, googleProvider, isFirebaseConfigured, loadRemoteWorkspaceFlags } from '../lib/firebase';
import { COLLECTIONS, formatFirebaseError } from '../services/collections';
import { claimWorkspaceOwner, resolveAndSyncUserAccess } from '../services/staffService';
import type { AppUserProfile, StaffInvite } from '../types/domain';

type AccessState =
  | 'loading'
  | 'signed_out'
  | 'claim_owner'
  | 'authorized'
  | 'not_invited'
  | 'deactivated'
  | 'unverified'
  | 'rules_missing'
  | 'config_error';

interface RemoteFlags {
  announcement: string;
  maxAudioKb: number;
  enableCloudStorageUploads: boolean;
}

interface AuthContextValue {
  firebaseUser: User | null;
  profile: AppUserProfile | null;
  accessState: AccessState;
  authError: string | null;
  remoteFlags: RemoteFlags;
  signInWithGoogle: () => Promise<void>;
  claimOwnerAccess: () => Promise<void>;
  logout: () => Promise<void>;
  isOwner: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AppUserProfile | null>(null);
  const [accessState, setAccessState] = useState<AccessState>(
    isFirebaseConfigured ? 'loading' : 'config_error'
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [remoteFlags, setRemoteFlags] = useState<RemoteFlags>({
    announcement: '',
    maxAudioKb: 650,
    enableCloudStorageUploads: false,
  });

  useEffect(() => {
    if (!isFirebaseConfigured) return;

    loadRemoteWorkspaceFlags().then(setRemoteFlags).catch(() => {});

    getRedirectResult(auth).catch((err) => {
      setAuthError(formatFirebaseError(err));
    });

    let inviteUnsub: (() => void) | null = null;

    const authUnsub = onAuthStateChanged(auth, async (user) => {
      if (inviteUnsub) {
        inviteUnsub();
        inviteUnsub = null;
      }

      setFirebaseUser(user);
      setAuthError(null);

      if (!user) {
        setProfile(null);
        setAccessState('signed_out');
        return;
      }

      setAccessState('loading');
      try {
        const result = await resolveAndSyncUserAccess(user);
        if (result.status !== 'authorized' || !result.profile) {
          setProfile(null);
          setAccessState(result.status);
          return;
        }

        setProfile(result.profile);
        setAccessState('authorized');

        const email = user.email?.trim().toLowerCase();
        if (email) {
          inviteUnsub = onSnapshot(
            doc(db, COLLECTIONS.invites, email),
            (snap) => {
              if (!snap.exists()) {
                setProfile(null);
                setAccessState('not_invited');
                return;
              }
              const invite = snap.data() as StaffInvite;
              if (invite.status !== 'active') {
                setProfile(null);
                setAccessState('deactivated');
                return;
              }
              setProfile((prev) =>
                prev
                  ? {
                      ...prev,
                      name: invite.name || prev.name,
                      phone: invite.phone || prev.phone,
                      role: invite.role,
                      status: invite.status,
                      permissions: invite.permissions || prev.permissions,
                    }
                  : prev
              );
            },
            () => {}
          );
        }
      } catch (err) {
        setAuthError(formatFirebaseError(err));
        setProfile(null);
        setAccessState('signed_out');
      }
    });

    return () => {
      authUnsub();
      if (inviteUnsub) inviteUnsub();
    };
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const anyErr = err as { code?: string };
      if (anyErr?.code === 'auth/popup-blocked') {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      setAuthError(formatFirebaseError(err));
    }
  };

  const claimOwnerAccess = async () => {
    if (!firebaseUser) return;
    setAuthError(null);
    setAccessState('loading');
    try {
      const ownerProfile = await claimWorkspaceOwner(firebaseUser);
      setProfile(ownerProfile);
      setAccessState('authorized');
    } catch (err) {
      setAuthError(formatFirebaseError(err));
      setAccessState('claim_owner');
    }
  };

  const logout = async () => {
    setProfile(null);
    await signOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        accessState,
        authError,
        remoteFlags,
        signInWithGoogle,
        claimOwnerAccess,
        logout,
        isOwner: profile?.role === 'owner',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
