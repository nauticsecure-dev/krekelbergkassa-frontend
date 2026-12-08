'use client';

import * as React from 'react';
import { auth } from './api';
import { resetJourneyIdentity } from './session';
import { discardQueuedTrackEvents, flushTrackEvents, trackEvent } from './track-event';
import type { ApiError } from './api';
import { authService, extractLoginToken, portalService } from './services';
import type { SessionUser } from './api-types';
import {
  hasAnySession,
  readCachedUser,
  writeCachedUser,
} from './auth-storage';

export type Role = 'customer' | 'employee' | 'staff' | 'admin' | 'manager' | 'super_admin' | 'finance' | 'guest';

export type User = SessionUser;

// Trello #104: thrown by signIn when the account requires a second factor.
export class MfaRequiredError extends Error {
  mfaToken: string;
  constructor(mfaToken: string) {
    super('MFA required');
    this.name = 'MfaRequiredError';
    this.mfaToken = mfaToken;
  }
}

interface AuthState {
  user: User | null;
  loading: boolean;
  sessionVerified: boolean;
  invalidateSession: () => void;
  isDemo: boolean;
  isPortalSession: boolean;
  signIn: (email: string, password: string, remember?: boolean) => Promise<User>;
  verifyMfa: (mfaToken: string, code: string, remember?: boolean) => Promise<User>;
  signInDemo: (role?: Role) => Promise<User>;
  signInCustomer: (email: string, password: string, remember?: boolean) => Promise<User>;
  requestCustomerMagicLink: (email: string, locale?: string, returnTo?: string) => Promise<{ success: boolean; message: string }>;
  verifyCustomerMagicLink: (token: string, remember?: boolean) => Promise<User>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthCtx = React.createContext<AuthState | null>(null);

const DEMO_TOKEN_PREFIX = 'demo::';
const DEMO_USER_KEY = 'krek_demo_user';

function isUnauthorized(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    (err as ApiError).status === 401
  );
}

const demoUserFor = (role: Role): User => {
  switch (role) {
    case 'admin':
      return {
        id: 'demo-admin',
        name: 'Michael Schepenkring',
        email: 'admin@krekelberg.nl',
        role: 'admin',
        avatarUrl: null,
      };
    case 'manager':
      return {
        id: 'demo-manager',
        name: 'Lisa van Houten',
        email: 'lisa@krekelberg.nl',
        role: 'manager',
        avatarUrl: null,
      };
    case 'staff':
      return {
        id: 'demo-staff',
        name: 'Mark de Vries',
        email: 'mark@krekelberg.nl',
        role: 'staff',
        avatarUrl: null,
      };
    case 'customer':
    default:
      return {
        id: 'demo-customer',
        name: 'Jan Jansen',
        email: 'jan@example.com',
        role: 'customer',
        avatarUrl: null,
      };
  }
};

function normalizeRole(role: string): Role {
  if (
    role === 'employee' ||
    role === 'admin' ||
    role === 'super_admin' ||
    role === 'manager' ||
    role === 'finance' ||
    role === 'staff' ||
    role === 'customer'
  ) {
    return role;
  }
  return 'guest';
}

function initialAuthState(): { user: User | null; loading: boolean } {
  if (typeof window === 'undefined') {
    return { user: null, loading: true };
  }
  const cached = readCachedUser<User>();
  if (cached) {
    return { user: cached, loading: false };
  }
  return { user: null, loading: hasAnySession() };
}

async function loadStaffSession(): Promise<User | null> {
  const me = await authService.me();
  return {
    ...me,
    role: normalizeRole(me.role),
  };
}

