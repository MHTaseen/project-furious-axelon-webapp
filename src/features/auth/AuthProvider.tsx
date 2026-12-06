import * as React from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import type { ProfileRow } from '@/lib/database.types';
import { wipeOfflineDatabase } from '@/lib/offlineDb';
import { getSupabaseClient } from '@/lib/supabase';

export const SESSION_STARTED_KEY = 'fa_session_started_at';
export const ACTIVE_SHOP_KEY = 'fa_active_shop_id';
export const PASSWORD_RECOVERY_KEY = 'fa_password_recovery';
export const IDLE_LOCK_MS = 10 * 60 * 1000; // 10 minutes inactivity auto-lock
export const MAX_SESSION_MS = 12 * 60 * 60 * 1000; // 12 hours full sign-out

export type AuthLevel = 'aal1' | 'aal2' | null;

export interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: ProfileRow | null;
  aal: AuthLevel;
  hasVerifiedTotp: boolean;
  hasPin: boolean;
  pinLockedOut: boolean;
  isLocked: boolean;
  loading: boolean;
  isConfigured: boolean;
  needsMfaSetup: boolean;
  needsMfaVerify: boolean;
  isPasswordRecovery: boolean;
  clearPasswordRecovery: () => void;
  emailChangeConfirmed: boolean;
  clearEmailChangeConfirmed: () => void;
  deactivatedReason: boolean;
  clearDeactivatedReason: () => void;
  refreshAuth: () => Promise<void>;
  markLoginTimestamp: () => void;
  lockNow: () => void;
  unlockWithPin: (pin: string) => Promise<boolean>;
  unlockWithPassword: (password: string, captchaToken?: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  signOutAllDevices: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined);

function readPasswordRecoveryFlag(): boolean {
  try {
    if (window.sessionStorage.getItem(PASSWORD_RECOVERY_KEY) === '1') {
      return true;
    }
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const searchParams = new URLSearchParams(window.location.search);
    return hashParams.get('type') === 'recovery' || searchParams.get('type') === 'recovery';
  } catch {
    return false;
  }
}

