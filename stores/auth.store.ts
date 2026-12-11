import axios from 'axios'
import { create } from 'zustand'
import { authService } from '../services/auth.service'

interface User { id: string; name: string; email: string }

interface AuthStore {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  loadUser: () => Promise<void>
  updateUser: (data: { name: string }) => Promise<void>
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,

  loadUser: async () => {
    set({ isLoading: true })
    try {
      const auth = await authService.isAuthenticated()
      if (auth) {
        const user = await authService.getMe()
        set({ user, isAuthenticated: true })
      } else {
        set({ user: null, isAuthenticated: false })
      }
    } catch (error) {
      // Falha TEMPORÁRIA (rede, timeout ou HTTP 5xx) não encerra a sessão:
      // os tokens continuam no dispositivo e a próxima tentativa pode
      // renová-los (o refresh single-flight continua sendo o único mecanismo,
      // em `services/api.ts`). Só encerramos quando a falha é definitiva
      // (HTTP 4xx — inclui refresh com token inválido/expirado, que já apaga
      // os tokens lá) ou quando não existe contexto de sessão válido.
      const status = axios.isAxiosError(error) ? error.response?.status : undefined
      const isTemporaryFailure =
        axios.isAxiosError(error) && (status === undefined || status >= 500)

      if (isTemporaryFailure && (await authService.isAuthenticated())) {
        // Preserva o usuário já carregado; em partida fria ele continua
        // `null` (nenhum usuário fictício é criado).
        set({ isAuthenticated: true })
      } else {
        set({ user: null, isAuthenticated: false })
      }
    } finally {
      set({ isLoading: false })
    }
  },

  login: async (email, password) => {
    const res = await authService.login({ email, password })
    set({ user: res.user, isAuthenticated: true })
  },

  register: async (name, email, password) => {
    const res = await authService.register({ name, email, password })
    set({ user: res.user, isAuthenticated: true })
  },

  logout: async () => {
    await authService.logout()
    set({ user: null, isAuthenticated: false })
  },

  updateUser: async (data) => {
    const updated = await authService.updateProfile(data)
    set({ user: updated })
  },
}))
