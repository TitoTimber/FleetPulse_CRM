import axios from 'axios';
import { toast } from 'sonner';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';
export const TOKEN_STORAGE_KEY = 'fleetpulse_token';
const WAKEUP_TOAST_ID = 'fleetpulse-server-wakeup';
const WAKEUP_MESSAGE = 'The server is waking up, this can take up to a minute';

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let onUnauthorizedCallback = null;
let firstRequestCompleted = false;
let slowWakeupTimer = null;

export const registerUnauthorizedHandler = (fn) => {
  onUnauthorizedCallback = fn;
};

const clearSlowTimer = () => {
  if (slowWakeupTimer) {
    clearTimeout(slowWakeupTimer);
    slowWakeupTimer = null;
  }
};

/**
 * Allow one automatic cold-start retry only when the request was never processed
 * (gateway 502/503/504 or network connection failure). After a client timeout,
 * only GET requests may retry; POST/PUT/PATCH/DELETE must never retry on timeout.
 */
export const shouldRetryColdStart = (error, config) => {
  if (!error || !config) return false;
  if (axios.isCancel(error) || error.code === 'ERR_CANCELED') return false;

  if (error.response) {
    return [502, 503, 504].includes(error.response.status);
  }

  const method = String(config.method || 'GET').toUpperCase();
  const isTimeout =
    error.code === 'ECONNABORTED' ||
    error.code === 'ETIMEDOUT' ||
    /timeout/i.test(error.message || '');

  if (isTimeout) {
    return method === 'GET';
  }

  // Network connection failure with no HTTP response received.
  return error.code === 'ERR_NETWORK' || Boolean(error.request);
};

api.interceptors.request.use((config) => {
  const token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  // Give the first request after page load 60s to tolerate cold-start wake-up on Render.
  if (!firstRequestCompleted) {
    config.timeout = config.timeout || 60000;
    if (!config._isWakeupRetry && !slowWakeupTimer) {
      slowWakeupTimer = setTimeout(() => {
        if (!firstRequestCompleted) {
          toast.info(WAKEUP_MESSAGE, { id: WAKEUP_TOAST_ID, duration: 20000 });
        }
      }, 3500);
    }
  }

  return config;
});

api.interceptors.response.use(
  (response) => {
    clearSlowTimer();
    if (!firstRequestCompleted) {
      firstRequestCompleted = true;
      toast.dismiss(WAKEUP_TOAST_ID);
    }
    return response;
  },
  async (error) => {
    clearSlowTimer();
    const originalRequest = error.config;

    if (
      !firstRequestCompleted &&
      originalRequest &&
      !originalRequest._isWakeupRetry &&
      shouldRetryColdStart(error, originalRequest)
    ) {
      originalRequest._isWakeupRetry = true;
      originalRequest.timeout = 60000;
      toast.info(WAKEUP_MESSAGE, { id: WAKEUP_TOAST_ID, duration: 20000 });
      return api(originalRequest);
    }

    firstRequestCompleted = true;
    toast.dismiss(WAKEUP_TOAST_ID);

    if (error.response?.status === 401) {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      if (typeof onUnauthorizedCallback === 'function') {
        onUnauthorizedCallback();
      }
    }
    return Promise.reject(error);
  }
);

export default api;
