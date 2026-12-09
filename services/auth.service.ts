import api, { setAuthTokens, clearAuthSession, hasAccessToken } from './api'
import AsyncStorage from '@react-native-async-storage/async-storage'

export interface LoginData { email: string; password: string }
export interface RegisterData { name: string; email: string; password: string }

export const authService = {
  async login(data: LoginData) {
    await clearAuthSession()

    const res = await api.post('/auth/login', data)

    // setAuthTokens atualiza o disco E o cache em memória usado pelo
    // interceptor de `api.ts` — gravar só no AsyncStorage deixaria o
    // cache com o token antigo (ou nulo) após o login.
    await setAuthTokens(res.data.accessToken, res.data.refreshToken)
    await AsyncStorage.setItem('@north:user', JSON.stringify(res.data.user))

    return res.data
  },

  async register(data: RegisterData) {
    const res = await api.post('/auth/register', data)
    await setAuthTokens(res.data.accessToken, res.data.refreshToken)
    await AsyncStorage.setItem('@north:user', JSON.stringify(res.data.user))
    return res.data
  },

  async logout() {
    try { await api.post('/auth/logout') } catch { }
    await clearAuthSession()
  },

  async getMe() {
    const res = await api.get('/auth/me')
    return res.data
  },

  async updateProfile(data: { name: string }) {
    const res = await api.put('/auth/profile', data)
    return res.data
  },

  async updateSettings(data: any) {
    const res = await api.put('/auth/settings', data)
    return res.data
  },

  async updateNotifications(data: any) {
    const res = await api.put('/auth/notifications', data)
    return res.data
  },

  async getStoredUser() {
    const raw = await AsyncStorage.getItem('@north:user')
    return raw ? JSON.parse(raw) : null
  },

  async isAuthenticated() {
    return hasAccessToken()
  },
}
