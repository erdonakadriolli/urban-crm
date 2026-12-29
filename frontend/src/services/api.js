import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_URL || ''

const TOKEN_KEY = 'urban_crm_token'
const USER_KEY = 'urban_crm_user'

export const tokenStorage = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  },
  getUser: () => {
    try {
      const raw = localStorage.getItem(USER_KEY)
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  },
  setUser: (user) => localStorage.setItem(USER_KEY, JSON.stringify(user)),
}

const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
})

let unauthorizedHandler = null

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler
}

api.interceptors.request.use((config) => {
  const token = tokenStorage.get()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    const reqUrl = error?.config?.url || ''
    const isAuthAttempt = reqUrl.includes('/auth/login') || reqUrl.includes('/auth/register')
    if (status === 401 && !isAuthAttempt) {
      tokenStorage.clear()
      if (typeof unauthorizedHandler === 'function') {
        unauthorizedHandler()
      }
    }
    return Promise.reject(error)
  }
)

export function extractApiError(error, fallback = 'An unexpected error occurred.') {
  if (!error) return fallback
  if (error.response?.data?.detail) {
    const detail = error.response.data.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail) && detail.length > 0) {
      return detail.map((d) => d.msg || String(d)).join(', ')
    }
  }
  if (error.message === 'Network Error') {
    return 'Unable to reach the Urban CRM backend API. Ensure FastAPI is running on port 8000.'
  }
  return error.message || fallback
}

// Helper to strip empty query parameters
function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined)
  )
}

export const authApi = {
  getConfig: () => api.get('/auth/config').then((r) => r.data),
  login: (credentials) => api.post('/auth/login', credentials).then((r) => r.data),
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
  updateMe: (payload) => api.put('/auth/me', payload).then((r) => r.data),
  changePassword: (payload) => api.post('/auth/change-password', payload).then((r) => r.data),
}

export const healthApi = {
  check: () => api.get('/health').then((r) => r.data),
}

export const dashboardApi = {
  getOverview: () => api.get('/dashboard').then((r) => r.data),
  getMetaOptions: () => api.get('/meta/options').then((r) => r.data),
}

export const usersApi = {
  list: (params) => api.get('/users', { params: cleanParams(params) }).then((r) => r.data),
  listAdmin: () => api.get('/users/admin/list').then((r) => r.data),
  listPending: () => api.get('/users/pending').then((r) => r.data),
  create: (payload) => api.post('/users', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/users/${id}`, payload).then((r) => r.data),
  approve: (id) => api.post(`/users/${id}/approve`).then((r) => r.data),
  reject: (id) => api.post(`/users/${id}/reject`).then((r) => r.data),
  suspend: (id) => api.post(`/users/${id}/suspend`).then((r) => r.data),
  activate: (id) => api.post(`/users/${id}/activate`).then((r) => r.data),
  remove: (id) => api.delete(`/users/${id}`),
}

export const businessesApi = {
  list: (params) => api.get('/businesses', { params: cleanParams(params) }).then((r) => r.data),
  get: (id) => api.get(`/businesses/${id}`).then((r) => r.data),
  create: (payload) => api.post('/businesses', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/businesses/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/businesses/${id}`),
}

export const contactsApi = {
  list: (params) => api.get('/contacts', { params: cleanParams(params) }).then((r) => r.data),
  get: (id) => api.get(`/contacts/${id}`).then((r) => r.data),
  create: (payload) => api.post('/contacts', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/contacts/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/contacts/${id}`),
}

export const leadsApi = {
  list: (params) => api.get('/leads', { params: cleanParams(params) }).then((r) => r.data),
  get: (id) => api.get(`/leads/${id}`).then((r) => r.data),
  create: (payload) => api.post('/leads', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/leads/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/leads/${id}`),
}

export const activitiesApi = {
  list: (params) => api.get('/activities', { params: cleanParams(params) }).then((r) => r.data),
  get: (id) => api.get(`/activities/${id}`).then((r) => r.data),
  create: (payload) => api.post('/activities', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/activities/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/activities/${id}`),
}

export default api
