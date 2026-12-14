import Constants from 'expo-constants'
import { Platform } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import api from './api'

/**
 * Fase 7.1 — token de push do dispositivo (Expo Push).
 *
 * Regras:
 * - o token NUNCA é logado nem exibido; fica apenas no AsyncStorage local
 *   e no backend (tabela `device_push_tokens`);
 * - o registro é best-effort: uma falha de rede/permissão nunca derruba o
 *   login nem a abertura do app;
 * - no logout o token é desativado no backend ANTES de a sessão ser apagada
 *   (a rota exige JWT válido) e é removido do armazenamento local;
 * - em Expo Go não há token de push — nada é enviado ao backend.
 */

const STORAGE_KEY = '@north:pushToken'

export const isExpoGo = Constants.appOwnership === 'expo'

export interface RegisterPushTokenOptions {
  /** Só pedir permissão ao sistema quando explicitamente permitido (login). */
  requestPermission?: boolean
}

export async function registerDevicePushToken(
  options: RegisterPushTokenOptions = {},
): Promise<string | null> {
  if (isExpoGo) return null

  try {
    const Notifications = await import('expo-notifications')

    const current = await Notifications.getPermissionsAsync()
    if (current.status !== 'granted') {
      if (!options.requestPermission) return null
      const requested = await Notifications.requestPermissionsAsync()
      if (requested.status !== 'granted') return null
    }

    const { data } = await Notifications.getDevicePushTokenAsync()
    if (!data) return null

    await api.put('/devices/push-token', {
      token: data,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
    })

    await AsyncStorage.setItem(STORAGE_KEY, data)
    return data
  } catch {
    // Best-effort: falha de permissão, de rede ou Expo Go não é fatal.
    return null
  }
}

export async function unregisterDevicePushToken(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(STORAGE_KEY)
    if (!token) return

    await api.delete('/devices/push-token', { data: { token } })
    await AsyncStorage.removeItem(STORAGE_KEY)
  } catch {
    // Best-effort: se a chamada falhar, o token local é mantido para a
    // próxima tentativa (no próximo login o upsert já reatribui o token).
  }
}
