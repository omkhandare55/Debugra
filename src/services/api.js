import axios from 'axios';
import { getSessionApiKey } from './secureApiKeyStore';

const API_URL = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

// ─── Axios Instance ────────────────────────────────────────────────────────────
const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// Request interceptor — attach a session-only user Groq key when unlocked
api.interceptors.request.use(
  (config) => {
    const apiKey = getSessionApiKey();
    if (apiKey && config.url?.startsWith('/api/ai/')) {
      config.headers['X-Groq-Api-Key'] = apiKey;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — normalize errors into a consistent shape
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 429) {
      const retryAfter = parseInt(
        error.response.headers['retry-after'] || error.response.data?.retryAfter || '60',
        10
      );
      const err = new Error(
        error.response.data?.error || 'Too many requests. Please wait before trying again.'
      );
      err.status = 429;
      err.retryAfter = retryAfter;
      return Promise.reject(err);
    }
    if (!error.response && (error.code === 'ERR_NETWORK' || error.message === 'Network Error')) {
      const err = new Error(
        'Network error: unable to reach the server. Check your connection, backend status, or allowed origin (CORS) and try again.'
      );
      err.code = error.code || 'ERR_NETWORK';
      return Promise.reject(err);
    }
    const message =
      error.response?.data?.error ||
      error.response?.data?.message ||
      error.message ||
      'An unexpected error occurred';
    return Promise.reject(new Error(message));
  }
);

// ─── Code Execution ────────────────────────────────────────────────────────────
export const executeCode = async (sourceCode, languageId, stdin = '') => {
  const { data } = await api.post(
    '/api/execute',
    {
      source_code: sourceCode,
      language_id: languageId,
      stdin,
    },
    { timeout: 45000 }
  );
  return data;
};

// ─── AI Features ──────────────────────────────────────────────────────────────
export const aiExplainError = async (code, error, language, model = '') => {
  const { data } = await api.post('/api/ai/explain-error', { code, error, language, model });
  return data;
};

export const aiFixCode = async (code, error, language, model = '') => {
  const { data } = await api.post('/api/ai/fix-code', { code, error, language, model });
  return data;
};

export const aiExplainLogic = async (code, language, model = '') => {
  const { data } = await api.post('/api/ai/explain-logic', { code, language, model });
  return data;
};

export const aiGenerateTests = async (code, language, model = '') => {
  const { data } = await api.post('/api/ai/generate-tests', { code, language, model });
  return data;
};

export const aiAuditCode = async (code, language, model = '') => {
  const { data } = await api.post('/api/ai/audit-code', { code, language, model });
  return data;
};

export const aiVisualizeExecution = async (code, language, input = '', model = '') => {
  const { data } = await api.post('/api/ai/visualize', { code, language, input, model });
  return data;
};

export const aiAnalyzeComplexity = async (code, language, model = '') => {
  const { data } = await api.post('/api/ai/analyze-complexity', { code, language, model });
  return data;
};

export default api;