async function loadPortalSession(): Promise<User | null> {
  const portalMe = await portalService.me();
  return {
    id: portalMe.customer.id,
    name: portalMe.customer.name,
    email: portalMe.customer.email,
    role: 'customer',
    locale: portalMe.customer.preferred_locale,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<User | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [sessionVerified, setSessionVerified] = React.useState(false);
  const [isDemo, setIsDemo] = React.useState(false);
  const [isPortalSession, setIsPortalSession] = React.useState(false);
  const hydratedRef = React.useRef(false);
  const identityUserId = user?.id;
  React.useEffect(() => {
    if (!identityUserId || loading || isDemo) return;
    trackEvent('identity_verified');
    void flushTrackEvents();
  }, [identityUserId, loading, isDemo]);
  const refreshAttemptRef = React.useRef(0);
  const verifiedTokenRef = React.useRef<string | undefined>();

  const refresh = React.useCallback(async () => {
    const refreshAttempt = ++refreshAttemptRef.current;
    if (auth.getToken() !== verifiedTokenRef.current) setSessionVerified(false);
    if (hasAnySession() && !readCachedUser<User>()) {
      setLoading(true);
    }

    try {
      const token = auth.getToken();
      const portalToken = auth.getPortalToken();
      const hasStaffToken = !!token && !token.startsWith(DEMO_TOKEN_PREFIX);

      if (token?.startsWith(DEMO_TOKEN_PREFIX)) {
        setSessionVerified(false);
        const stored =
          typeof window !== 'undefined' ? localStorage.getItem(DEMO_USER_KEY) : null;
        const parsed: User | null = stored ? JSON.parse(stored) : null;
        if (refreshAttempt !== refreshAttemptRef.current) return;
        setUser(parsed ?? demoUserFor('customer'));
        setIsDemo(true);
        setIsPortalSession(false);
        writeCachedUser(null);
        return;
      }

      // Staff session takes priority — portal cookie must not override admin login on refresh.
      if (hasStaffToken) {
        try {
          const staffUser = await loadStaffSession();
          if (refreshAttempt !== refreshAttemptRef.current) return;
          setUser(staffUser);
          verifiedTokenRef.current = token;
          setSessionVerified(true);
          writeCachedUser(staffUser);
          setIsDemo(false);
          setIsPortalSession(false);
          return;
        } catch (err) {
          if (refreshAttempt !== refreshAttemptRef.current) return;
          setSessionVerified(false);
          if (isUnauthorized(err)) {
            auth.clearSession();
            writeCachedUser(null);
          } else {
            const cached = readCachedUser<User>();
            if (cached) {
              setUser(cached);
              setIsDemo(false);
              setIsPortalSession(false);
              return;
            }
          }
        }
      }

      if (portalToken) {
        try {
          const portalUser = await loadPortalSession();
          if (refreshAttempt !== refreshAttemptRef.current) return;
          setUser(portalUser);
          setSessionVerified(true);
          writeCachedUser(portalUser);
          setIsDemo(false);
          setIsPortalSession(true);
          return;
        } catch (err) {
          if (refreshAttempt !== refreshAttemptRef.current) return;
          setSessionVerified(false);
          if (isUnauthorized(err)) {
            auth.clearPortalSession();
            writeCachedUser(null);
          } else {
            const cached = readCachedUser<User>();
            if (cached) {
              setUser(cached);
              setIsDemo(false);
              setIsPortalSession(true);
              return;
            }
          }
        }
      }

      if (refreshAttempt !== refreshAttemptRef.current) return;
      setUser(null);
      setSessionVerified(false);
      setIsDemo(false);
      setIsPortalSession(false);
      writeCachedUser(null);
    } finally {
      if (refreshAttempt === refreshAttemptRef.current) setLoading(false);
    }
  }, []);

  React.useLayoutEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    const state = initialAuthState();
    setUser(state.user);
    setLoading(state.loading);
    void refresh();
  }, [refresh]);

  React.useEffect(() => {
    const onFocus = () => {
      void refresh();
    };
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === 'krek_session' ||
        event.key === 'krek_portal_session'
      ) {
        void refresh();
      }
    };

    window.addEventListener('focus', onFocus);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('storage', onStorage);
    };
  }, [refresh]);

  // Trello #104: complete a staff session from a login/mfa-verify response.
  const completeStaffLogin = React.useCallback(
    (res: Awaited<ReturnType<typeof authService.login>>, remember: boolean) => {
      const sessionToken = extractLoginToken(res);
      if (!sessionToken) {
        throw new Error('Login succeeded but no session token was returned.');
      }
      refreshAttemptRef.current += 1;
      auth.clearPortalSession();
      auth.setSession(sessionToken, remember, res.session?.expires_at);
      const next: User = {
        ...res.user,
        role: normalizeRole(res.user.role),
      };
      setUser(next);
      verifiedTokenRef.current = sessionToken;
      setSessionVerified(true);
      writeCachedUser(next);
      setIsDemo(false);
      setIsPortalSession(false);
      setLoading(false);
      return next;
    },
    []
  );

  const signIn = React.useCallback(
    async (email: string, password: string, remember = true) => {
      const res = await authService.login(email, password);
      // Trello #104: MFA-enabled accounts get a challenge instead of a token.
      if (res.mfa_required && res.mfa_token) {
        throw new MfaRequiredError(res.mfa_token);
      }
      return completeStaffLogin(res, remember);
    },
    [completeStaffLogin]
  );

  // Trello #104: submit the second factor and complete the session.
  const verifyMfa = React.useCallback(
    async (mfaToken: string, code: string, remember = true) => {
      const res = await authService.mfaVerify(mfaToken, code);
      return completeStaffLogin(res, remember);
    },
    [completeStaffLogin]
  );

  const requestCustomerMagicLink = React.useCallback(async (email: string, locale?: string, returnTo?: string) => {
    return authService.requestMagicLink(email, locale, returnTo);
  }, []);

  const completePortalLogin = React.useCallback((res: Awaited<ReturnType<typeof authService.verifyMagicLink>>, remember: boolean) => {
    if (!res.portal_token) throw new Error('Missing portal session token.');
    refreshAttemptRef.current += 1;
    auth.clearSession();
    auth.setPortalSession(res.portal_token, remember);
    const next: User = {
      id: res.customer.id,
      name: res.customer.name,
      email: res.customer.email,
      role: 'customer',
      locale: res.customer.preferred_locale,
    };
    setUser(next);
    setSessionVerified(true);
    writeCachedUser(next);
    setIsDemo(false);
    setIsPortalSession(true);
    setLoading(false);
    return next;
  }, []);

  const verifyCustomerMagicLink = React.useCallback(async (token: string, remember = true) => {
    return completePortalLogin(await authService.verifyMagicLink(token), remember);
  }, [completePortalLogin]);

  const signInCustomer = React.useCallback(async (email: string, password: string, remember = true) => {
    return completePortalLogin(await authService.customerLogin(email, password), remember);
  }, [completePortalLogin]);

  const signInDemo = React.useCallback(async (role: Role = 'customer') => {
    setSessionVerified(false);
    const demoUser = demoUserFor(role);
    refreshAttemptRef.current += 1;
    auth.clearPortalSession();
    auth.setSession(`${DEMO_TOKEN_PREFIX}${role}::${Date.now()}`, true);
    if (typeof window !== 'undefined') {
      localStorage.setItem(DEMO_USER_KEY, JSON.stringify(demoUser));
    }
    setUser(demoUser);
    writeCachedUser(null);
    setIsDemo(true);
    setIsPortalSession(role === 'customer');
    setLoading(false);
    return demoUser;
  }, []);

  const invalidateSession = React.useCallback(() => {
    refreshAttemptRef.current += 1;
    auth.clearSession();
    auth.clearPortalSession();
    writeCachedUser(null);
    setUser(null);
    setSessionVerified(false);
    setIsDemo(false);
    setIsPortalSession(false);
    setLoading(false);
  }, []);

  const signOut = React.useCallback(async () => {
    setSessionVerified(false);
    await flushTrackEvents();
    refreshAttemptRef.current += 1;
    const token = auth.getToken();
    const portalToken = auth.getPortalToken();

    if (token && !token.startsWith(DEMO_TOKEN_PREFIX)) {
      try {
        await authService.logout();
      } catch {
        // ignore
      }
    }

    if (portalToken) {
      try { await portalService.logout(); } catch { /* Local sign-out must remain available during a network outage. */ }
      auth.clearPortalSession();
    }

    if (typeof window !== 'undefined') {
      localStorage.removeItem(DEMO_USER_KEY);
    }

    auth.clearSession();
    discardQueuedTrackEvents();
    resetJourneyIdentity();
    writeCachedUser(null);
    setUser(null);
    setIsDemo(false);
    setIsPortalSession(false);
    setLoading(false);
  }, []);

  return (
    <AuthCtx.Provider
      value={{
        user,
        loading,
        sessionVerified,
        invalidateSession,
        isDemo,
        isPortalSession,
        signIn,
        verifyMfa,
        signInDemo,
        signInCustomer,
        requestCustomerMagicLink,
        verifyCustomerMagicLink,
        signOut,
        refresh,
      }}
    >
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  const ctx = React.useContext(AuthCtx);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
