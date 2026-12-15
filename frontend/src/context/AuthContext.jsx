import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import axiosClient, {
  AUTH_UNAUTHORIZED_EVENT,
  STORAGE_KEYS,
} from '../api/axiosClient';

const AuthContext = createContext(null);

// Strict 10-minute inactivity timeout for clinical session protection (600,000 ms)
export const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;

const ACTIVITY_EVENTS = [
  'mousemove',
  'mousedown',
  'keydown',
  'scroll',
  'touchstart',
  'click',
];

const ROLE_ROUTE_MAP = {
  Admin: '/admin',
  Nurse: '/nurse',
  Patient: '/patient',
};

/**
 * Resolves the default workspace route for a given user role.
 *
 * @param {string|undefined} role - Authenticated user role.
 * @returns {string} Target route path.
 */
export const getRoleDashboardPath = (role) => ROLE_ROUTE_MAP[role] || '/login';

const readStoredUser = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USER);
    return raw ? JSON.parse(raw) : null;
  } catch {
    localStorage.removeItem(STORAGE_KEYS.USER);
    return null;
  }
};

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(STORAGE_KEYS.TOKEN));
  const [user, setUser] = useState(() => readStoredUser());
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(STORAGE_KEYS.TOKEN)));
  const [logoutReason, setLogoutReason] = useState(null);

  const inactivityTimerRef = useRef(null);
  const lastActivityRef = useRef(Date.now());

  const clearInactivityTimer = useCallback(() => {
    if (inactivityTimerRef.current) {
      clearTimeout(inactivityTimerRef.current);
      inactivityTimerRef.current = null;
    }
  }, []);

  const logout = useCallback(
    (reason = null) => {
      clearInactivityTimer();
      localStorage.removeItem(STORAGE_KEYS.TOKEN);
      localStorage.removeItem(STORAGE_KEYS.USER);
      setToken(null);
      setUser(null);
      setLogoutReason(reason);
    },
    [clearInactivityTimer]
  );

  const persistSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem(STORAGE_KEYS.TOKEN, nextToken);
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(nextUser));
    lastActivityRef.current = Date.now();
    setToken(nextToken);
    setUser(nextUser);
    setLogoutReason(null);
  }, []);

  const login = useCallback(
    async (email, password, expectedRole) => {
      const payload = { email, password };
      if (expectedRole) {
        payload.expectedRole = expectedRole;
      }
      const response = await axiosClient.post('/auth/login', payload);
      const data = response.data?.data || {};
      if (data.requiresOtp) {
        return {
          requiresOtp: true,
          email: data.email,
          role: data.role,
          message: response.data?.message,
        };
      }
      const { token: nextToken, user: nextUser } = data;
      persistSession(nextToken, nextUser);
      return nextUser;
    },
    [persistSession]
  );

  const verifyLoginOtp = useCallback(
    async (email, otp, expectedRole) => {
      const payload = { email, otp };
      if (expectedRole) {
        payload.expectedRole = expectedRole;
      }
      const response = await axiosClient.post('/auth/login/verify-otp', payload);
      const { token: nextToken, user: nextUser } = response.data.data;
      persistSession(nextToken, nextUser);
      return nextUser;
    },
    [persistSession]
  );

  const register = useCallback(async (payload) => {
    const response = await axiosClient.post('/auth/register/send-otp', payload);
    const data = response.data?.data || {};
    return {
      requiresOtp: Boolean(data.requiresOtp),
      email: data.email || payload.email,
      role: data.role || payload.role,
      message: response.data?.message,
    };
  }, []);

  const verifyRegisterOtp = useCallback(
    async (email, otp, role) => {
      const response = await axiosClient.post('/auth/register/verify-otp', {
        email,
        otp,
        role,
      });
      const { token: nextToken, user: nextUser } = response.data.data;
      persistSession(nextToken, nextUser);
      return nextUser;
    },
    [persistSession]
  );

  const sendForgotPasswordOtp = useCallback(async (email, expectedRole) => {
    const payload = { email };
    if (expectedRole) {
      payload.expectedRole = expectedRole;
    }
    const response = await axiosClient.post('/auth/forgot-password/send-otp', payload);
    return response.data;
  }, []);

  const resetPasswordWithOtp = useCallback(
    async (email, otp, newPassword, expectedRole) => {
      const payload = { email, otp, newPassword };
      if (expectedRole) {
        payload.expectedRole = expectedRole;
      }
      const response = await axiosClient.post('/auth/forgot-password/reset', payload);
      return response.data;
    },
    []
  );

  const clearLogoutReason = useCallback(() => {
    setLogoutReason(null);
  }, []);

  // Verify persisted session token on mount
  useEffect(() => {
    let isMounted = true;

    const verifyExistingSession = async () => {
      if (!token) {
        if (isMounted) setLoading(false);
        return;
      }

      try {
        const response = await axiosClient.get('/auth/me');
        const verifiedUser = response.data?.data?.user;
        if (isMounted && verifiedUser) {
          localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(verifiedUser));
          setUser(verifiedUser);
        }
      } catch (error) {
        if (isMounted && error.response?.status === 401) {
          logout('unauthorized');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    verifyExistingSession();

    return () => {
      isMounted = false;
    };
  }, [token, logout]);

  // Synchronize React state when Axios interceptor triggers a 401 auto-logout
  useEffect(() => {
    const handleUnauthorizedEvent = () => {
      logout('unauthorized');
    };

    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorizedEvent);
    return () => {
      window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorizedEvent);
    };
  }, [logout]);

  // Strict 10-minute inactivity auto-logout security timer
  useEffect(() => {
    if (!token || !user) {
      clearInactivityTimer();
      return undefined;
    }

    const scheduleInactivityCheck = () => {
      clearInactivityTimer();
      inactivityTimerRef.current = setTimeout(() => {
        const elapsed = Date.now() - lastActivityRef.current;
        if (elapsed >= INACTIVITY_TIMEOUT_MS) {
          logout('inactivity');
        } else {
          scheduleInactivityCheck();
        }
      }, INACTIVITY_TIMEOUT_MS);
    };

    const handleUserActivity = () => {
      lastActivityRef.current = Date.now();
      scheduleInactivityCheck();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const elapsed = Date.now() - lastActivityRef.current;
        if (elapsed >= INACTIVITY_TIMEOUT_MS) {
          logout('inactivity');
        }
      }
    };

    lastActivityRef.current = Date.now();
    scheduleInactivityCheck();

    ACTIVITY_EVENTS.forEach((eventName) => {
      window.addEventListener(eventName, handleUserActivity, { passive: true });
    });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInactivityTimer();
      ACTIVITY_EVENTS.forEach((eventName) => {
        window.removeEventListener(eventName, handleUserActivity);
      });
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [token, user, logout, clearInactivityTimer]);

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      logoutReason,
      isAuthenticated: Boolean(token && user),
      login,
      verifyLoginOtp,
      register,
      verifyRegisterOtp,
      sendForgotPasswordOtp,
      resetPasswordWithOtp,
      logout,
      clearLogoutReason,
    }),
    [
      user,
      token,
      loading,
      logoutReason,
      login,
      verifyLoginOtp,
      register,
      verifyRegisterOtp,
      sendForgotPasswordOtp,
      resetPasswordWithOtp,
      logout,
      clearLogoutReason,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthContext;
