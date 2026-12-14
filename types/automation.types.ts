/**
 * Fase 7.1 — tipos do motor de automações no app.
 *
 * O espelho do contrato do backend (`north-back/src/types/automation.types.ts`).
 * O app nunca inventa tipos: os catálogos são fechados e o servidor valida
 * novamente tudo que chega.
 */

export const AUTOMATION_TRIGGER_TYPES = ['SCHEDULE', 'INTERVAL', 'EVENT'] as const
export type AutomationTriggerType = (typeof AUTOMATION_TRIGGER_TYPES)[number]

export const AUTOMATION_SCHEDULE_KINDS = ['DAILY', 'WEEKLY', 'MONTHLY'] as const
export type AutomationScheduleKind = (typeof AUTOMATION_SCHEDULE_KINDS)[number]

export const AUTOMATION_INTERVAL_UNITS = ['MINUTES', 'HOURS', 'DAYS'] as const
export type AutomationIntervalUnit = (typeof AUTOMATION_INTERVAL_UNITS)[number]

export const AUTOMATION_EVENTS = ['TASK_COMPLETED', 'LEAD_CREATED'] as const
export type AutomationEvent = (typeof AUTOMATION_EVENTS)[number]

export const AUTOMATION_CONDITION_TYPES = [
  'FIELD_EQUALS',
  'FIELD_NOT_EQUALS',
  'FIELD_CONTAINS',
  'FIELD_GREATER_THAN',
  'FIELD_LESS_THAN',
  'IS_WEEKDAY',
  'TIME_WINDOW',
] as const
export type AutomationConditionType = (typeof AUTOMATION_CONDITION_TYPES)[number]

export const AUTOMATION_ACTION_TYPES = ['CREATE_TASK', 'ADD_ACTIVITY_LOG', 'SEND_PUSH'] as const
export type AutomationActionType = (typeof AUTOMATION_ACTION_TYPES)[number]

export const AUTOMATION_ACTIVITY_TYPES = [
  'NOTE',
  'CONTACT_MADE',
  'REPLY_RECEIVED',
  'PROPOSAL_SENT',
  'NEGOTIATION_STARTED',
  'DEAL_CLOSED',
  'PROJECT_STARTED',
  'PAYMENT_RECEIVED',
  'DELIVERY_MADE',
  'SUPPORT_STARTED',
] as const
export type AutomationActivityType = (typeof AUTOMATION_ACTIVITY_TYPES)[number]

export const AUTOMATION_EXECUTION_STATUSES = [
  'PENDING',
  'RUNNING',
  'SUCCESS',
  'FAILED',
  'SKIPPED',
  'CANCELLED',
] as const
export type AutomationExecutionStatus = (typeof AUTOMATION_EXECUTION_STATUSES)[number]

export type AutomationTriggerConfig =
  | { kind: 'DAILY'; time: string }
  | { kind: 'WEEKLY'; time: string; weekdays: number[] }
  | { kind: 'MONTHLY'; time: string; day: number }
  | { every: number; unit: AutomationIntervalUnit }
  | { event: AutomationEvent }

export type AutomationConditionConfig = {
  path?: string
  value?: string | number | boolean | null
  weekdays?: number[]
  start?: string
  end?: string
}

export interface AutomationTrigger {
  id?: string
  type: AutomationTriggerType
  config: AutomationTriggerConfig
  isActive?: boolean
}

export interface AutomationCondition {
  id?: string
  order?: number
  type: AutomationConditionType
  config: AutomationConditionConfig
  negate?: boolean
}

export interface AutomationAction {
  id?: string
  order?: number
  type: AutomationActionType
  config: {
    title?: string
    description?: string
    priority?: number
    dueOffsetDays?: number
    type?: AutomationActivityType
    body?: string
  }
  isActive?: boolean
}

export interface AutomationSchedule {
  id: string
  kind: string
  nextRunAt?: string | null
  isActive: boolean
}

export interface Automation {
  id: string
  name: string
  description?: string | null
  isActive: boolean
  timezone: string
  triggers: AutomationTrigger[]
  conditions: AutomationCondition[]
  actions: AutomationAction[]
  schedules?: AutomationSchedule[]
  createdAt?: string
  updatedAt?: string
}

export interface AutomationExecutionAction {
  id: string
  order?: number
  type: string
  status: string
  effectKey?: string
  /**
   * Status real do efeito (SENDING/SENT/DELIVERED/FAILED/AMBIGUOUS).
   * Só existe para ações SEND_PUSH: `status` acima é o resultado da AÇÃO
   * (SUCCESS quando a Expo aceita o envio), e não o da entrega.
   */
  pushStatus?: string | null
  result?: unknown
  errorMessage?: string | null
  startedAt?: string | null
  finishedAt?: string | null
}

export interface AutomationExecution {
  id: string
  automationId: string
  status: string
  occurrenceKey: string
  attempt?: number
  maxAttempts?: number
  scheduledFor: string
  createdAt: string
  startedAt?: string | null
  finishedAt?: string | null
  durationMs?: number | null
  errorCode?: string | null
  errorMessage?: string | null
  automation?: { id: string; name: string }
  actions?: AutomationExecutionAction[]
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  limit: number
}

export interface AutomationDefinitionPayload {
  name: string
  description?: string
  isActive: boolean
  triggers: AutomationTrigger[]
  conditions: AutomationCondition[]
  actions: AutomationAction[]
}