function writePasswordRecoveryFlag(active: boolean): void {
  try {
    if (active) {
      window.sessionStorage.setItem(PASSWORD_RECOVERY_KEY, '1');
    } else {
      window.sessionStorage.removeItem(PASSWORD_RECOVERY_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function detectEmailChangeCallback(): boolean {
  try {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const searchParams = new URLSearchParams(window.location.search);
    const type = hashParams.get('type') ?? searchParams.get('type');
    const message = hashParams.get('message') ?? '';
    return type === 'email_change' || /email.*confirm|confirm.*email/i.test(message);
  } catch {
    return false;
  }
}

function readSessionStartedAt(): number | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STARTED_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeSessionStartedAt(ts: number): void {
  try {
    window.localStorage.setItem(SESSION_STARTED_KEY, String(ts));
  } catch {
    // Ignore storage errors
  }
}

function clearLocalSessionData(): void {
  try {
    window.localStorage.removeItem(SESSION_STARTED_KEY);
    window.localStorage.removeItem(ACTIVE_SHOP_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabase = getSupabaseClient();
  const queryClient = useQueryClient();

  const [session, setSession] = React.useState<Session | null>(null);
  const [profile, setProfile] = React.useState<ProfileRow | null>(null);
  const [aal, setAal] = React.useState<AuthLevel>(null);
  const [hasVerifiedTotp, setHasVerifiedTotp] = React.useState(false);
  const [hasPin, setHasPin] = React.useState(false);
  const [pinLockedOut, setPinLockedOut] = React.useState(false);
  const [isLocked, setIsLocked] = React.useState(false);
  const [loading, setLoading] = React.useState(() => supabase !== null);
  const [deactivatedReason, setDeactivatedReason] = React.useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = React.useState<boolean>(() =>
    readPasswordRecoveryFlag(),
  );
  const [emailChangeConfirmed, setEmailChangeConfirmed] = React.useState<boolean>(() =>
    detectEmailChangeCallback(),
  );

  const lastActivityRef = React.useRef<number>(0);

  const resetAuthState = React.useCallback(() => {
    setSession(null);
    setProfile(null);
    setAal(null);
    setHasVerifiedTotp(false);
    setHasPin(false);
    setPinLockedOut(false);
    setIsLocked(false);
    setIsPasswordRecovery(false);
    writePasswordRecoveryFlag(false);
    clearLocalSessionData();
    void wipeOfflineDatabase();
    queryClient.clear();
  }, [queryClient]);

  const signOut = React.useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut({ scope: 'local' });
    }
    resetAuthState();
  }, [supabase, resetAuthState]);

  const signOutAllDevices = React.useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut({ scope: 'global' });
    }
    resetAuthState();
  }, [supabase, resetAuthState]);

  const loadAccountDetails = React.useCallback(
    async (activeSession: Session | null) => {
      if (!supabase || !activeSession) {
        setSession(null);
        setProfile(null);
        setAal(null);
        setHasVerifiedTotp(false);
        setHasPin(false);
        setIsLocked(false);
        setLoading(false);
        return;
      }

      // Enforce 12-hour maximum session duration
      const startedAt = readSessionStartedAt();
      if (startedAt === null) {
        writeSessionStartedAt(Date.now());
      } else if (Date.now() - startedAt >= MAX_SESSION_MS) {
        await supabase.auth.signOut({ scope: 'local' });
        resetAuthState();
        setLoading(false);
        return;
      }

      const [profileRes, aalRes, factorsRes, pinRes] = await Promise.all([
        supabase
          .from('profiles')
          .select(
            'id, username, full_name, phone, role, is_active, deleted_at, deleted_by, created_at, updated_at, created_by',
          )
          .eq('id', activeSession.user.id)
          .maybeSingle(),
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        supabase.auth.mfa.listFactors(),
        supabase.rpc('has_app_pin'),
      ]);

      const fetchedProfile = profileRes.data;
      if (
        profileRes.error ||
        !fetchedProfile ||
        !fetchedProfile.is_active ||
        fetchedProfile.deleted_at !== null
      ) {
        // Deactivated, deleted, or unbootstrapped user -> immediately sign out
        setDeactivatedReason(true);
        await supabase.auth.signOut({ scope: 'local' });
        resetAuthState();
        setLoading(false);
        return;
      }

      const currentAal = aalRes.data?.currentLevel ?? null;
      const verifiedTotp =
        factorsRes.data?.totp.some((factor) => factor.status === 'verified') ?? false;
      const normalizedAal: AuthLevel =
        currentAal === 'aal2' ? 'aal2' : currentAal === 'aal1' ? 'aal1' : null;

      setSession(activeSession);
      setProfile(fetchedProfile);
      setAal(normalizedAal);
      setHasVerifiedTotp(verifiedTotp);
      setHasPin(pinRes.data === true);
      setDeactivatedReason(false);
      setLoading(false);
    },
    [supabase, resetAuthState],
  );

  const refreshAuth = React.useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    const { data } = await supabase.auth.getSession();
    await loadAccountDetails(data.session);
  }, [supabase, loadAccountDetails]);

  React.useEffect(() => {
    if (!supabase) {
      return;
    }

    let mounted = true;

    const initSession = async () => {
      // Support optional `token_hash` email links (recovery or email_change)
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const tokenHash = searchParams.get('token_hash');
        const linkType = searchParams.get('type');
        if (tokenHash && (linkType === 'recovery' || linkType === 'email_change')) {
          if (linkType === 'recovery') {
            writeSessionStartedAt(Date.now());
            writePasswordRecoveryFlag(true);
            if (mounted) setIsPasswordRecovery(true);
          } else {
            if (mounted) setEmailChangeConfirmed(true);
          }
          await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: linkType,
          });
          // Clean token_hash from the browser URL
          window.history.replaceState({}, document.title, window.location.pathname);
        } else if (readPasswordRecoveryFlag()) {
          // Ensure a stale 12h login timestamp never kills a fresh password recovery session
          writeSessionStartedAt(Date.now());
          writePasswordRecoveryFlag(true);
          if (mounted) setIsPasswordRecovery(true);
        }
      } catch {
        // Fallback to standard getSession() handling
      }

      const { data } = await supabase.auth.getSession();
      if (mounted) {
        void loadAccountDetails(data.session);
      }
    };

    void initSession();

    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        writeSessionStartedAt(Date.now());
        writePasswordRecoveryFlag(true);
        setIsPasswordRecovery(true);
      }
      void loadAccountDetails(nextSession);
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [supabase, loadAccountDetails]);

  // Activity tracking for 10-minute inactivity auto-lock and 12-hour full sign-out
  React.useEffect(() => {
    if (!session || !profile) return;

    lastActivityRef.current = Date.now();
    const recordActivity = () => {
      lastActivityRef.current = Date.now();
    };

    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    for (const evt of events) {
      window.addEventListener(evt, recordActivity, { passive: true });
    }

    const intervalId = window.setInterval(() => {
      const now = Date.now();
      const startedAt = readSessionStartedAt();
      if (startedAt !== null && now - startedAt >= MAX_SESSION_MS) {
        void signOut();
        return;
      }
      if (!isLocked && now - lastActivityRef.current >= IDLE_LOCK_MS) {
        setIsLocked(true);
      }
    }, 15_000);

    return () => {
      for (const evt of events) {
        window.removeEventListener(evt, recordActivity);
      }
      window.clearInterval(intervalId);
    };
  }, [session, profile, isLocked, signOut]);

  const markLoginTimestamp = React.useCallback(() => {
    const now = Date.now();
    writeSessionStartedAt(now);
    lastActivityRef.current = now;
    setIsLocked(false);
  }, []);

  const lockNow = React.useCallback(() => {
    if (session && profile) {
      setIsLocked(true);
    }
  }, [session, profile]);

  const unlockWithPin = React.useCallback(
    async (pin: string): Promise<boolean> => {
      if (!supabase) return false;
      const { data, error } = await supabase.rpc('verify_app_pin', { p_pin: pin });
      if (error || data !== true) {
        // Re-check has_app_pin(): returns false once 5 failed attempts trigger 15-minute lockout
        const pinCheck = await supabase.rpc('has_app_pin');
        if (pinCheck.data !== true) {
          setHasPin(false);
          setPinLockedOut(true);
        }
        return false;
      }
      setPinLockedOut(false);
      lastActivityRef.current = Date.now();
      setIsLocked(false);
      return true;
    },
    [supabase],
  );

  const unlockWithPassword = React.useCallback(
    async (password: string, captchaToken?: string): Promise<boolean> => {
      if (!supabase || !session?.user.email) return false;
      const { error } = await supabase.auth.signInWithPassword({
        email: session.user.email,
        password,
        options: captchaToken ? { captchaToken } : undefined,
      });
      if (error) {
        return false;
      }
      setPinLockedOut(false);
      lastActivityRef.current = Date.now();
      setIsLocked(false);
      await refreshAuth();
      return true;
    },
    [supabase, session, refreshAuth],
  );

  const clearDeactivatedReason = React.useCallback(() => {
    setDeactivatedReason(false);
  }, []);

  const clearPasswordRecovery = React.useCallback(() => {
    writePasswordRecoveryFlag(false);
    setIsPasswordRecovery(false);
  }, []);

  const clearEmailChangeConfirmed = React.useCallback(() => {
    setEmailChangeConfirmed(false);
  }, []);

  const isOwner = profile?.role === 'owner';
  const needsMfaSetup = Boolean(session && isOwner && !hasVerifiedTotp);
  const needsMfaVerify = Boolean(session && isOwner && hasVerifiedTotp && aal !== 'aal2');

  const value = React.useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      aal,
      hasVerifiedTotp,
      hasPin,
      pinLockedOut,
      isLocked,
      loading,
      isConfigured: supabase !== null,
      needsMfaSetup,
      needsMfaVerify,
      isPasswordRecovery,
      clearPasswordRecovery,
      emailChangeConfirmed,
      clearEmailChangeConfirmed,
      deactivatedReason,
      clearDeactivatedReason,
      refreshAuth,
      markLoginTimestamp,
      lockNow,
      unlockWithPin,
      unlockWithPassword,
      signOut,
      signOutAllDevices,
    }),
    [
      session,
      profile,
      aal,
      hasVerifiedTotp,
      hasPin,
      pinLockedOut,
      isLocked,
      loading,
      supabase,
      needsMfaSetup,
      needsMfaVerify,
      isPasswordRecovery,
      clearPasswordRecovery,
      emailChangeConfirmed,
      clearEmailChangeConfirmed,
      deactivatedReason,
      clearDeactivatedReason,
      refreshAuth,
      markLoginTimestamp,
      lockNow,
      unlockWithPin,
      unlockWithPassword,
      signOut,
      signOutAllDevices,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
