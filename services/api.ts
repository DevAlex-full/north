import axios, {
  AxiosError,
  AxiosInstance,
  InternalAxiosRequestConfig,
} from 'axios'
import AsyncStorage from '@react-native-async-storage/async-storage'

const PRODUCTION_API_URL = 'https://north-back.onrender.com/api/v1'

/**
 * A URL definida em EXPO_PUBLIC_API_URL existe exclusivamente para o
 * desenvolvimento local via Metro/Expo Go.
 *
 * Em builds instaladas e atualizações OTA (__DEV__ === false), a aplicação
 * IGNORA completamente EXPO_PUBLIC_API_URL e usa sempre o endpoint fixo de
 * produção. Isso impede que um `.env.local`, variável de shell ou cache do
 * Metro incorpore acidentalmente um IP privado (192.168.x.x/localhost) em uma
 * OTA publicada para o aplicativo instalado.
 */
const ENV_API_URL = process.env.EXPO_PUBLIC_API_URL?.trim()
const DEVELOPMENT_API_URL = ENV_API_URL || PRODUCTION_API_URL
const BASE_URL = (__DEV__ ? DEVELOPMENT_API_URL : PRODUCTION_API_URL).replace(
  /\/+$/,
  ''
)

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean
}

/**
 * Otimização de desempenho — cache em memória dos tokens de autenticação.
 *
 * Antes, TODA requisição HTTP fazia um `AsyncStorage.getItem` (leitura
 * assíncrona de disco, serializada pela bridge do React Native) só para
 * montar o header Authorization. Como cada tela dispara várias requisições
 * ao ganhar foco, isso adicionava latência a todas elas. Os tokens só
 * mudam em login/register/refresh/logout, então passam a ser lidos do
 * disco uma única vez por sessão do processo e atualizados em memória
 * junto com o disco (`setAuthTokens`/`clearAuthSession`).
 *
 * Todas as leituras/escritas de `@north:token` e `@north:refreshToken` do
 * app ficam neste arquivo e em `auth.service.ts`, que usa estes mesmos
 * helpers — não existe outro escritor capaz de deixar o cache obsoleto.
 */
let cachedAccessToken: string | null | undefined
let cachedRefreshToken: string | null | undefined
let accessTokenLoad: Promise<string | null> | null = null
let refreshTokenLoad: Promise<string | null> | null = null

async function getAccessToken(): Promise<string | null> {
  if (cachedAccessToken !== undefined) return cachedAccessToken

  if (!accessTokenLoad) {
    accessTokenLoad = AsyncStorage.getItem('@north:token')
      .then((storedToken) => {
        // Login/logout/refresh pode ter atualizado o cache enquanto o disco
        // estava sendo lido. Nesse caso, o valor mais recente sempre vence.
        const token = cachedAccessToken === undefined ? storedToken : cachedAccessToken
        cachedAccessToken = token
        return token
      })
      .finally(() => {
        accessTokenLoad = null
      })
  }

  return accessTokenLoad
}

async function getRefreshToken(): Promise<string | null> {
  if (cachedRefreshToken !== undefined) return cachedRefreshToken

  if (!refreshTokenLoad) {
    refreshTokenLoad = AsyncStorage.getItem('@north:refreshToken')
      .then((storedToken) => {
        const token = cachedRefreshToken === undefined ? storedToken : cachedRefreshToken
        cachedRefreshToken = token
        return token
      })
      .finally(() => {
        refreshTokenLoad = null
      })
  }

  return refreshTokenLoad
}

/** Persiste o par de tokens no disco e no cache em memória (login/register/refresh). */
export async function setAuthTokens(accessToken: string, refreshToken: string): Promise<void> {
  await AsyncStorage.multiSet([
    ['@north:token', accessToken],
    ['@north:refreshToken', refreshToken],
  ])
  // Só expõe o par novo às próximas requisições depois de persisti-lo. Se a
  // gravação falhar, o cache continua representando a sessão anterior.
  cachedAccessToken = accessToken
  cachedRefreshToken = refreshToken
}

/** Remove a sessão do disco e do cache em memória (logout/login/refresh inválido). */
export async function clearAuthSession(): Promise<void> {
  cachedAccessToken = null
  cachedRefreshToken = null
  await AsyncStorage.multiRemove([
    '@north:token',
    '@north:refreshToken',
    '@north:user',
  ])
}

/** Equivalente ao antigo `isAuthenticated()`, sem releitura de disco por chamada. */
export async function hasAccessToken(): Promise<boolean> {
  return !!(await getAccessToken())
}

