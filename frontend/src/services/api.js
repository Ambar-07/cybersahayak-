import axios from 'axios';

const API_BASE_URL = '/api/v1';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

apiClient.interceptors.response.use(
  (response) => {
    console.log(`[API Response] ${response.config.url}`, response.data);
    return response;
  },
  async (error) => {
    console.error(`[API Error] ${error.config?.url}`, error.response?.data || error.message);
    const originalRequest = error.config;
    const status = error.response?.status;
    
    if (status === 401 && !originalRequest._retry && originalRequest.url !== '/auth/login' && originalRequest.url !== '/auth/refresh') {
      if (isRefreshing) {
        return new Promise(function(resolve, reject) {
          failedQueue.push({resolve, reject});
        }).then(token => {
          originalRequest.headers.Authorization = 'Bearer ' + token;
          return apiClient(originalRequest);
        }).catch(err => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = localStorage.getItem('refreshToken');
      if (!refreshToken) {
        localStorage.removeItem('token');
        localStorage.removeItem('refreshToken');
        window.dispatchEvent(new CustomEvent('app-logout'));
        return Promise.reject(error);
      }

      return new Promise(function (resolve, reject) {
        axios.post(API_BASE_URL + '/auth/refresh', { refresh_token: refreshToken })
          .then(({data}) => {
            localStorage.setItem('token', data.access_token);
            originalRequest.headers.Authorization = 'Bearer ' + data.access_token;
            processQueue(null, data.access_token);
            resolve(apiClient(originalRequest));
          })
          .catch((err) => {
            processQueue(err, null);
            localStorage.removeItem('token');
            localStorage.removeItem('refreshToken');
            window.dispatchEvent(new CustomEvent('app-logout'));
            reject(err);
          })
          .finally(() => {
            isRefreshing = false;
          });
      });
    }

    if (status === 401 && originalRequest.url === '/auth/refresh') {
      localStorage.removeItem('token');
      localStorage.removeItem('refreshToken');
      window.dispatchEvent(new CustomEvent('app-logout'));
    }

    const message = error.response?.data?.detail || error.message || 'An unexpected API error occurred';
    window.dispatchEvent(new CustomEvent('app-toast', { detail: { message, type: 'error' } }));
    return Promise.reject(error);
  }
);

const api = {
  // Auth
  register: async (username, password) => {
    const res = await apiClient.post('/auth/register', { username, password });
    return res.data;
  },
  login: async (username, password) => {
    const params = new URLSearchParams();
    params.append('username', username);
    params.append('password', password);
    const res = await apiClient.post('/auth/login', params, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    });
    return res.data;
  },
  changePassword: (data) => apiClient.put('/auth/password', data),
  forgotPassword: (username) => apiClient.post('/auth/forgot-password', { username }),
  resetPassword: (username, otp, new_password) => apiClient.post('/auth/reset-password', { username, otp, new_password }),
  // Threat Detection
  scanUrl: (data) => apiClient.post('/threat/url', data),
  scanPhishing: (data) => apiClient.post('/threat/phishing', data),
  scanHash: (data) => apiClient.post('/threat/hash', data),
  getScanHistory: (limit = 50) => apiClient.get('/threat/history', { params: { limit } }),

  // Incident Response
  createIncident: (data) => apiClient.post('/incident', data),
  getIncidents: () => apiClient.get('/incident'),
  getIncident: (id) => apiClient.get(`/incident/${id}`),
  updateIncident: (id, data) => apiClient.patch(`/incident/${id}`, data),
  triageIncident: (data) => apiClient.post('/incident/triage', data),
  getPlaybook: (type) => apiClient.get(`/incident/playbook/${type}`),

  // Digital Forensics
  analyseFile: (formData) => apiClient.post('/forensics/analyse', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  computeHash: (formData) => apiClient.post('/forensics/hash', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  getForensicReport: (id) => apiClient.get(`/forensics/report/${id}`),
  getArtifacts: () => apiClient.get('/forensics/artifacts'),
  getTimeline: () => apiClient.get('/forensics/timeline'),
  addTimelineEvent: (data) => apiClient.post('/forensics/timeline', data),

  // Reporting
  generateReport: (data) => apiClient.post('/reports', data),
  extractComplaintWithAI: (description) => apiClient.post('/reports/ai-extract', { description }),
  getReports: () => apiClient.get('/reports'),
  getReport: (id) => apiClient.get(`/reports/${id}`),
  exportReportMarkdown: (id) => apiClient.get(`/reports/${id}/export/markdown`, { responseType: 'blob' }),
  exportReportNccrp: (id) => apiClient.get(`/reports/${id}/export/nccrp`, { responseType: 'blob' }),
  exportIncidentNccrp: (id) => apiClient.get(`/incident/${id}/export/nccrp`, { responseType: 'blob' }),

  // Analytics
  getDashboardAnalytics: () => apiClient.get('/analytics/dashboard'),
  getUserDashboardAnalytics: () => apiClient.get('/analytics/user-dashboard'),

  // Advisories
  getAdvisories: (language, refresh = false) => apiClient.get('/advisories/', { params: { language, refresh } }),

  // Community UPI / Phone / Domain Scam Registry
  lookupScamIndicator: (q) => apiClient.get('/scam-registry/lookup', { params: { q } }),
  reportScamIndicator: (data) => apiClient.post('/scam-registry/report', data),
  getTrendingScams: (limit = 8) => apiClient.get('/scam-registry/trending', { params: { limit } }),
};

export default api;
