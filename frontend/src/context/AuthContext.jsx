import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { authApi, tokenStorage } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => tokenStorage.getUser())
  const [authRequired, setAuthRequired] = useState(false)
  const [initializing, setInitializing] = useState(true)

  useEffect(() => {
    let active = true
    async function bootstrap() {
      try {
        const cfg = await authApi.getConfig()
        if (active) setAuthRequired(Boolean(cfg.auth_required))
      } catch {
        // Backend may not be running yet; keep default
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

  const logout = useCallback(() => {
    tokenStorage.clear()
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        authRequired,
        initializing,
        login,
        logout,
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