console.log('[North API] Ambiente:', __DEV__ ? 'development' : 'production')
console.log(
  '[North API] Origem da URL:',
  __DEV__ && ENV_API_URL
    ? 'EXPO_PUBLIC_API_URL (somente desenvolvimento)'
    : 'endpoint fixo de produção'
)
console.log('[North API] URL utilizada:', BASE_URL)

const api: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Injeta o access token nas rotas protegidas.
api.interceptors.request.use(async (config) => {
  const url = config.url ?? ''

  const isPublicAuthRoute =
    url.includes('/auth/login') ||
    url.includes('/auth/register') ||
    url.includes('/auth/refresh')

  if (!isPublicAuthRoute) {
    const token = await getAccessToken()

    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
  }

  return config
})

// Renova automaticamente o access token quando a API retorna 401.
//
// Otimização de desempenho/estabilidade — refresh em "single flight": o
// backend ROTACIONA o refresh token a cada chamada (revoga o anterior), e
// as telas disparam várias requisições em paralelo. Antes, cada 401 abria
// o seu próprio POST /auth/refresh: só o primeiro era válido, os demais
// usavam um token já revogado, falhavam e apagavam a sessão do usuário —
// além de multiplicar requisições. Agora todas as requisições que recebem
// 401 ao mesmo tempo dividem UMA única renovação e repetem a chamada
// original com o mesmo token novo.
let refreshPromise: Promise<string> | null = null

/**
 * Sinaliza que não existe refresh token utilizável — a sessão é realmente
 * inválida e precisa ser encerrada. Erros de rede NÃO usam esta classe:
 * uma falha temporária de rede não invalida a sessão.
 */
class MissingRefreshTokenError extends Error {
  constructor() {
    super('Refresh token não encontrado')
    this.name = 'MissingRefreshTokenError'
  }
}

/**
 * Decide se a falha do refresh deve encerrar a sessão.
 *
 * - Token ausente (sem refresh token no dispositivo) → sessão encerrada.
 * - Resposta HTTP 4xx do backend (token recusado/inválido/expirado) →
 *   sessão encerrada: o refresh token já não serve para renovar nada.
 * - Erro de rede/timeout (sem resposta HTTP) e HTTP 5xx → sessão
 *   PRESERVADA, para que a próxima tentativa possa renovar o token. Sem
 *   isso, uma queda de rede no app derrubava o usuário do aplicativo.
 * - Falha inesperada não-Axios (ex.: erro de persistência local depois da
 *   rotação do token) → sessão encerrada, porque o token novo já foi
 *   emitido pelo backend e o antigo foi revogado.
 */
function shouldClearSessionAfterRefreshFailure(error: unknown): boolean {
  if (error instanceof MissingRefreshTokenError) return true

  if (axios.isAxiosError(error)) {
    const status = error.response?.status
    if (status === undefined) return false
    return status >= 400 && status < 500
  }

  return true
}

function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const refreshToken = await getRefreshToken()

        if (!refreshToken) {
          throw new MissingRefreshTokenError()
        }

        const { data } = await axios.post<{
          accessToken: string
          refreshToken: string
        }>(
          `${BASE_URL}/auth/refresh`,
          { refreshToken },
          {
            headers: {
              'Content-Type': 'application/json',
            },
            timeout: 15000,
          }
        )

        await setAuthTokens(data.accessToken, data.refreshToken)
        return data.accessToken
      } catch (refreshError) {
        // Falha de rede NÃO encerra a sessão; token inválido/ausente encerra.
        if (shouldClearSessionAfterRefreshFailure(refreshError)) {
          await clearAuthSession()
        }
        throw refreshError
      } finally {
        // Libera a Promise compartilhada em ambos os caminhos (sucesso e
        // falha), permitindo nova tentativa de renovação no próximo 401.
        refreshPromise = null
      }
    })()
  }

  return refreshPromise
}

api.interceptors.response.use(
  (response) => response,

  async (error: AxiosError) => {
    const originalRequest = error.config as
      | RetryableRequestConfig
      | undefined

    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._retry
    ) {
      return Promise.reject(error)
    }

    originalRequest._retry = true

    try {
      const accessToken = await refreshAccessToken()

      originalRequest.headers.Authorization = `Bearer ${accessToken}`

      return api(originalRequest)
    } catch (refreshError) {
      return Promise.reject(refreshError)
    }
  }
)

export {
  BASE_URL,
  PRODUCTION_API_URL,
}

export default api
