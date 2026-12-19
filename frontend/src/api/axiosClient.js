import axios from 'axios';

export const STORAGE_KEYS = {
  TOKEN: 'rnc_token',
  USER: 'rnc_user',
};

export const AUTH_UNAUTHORIZED_EVENT = 'rnc:unauthorized';

const rawApiBaseUrl = (
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_URL ||
  'http://localhost:5000/api'
).trim();

const normalizedApiOrigin =
  rawApiBaseUrl.replace(/\/+$/, '').replace(/(\/api)+$/i, '') ||
  'http://localhost:5000';

export const API_ORIGIN = normalizedApiOrigin;
export const API_BASE_URL = `${normalizedApiOrigin}/api`;

/**
 * Extracts a clear, user-facing error message from an Axios failure,
 * distinguishing network/CORS/timeout issues from backend JSON error responses.
 *
 * @param {unknown} error - Caught error instance.
 * @param {string} fallbackMessage - Default message when no specific error is available.
 * @returns {string} Human-readable error message.
 */
export const getApiErrorMessage = (error, fallbackMessage) => {
  if (!error) return fallbackMessage;

  if (error.code === 'ECONNABORTED' || /timeout/i.test(error.message || '')) {
    return 'The server is taking too long to respond (it may be waking up). Please wait a few seconds and try again.';
  }

  if (!error.response) {
    return 'Unable to reach the backend server. Please check your connection or API/CORS configuration and try again.';
  }

  if (typeof error.response.data?.message === 'string' && error.response.data.message.trim()) {
    return error.response.data.message;
  }

  if (error.response.status === 404) {
    return 'Requested API endpoint was not found (404). Please verify the configured backend API URL.';
  }

  return fallbackMessage;
};

const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 45000,
});

/**
 * Request interceptor attaching the stored JWT Bearer token to outgoing API calls
 * and allowing FormData payloads to negotiate their own multipart boundary.
 */
axiosClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

/**
 * Response interceptor enforcing automatic logout on HTTP 401 Unauthorized responses
 * for authenticated sessions.
 */
axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';
    const isAuthCredentialEndpoint =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register') ||
      requestUrl.includes('/auth/forgot-password');

    if (status === 401 && !isAuthCredentialEndpoint) {
      const hadToken = Boolean(localStorage.getItem(STORAGE_KEYS.TOKEN));
      localStorage.removeItem(STORAGE_KEYS.TOKEN);
      localStorage.removeItem(STORAGE_KEYS.USER);

      if (hadToken) {
        window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT));
      }

      if (window.location.pathname !== '/login') {
        window.location.replace('/login');
      }
    }

    return Promise.reject(error);
  }
);

export default axiosClient;
