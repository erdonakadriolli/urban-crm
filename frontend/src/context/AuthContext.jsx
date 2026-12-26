import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { authApi, setUnauthorizedHandler, tokenStorage } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => tokenStorage.getUser())
  // Fail-closed: require authentication by default until backend config confirms otherwise.
  const [authRequired, setAuthRequired] = useState(true)
  const [registrationEnabled, setRegistrationEnabled] = useState(true)
  const [initializing, setInitializing] = useState(true)

  const logout = useCallback(() => {
    tokenStorage.clear()
    setUser(null)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null)
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  useEffect(() => {
    let active = true
    async function bootstrap() {
      try {
        const cfg = await authApi.getConfig()
        if (active) {
          setAuthRequired(cfg.auth_required !== false)
          if (typeof cfg.registration_enabled === 'boolean') {
            setRegistrationEnabled(cfg.registration_enabled)
          }
        }
      } catch {
        // Keep fail-closed default when backend config cannot be fetched
        if (active) setAuthRequired(true)
      }

      if (tokenStorage.get()) {
        try {
          const me = await authApi.me()
          if (active) {
            setUser(me)
            tokenStorage.setUser(me)
          }
        } catch {
          tokenStorage.clear()
          if (active) setUser(null)
        }
      } else if (active) {
        setUser(null)
      }
      if (active) setInitializing(false)
    }
    bootstrap()
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (email, password) => {
    const res = await authApi.login({ email, password })
    tokenStorage.set(res.access_token)
    tokenStorage.setUser(res.user)
    setUser(res.user)
    return res.user
  }, [])

  const updateCurrentUser = useCallback((updatedUser) => {
    tokenStorage.setUser(updatedUser)
    setUser(updatedUser)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin',
        authRequired,
        registrationEnabled,
        initializing,
        login,
        logout,
        updateCurrentUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
