import axios, { AxiosInstance } from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1'

const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Add token to requests
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Clear invalid token on 401
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !error.config?.url?.includes('/auth/login')) {
      localStorage.removeItem('token')
      if (window.location.pathname !== '/login' && window.location.pathname !== '/') {
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

export const authAPI = {
  register: (username: string, email: string, password: string, fullName: string) =>
    apiClient.post('/auth/register', { username, email, password, full_name: fullName }),

  login: (username: string, password: string) =>
    apiClient.post('/auth/login', { username, password }),

  getCurrentUser: () =>
    apiClient.get('/auth/me'),
}

export const logsAPI = {
  createLog: (
    sourceIp: string,
    eventType: string,
    resource: string,
    action: string,
    result: string,
    rawData?: Record<string, unknown>
  ) =>
    apiClient.post('/logs', {
      source_ip: sourceIp,
      event_type: eventType,
      resource,
      action,
      result,
      raw_data: rawData,
    }),

  simulateAttack: (scenario: string, sourceIp?: string) =>
    apiClient.post('/logs/simulate', {
      scenario,
      source_ip: sourceIp || undefined,
    }),

  getLogs: (
    skip: number = 0,
    limit: number = 100,
    filters?: { event_type?: string; result?: string; search?: string }
  ) =>
    apiClient.get('/logs', { params: { skip, limit, ...filters } }),

  getLogsByIp: (sourceIp: string, skip: number = 0, limit: number = 100) =>
    apiClient.get(`/logs/by-ip/${sourceIp}`, { params: { skip, limit } }),

  getLogCount: () =>
    apiClient.get('/logs/count/total'),
}

export const alertsAPI = {
  createAlert: (
    logId: number,
    severity: string,
    alertType: string,
    title: string,
    description: string,
    anomalyScore: number
  ) =>
    apiClient.post('/alerts', {
      log_id: logId,
      severity,
      alert_type: alertType,
      title,
      description,
      anomaly_score: anomalyScore,
    }),

  getAlerts: (
    skip: number = 0,
    limit: number = 100,
    filters?: { severity?: string; is_resolved?: boolean }
  ) =>
    apiClient.get('/alerts', { params: { skip, limit, ...filters } }),

  getCriticalAlerts: (limit: number = 50) =>
    apiClient.get('/alerts/critical', { params: { limit } }),

  getUnresolvedAlerts: (skip: number = 0, limit: number = 100) =>
    apiClient.get('/alerts/unresolved', { params: { skip, limit } }),

  resolveAlert: (alertId: number) =>
    apiClient.patch(`/alerts/${alertId}/resolve`),

  getAlertStats: () =>
    apiClient.get('/alerts/stats/summary'),
}

export const analyticsAPI = {
  getLogStats: () =>
    apiClient.get('/analytics/logs/stats'),

  getAlertsBySeverity: () =>
    apiClient.get('/analytics/alerts/by-severity'),

  getAlertsByType: () =>
    apiClient.get('/analytics/alerts/by-type'),

  getTopSources: (limit: number = 10) =>
    apiClient.get('/analytics/logs/top-sources', { params: { limit } }),

  getAlertTrends: (hours: number = 24) =>
    apiClient.get('/analytics/alerts/trends', { params: { hours } }),

  getDashboardSummary: () =>
    apiClient.get('/analytics/dashboard/summary'),
}

export const graphAPI = {
  getAttackPaths: (limit: number = 120) =>
    apiClient.get('/graph/attack-paths', { params: { limit } }),

  getAttackPathByIp: (sourceIp: string, limit: number = 100) =>
    apiClient.get(`/graph/source/${encodeURIComponent(sourceIp)}`, { params: { limit } }),
}

export const mlAPI = {
  getStatus: () => apiClient.get('/ml/status'),
  retrain: () => apiClient.post('/ml/retrain'),
}

export default apiClient
