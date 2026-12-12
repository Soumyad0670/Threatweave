import { create } from 'zustand'
import { authAPI } from '../services/api'

interface AuthState {
  user: any | null
  token: string | null
  isAuthenticated: boolean
  login: (username: string, password: string) => Promise<void>
  register: (username: string, email: string, password: string, fullName: string) => Promise<void>
  hydrateUser: () => Promise<void>
  logout: () => void
  setUser: (user: any) => void
  setToken: (token: string) => void
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: localStorage.getItem('token'),
  isAuthenticated: !!localStorage.getItem('token'),

  setUser: (user) => set({ user, isAuthenticated: !!user }),

  setToken: (token) => {
    localStorage.setItem('token', token)
    set({ token, isAuthenticated: !!token })
  },

  login: async (username: string, password: string) => {
    const response = await authAPI.login(username, password)
    const { access_token } = response.data

    // Store token BEFORE calling getCurrentUser so the request interceptor attaches it
    localStorage.setItem('token', access_token)
    set({ token: access_token, isAuthenticated: true })

    try {
      const userResponse = await authAPI.getCurrentUser()
      set({ user: userResponse.data })
    } catch (error) {
      localStorage.removeItem('token')
      set({ user: null, token: null, isAuthenticated: false })
      throw error
    }
  },

  register: async (username: string, email: string, password: string, fullName: string) => {
    await authAPI.register(username, email, password, fullName)
    await get().login(username, password)
  },

  hydrateUser: async () => {
    const token = localStorage.getItem('token')
    if (!token || get().user) return
    try {
      const userResponse = await authAPI.getCurrentUser()
      set({ user: userResponse.data, token, isAuthenticated: true })
    } catch {
      localStorage.removeItem('token')
      set({ user: null, token: null, isAuthenticated: false })
    }
  },

  logout: () => {
    localStorage.removeItem('token')
    set({ user: null, token: null, isAuthenticated: false })
  },
}))

interface AlertState {
  alerts: any[]
  criticalAlerts: any[]
  unresolvedCount: number
  wsConnected: boolean
  setWsConnected: (connected: boolean) => void
  setAlerts: (alerts: any[]) => void
  addAlert: (alert: any) => void
  updateAlert: (alertId: number, alert: any) => void
}

export const useAlertStore = create<AlertState>((set) => ({
  alerts: [],
  criticalAlerts: [],
  unresolvedCount: 0,
  wsConnected: false,

  setWsConnected: (connected) => set({ wsConnected: connected }),

  setAlerts: (alerts) => {
    set({
      alerts,
      unresolvedCount: alerts.filter((a) => !a.is_resolved).length,
    })
  },

  addAlert: (alert) =>
    set((state) => {
      if (state.alerts.some((a) => a.id === alert.id)) {
        return state
      }
      const next = [alert, ...state.alerts]
      return {
        alerts: next,
        unresolvedCount: next.filter((a) => !a.is_resolved).length,
      }
    }),

  updateAlert: (alertId, alert) =>
    set((state) => {
      const updated = state.alerts.map((a) => (a.id === alertId ? alert : a))
      return {
        alerts: updated,
        unresolvedCount: updated.filter((a) => !a.is_resolved).length,
      }
    }),
}))
