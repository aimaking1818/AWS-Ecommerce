import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api } from '../services/api'

const Store = createContext(null)

export function StoreProvider({ children }) {
  const [token, setToken] = useState(() => sessionStorage.getItem('cloudcommerce.token'))
  const [user, setUser] = useState(null)
  const [initializing, setInitializing] = useState(Boolean(token))
  const [sessionError, setSessionError] = useState('')
  const [cart, setCart] = useState(null)
  const [notice, setNotice] = useState('')
  const request = useCallback((path, options) => api(path, { ...options, token }), [token])
  const logout = useCallback(() => {
    sessionStorage.removeItem('cloudcommerce.token')
    sessionStorage.removeItem('cloudcommerce.checkout')
    setToken(null)
    setUser(null)
    setCart(null)
    setSessionError('')
  }, [])
  const refreshCart = useCallback(async () => {
    const value = await request('/cart')
    setCart(value)
    return value
  }, [request])
  useEffect(() => {
    if (!token) {
      setInitializing(false)
      return
    }
    const controller = new AbortController()
    request('/auth/me', { signal: controller.signal }).then(({ user }) => {
      setUser(user)
      setSessionError('')
    }).catch((error) => {
      if (controller.signal.aborted) return
      if (error.status === 401) logout()
      else setSessionError(error.message)
    }).finally(() => {
      if (!controller.signal.aborted) setInitializing(false)
    })
    return () => controller.abort()
  }, [token, request, logout])
  useEffect(() => {
    if (!user || !token) return
    const controller = new AbortController()
    request('/cart', { signal: controller.signal }).then(setCart).catch(() => {})
    return () => controller.abort()
  }, [user, token, request])
  useEffect(() => {
    if (!notice) return
    const timeout = setTimeout(() => setNotice(''), 3500)
    return () => clearTimeout(timeout)
  }, [notice])
  async function authenticate(mode, body) {
    const result = await api(`/auth/${mode}`, { method: 'POST', body })
    sessionStorage.setItem('cloudcommerce.token', result.token)
    setToken(result.token)
    setUser(result.user)
  }
  async function add(productId) {
    await request('/cart', { method: 'POST', body: { productId, quantity: 1 } })
    await refreshCart().catch(() => {})
    setNotice('Added to your bag.')
  }
  return <Store.Provider value={{ user, initializing, sessionError, cart, request, refreshCart, logout, authenticate, add, notice, setNotice }}>{children}</Store.Provider>
}

export function useStore() {
  return useContext(Store)
}

export function useResource(path, interval) {
  const { request } = useStore()
  const [state, setState] = useState({ path, data: null, error: '' })
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    let timer
    async function load() {
      let next = false
      try {
        const data = await request(path, { signal: controller.signal })
        if (controller.signal.aborted) return
        setState({ path, data, error: '' })
        next = interval && (!data.order || data.order.order_status === 'PENDING')
      } catch (error) {
        if (controller.signal.aborted) return
        setState((previous) => ({ path, data: previous.path === path ? previous.data : null, error: error.message }))
        next = interval && (!error.status || error.status >= 500)
      }
      if (next) timer = setTimeout(load, interval)
    }
    load()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [path, request, version, interval])
  return { ...(state.path === path ? state : { data: null, error: '' }), reload: () => setVersion((value) => value + 1) }
}
