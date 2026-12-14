import api from './api'
import {
  Automation,
  AutomationDefinitionPayload,
  AutomationExecution,
  Paginated,
} from '../types/automation.types'

/**
 * Fase 7.1 — serviço das automações no app.
 *
 * O escopo de usuário vem do token (injetado pelo interceptor de `api.ts`):
 * o app nunca envia `userId`. Todas as rotas do motor exigem JWT.
 */
export const automationService = {
  async list(page = 1, limit = 50): Promise<Paginated<Automation>> {
    const { data } = await api.get('/automations', { params: { page, limit } })
    return data
  },

  async getById(id: string): Promise<Automation> {
    const { data } = await api.get(`/automations/${id}`)
    return data
  },

  async create(payload: AutomationDefinitionPayload): Promise<Automation> {
    const { data } = await api.post('/automations', payload)
    return data
  },

  async update(id: string, payload: AutomationDefinitionPayload): Promise<Automation> {
    const { data } = await api.put(`/automations/${id}`, payload)
    return data
  },

  async toggle(id: string, isActive: boolean): Promise<Automation> {
    const { data } = await api.patch(`/automations/${id}/active`, { isActive })
    return data
  },

  async remove(id: string): Promise<void> {
    await api.delete(`/automations/${id}`)
  },

  async listExecutions(params: {
    automationId?: string
    status?: string
    page?: number
    limit?: number
  }): Promise<Paginated<AutomationExecution>> {
    const { data } = await api.get('/automation-executions', { params })
    return data
  },

  async getExecution(id: string): Promise<AutomationExecution> {
    const { data } = await api.get(`/automation-executions/${id}`)
    return data
  },

  async replayExecution(id: string): Promise<AutomationExecution> {
    const { data } = await api.post(`/automation-executions/${id}/replay`)
    return data
  },
}
