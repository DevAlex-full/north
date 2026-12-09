import { useState, useEffect, useCallback, useRef } from 'react'
import { projectService } from '../services/project.service'
import type { ProjectFinance } from '../types/project.types'

interface UseProjectsFinanceResult {
  financeByProjectId: Record<string, ProjectFinance>
  isLoading: boolean
  reload: () => Promise<void>
}

/**
 * Otimização de desempenho — no máximo 2 chamadas de financeiro em voo ao
 * mesmo tempo. O backend usa `connection_limit=1` no pool do Prisma, então
 * disparar N `GET /projects/:id/finance` simultâneos (um por projeto de
 * cliente) não acelerava nada: as queries só disputavam a única conexão,
 * aumentando o tempo de espera do pool (mesma origem do incidente P2024).
 * O resultado é idêntico — mesmas chamadas, mesma tolerância a erro por
 * projeto (`null`), mesmo mapa final — só muda o pico de concorrência.
 */
const MAX_CONCURRENT_FINANCE_REQUESTS = 2

async function fetchAllFinances(projectIds: string[]): Promise<Array<ProjectFinance | null>> {
  const results: Array<ProjectFinance | null> = new Array(projectIds.length).fill(null)
  let nextIndex = 0

  const workers = Array.from(
    { length: Math.min(MAX_CONCURRENT_FINANCE_REQUESTS, projectIds.length) },
    async () => {
      while (nextIndex < projectIds.length) {
        const index = nextIndex++
        results[index] = await projectService.getFinance(projectIds[index]).catch(() => null)
      }
    }
  )

  await Promise.all(workers)
  return results
}

/**
 * Busca o financeiro (GET /projects/:id/finance) de vários projetos,
 * retornando um mapa `projectId -> ProjectFinance`.
 * Reaproveita exclusivamente `projectService.getFinance` — o mesmo método
 * já usado por `useProjectFinance` (Fase 4.1C) — sem nenhum endpoint novo.
 */
export function useProjectsFinance(projectIds: string[]): UseProjectsFinanceResult {
  const [financeByProjectId, setFinanceByProjectId] = useState<Record<string, ProjectFinance>>({})
  const [isLoading, setIsLoading] = useState(false)

  // Usado como dependência estável do useCallback abaixo, evitando refetch
  // a cada novo array (mesmo conteúdo) recebido em cada render da tela.
  const idsKey = projectIds.join(',')

  // Guarda de corrida: identifica o carregamento mais recente. Sem isso,
  // duas cargas sobrepostas (ex.: a lista de projetos muda, ou um
  // pull-to-refresh ocorre durante a carga inicial) podiam terminar fora de
  // ordem e a resposta ANTIGA sobrescrevia o mapa da lista NOVA.
  const requestIdRef = useRef(0)

  const reload = useCallback(async () => {
    const requestId = ++requestIdRef.current

    if (projectIds.length === 0) {
      setFinanceByProjectId({})
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    try {
      const results = await fetchAllFinances(projectIds)
      // Um reload mais novo já assumiu: descarta este resultado em vez de
      // sobrescrever o estado com dados da lista anterior.
      if (requestId !== requestIdRef.current) return

      const map: Record<string, ProjectFinance> = {}
      projectIds.forEach((id, i) => {
        const result = results[i]
        if (result) map[id] = result
      })
      setFinanceByProjectId(map)
    } finally {
      // Só a carga mais recente controla o indicador de carregamento.
      if (requestId === requestIdRef.current) setIsLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey])

  useEffect(() => {
    reload()
  }, [reload])

  return { financeByProjectId, isLoading, reload }
}