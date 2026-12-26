import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, getToken, setToken, setUnauthorizedHandler } from '../api/client'
import { dropProtocols } from '../pages/protocols'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(getToken()))
  const [error, setError] = useState(null) // o servidor não respondeu ao abrir: a conta continua, falta tentar de novo
  const [ended, setEnded] = useState(null) // como a última sessão acabou: 'saiu' ou 'venceu'

  const end = useCallback((how) => {
    setToken(null)
    setUser(null)
    setEnded(how)
  }, [])
  const logout = useCallback(() => {
    dropProtocols()
    end('saiu')
  }, [end])

  const load = useCallback(() => {
    if (!getToken()) return
    setLoading(true)
    setError(null)
    api
      .me()
      .then(setUser)
      .catch((err) => getToken() && setError(err)) // com a sessão vencida (401) a chave já foi apagada
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => end('venceu'))
    load()
  }, [end, load])

  const authenticate = useCallback(async (request) => {
    const { access_token, user: me } = await request
    setToken(access_token)
    setEnded(null)
    setUser(me)
  }, [])

  const value = useMemo(
    () => ({
      user,
      loading,
      error,
      retry: load,
      ended,
      logout,
      login: (credentials) => authenticate(api.login(credentials)),
      register: (payload) => authenticate(api.register(payload)),
      updateProfile: async (payload) => setUser(await api.updateMe(payload)),
    }),
    [user, loading, error, load, ended, logout, authenticate],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
