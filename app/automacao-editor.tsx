import React, { useEffect, useState } from 'react'
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
} from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { automationService } from '../services/automation.service'
import type {
  AutomationAction,
  AutomationActionType,
  AutomationActivityType,
  AutomationCondition,
  AutomationConditionType,
  AutomationDefinitionPayload,
  AutomationEvent,
  AutomationIntervalUnit,
  AutomationScheduleKind,
  AutomationTriggerType,
} from '../types/automation.types'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { COLORS, SPACING, FONT_SIZE, RADIUS } from '../constants/theme'

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

const TRIGGER_OPTIONS = [
  { label: '📅 Agendamento', value: 'SCHEDULE' },
  { label: '🔁 Intervalo', value: 'INTERVAL' },
  { label: '⚡ Evento', value: 'EVENT' },
]

const SCHEDULE_KIND_OPTIONS = [
  { label: 'Todo dia', value: 'DAILY' },
  { label: 'Semanal', value: 'WEEKLY' },
  { label: 'Mensal', value: 'MONTHLY' },
]

const INTERVAL_UNIT_OPTIONS = [
  { label: 'Minutos', value: 'MINUTES' },
  { label: 'Horas', value: 'HOURS' },
  { label: 'Dias', value: 'DAYS' },
]

const EVENT_OPTIONS = [
  { label: 'Tarefa concluída', value: 'TASK_COMPLETED' },
  { label: 'Lead criado', value: 'LEAD_CREATED' },
]

const CONDITION_OPTIONS = [
  { label: 'Campo igual a', value: 'FIELD_EQUALS' },
  { label: 'Campo diferente de', value: 'FIELD_NOT_EQUALS' },
  { label: 'Campo contém', value: 'FIELD_CONTAINS' },
  { label: 'Campo maior que', value: 'FIELD_GREATER_THAN' },
  { label: 'Campo menor que', value: 'FIELD_LESS_THAN' },
  { label: 'Dia da semana', value: 'IS_WEEKDAY' },
  { label: 'Faixa de horário', value: 'TIME_WINDOW' },
]

const ACTION_OPTIONS = [
  { label: '✅ Criar tarefa', value: 'CREATE_TASK' },
  { label: '📝 Registrar atividade', value: 'ADD_ACTIVITY_LOG' },
  { label: '🔔 Enviar push', value: 'SEND_PUSH' },
]

const ACTIVITY_OPTIONS = [
  { label: 'Nota', value: 'NOTE' },
  { label: 'Contato feito', value: 'CONTACT_MADE' },
  { label: 'Resposta recebida', value: 'REPLY_RECEIVED' },
  { label: 'Proposta enviada', value: 'PROPOSAL_SENT' },
  { label: 'Negociação iniciada', value: 'NEGOTIATION_STARTED' },
  { label: 'Negócio fechado', value: 'DEAL_CLOSED' },
  { label: 'Projeto iniciado', value: 'PROJECT_STARTED' },
  { label: 'Pagamento recebido', value: 'PAYMENT_RECEIVED' },
  { label: 'Entrega feita', value: 'DELIVERY_MADE' },
  { label: 'Suporte iniciado', value: 'SUPPORT_STARTED' },
]

const PRIORITY_OPTIONS = [
  { label: '🔴 Alta', value: '1' },
  { label: '🟡 Média', value: '2' },
  { label: '🟢 Baixa', value: '3' },
]

const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

function defaultTrigger(): { type: AutomationTriggerType; config: any } {
  return { type: 'SCHEDULE', config: { kind: 'DAILY', time: '09:00' } }
}

function defaultCondition(): AutomationCondition {
  // O campo começa VAZIO de propósito: uma condição pré-preenchida com
  // "event.type" e valor "" parecia pronta, mas nunca era verdadeira em
  // gatilhos de agendamento (não existe `event` no contexto) e a execução
  // saía como SKIPPED sem o usuário entender por quê. Agora o validate()
  // exige o campo antes de salvar — o exemplo fica no placeholder do Input.
  return { type: 'FIELD_EQUALS', config: { path: '', value: '' }, negate: false }
}

function defaultAction(): AutomationAction {
  return { type: 'CREATE_TASK', config: { title: '', priority: 2 } }
}

function actionConfigFor(type: AutomationActionType): AutomationAction['config'] {
  if (type === 'CREATE_TASK') return { title: '', priority: 2 }
  if (type === 'ADD_ACTIVITY_LOG') return { title: '', type: 'NOTE' as AutomationActivityType }
  return { title: '', body: '' }
}

function toggleWeekday(values: number[] | undefined, day: number): number[] {
  const current = values || []
  return current.includes(day) ? current.filter((item) => item !== day) : [...current, day].sort()
}

export default function AutomacaoEditorScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ id?: string }>()
  const automationId = typeof params.id === 'string' ? params.id : undefined

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [trigger, setTrigger] = useState(defaultTrigger())
  const [conditions, setConditions] = useState<AutomationCondition[]>([])
  const [actions, setActions] = useState<AutomationAction[]>([defaultAction()])
  const [loading, setLoading] = useState(!!automationId)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!automationId) return
    let cancelled = false
    ;(async () => {
      try {
        const automation = await automationService.getById(automationId)
        if (cancelled) return
        setName(automation.name || '')
        setDescription(automation.description || '')
        setIsActive(automation.isActive !== false)
        const firstTrigger = automation.triggers?.[0]
        if (firstTrigger) {
          setTrigger({ type: firstTrigger.type, config: { ...(firstTrigger.config as any) } })
        }
        setConditions(
          (automation.conditions || []).map((condition) => ({
            type: condition.type,
            config: { ...(condition.config as any) },
            negate: !!condition.negate,
          })),
        )
        setActions(
          (automation.actions || []).map((action) => ({
            type: action.type,
            config: { ...(action.config as any) },
          })),
        )
      } catch {
        if (!cancelled) Alert.alert('Erro', 'Não foi possível carregar a automação.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [automationId])

  const updateTriggerConfig = (patch: any) => {
    setTrigger((current) => ({ ...current, config: { ...current.config, ...patch } }))
  }

  const changeTriggerType = (value: string) => {
    const type = value as AutomationTriggerType
    if (type === 'SCHEDULE') setTrigger({ type, config: { kind: 'DAILY', time: '09:00' } })
    else if (type === 'INTERVAL') setTrigger({ type, config: { every: 30, unit: 'MINUTES' } })
    else setTrigger({ type, config: { event: 'TASK_COMPLETED' } })
  }

  const changeScheduleKind = (value: string) => {
    const kind = value as AutomationScheduleKind
    if (kind === 'DAILY') updateTriggerConfig({ kind, time: '09:00' })
    else if (kind === 'WEEKLY') updateTriggerConfig({ kind, time: '09:00', weekdays: [1, 2, 3, 4, 5] })
    else updateTriggerConfig({ kind, time: '09:00', day: 1 })
  }

  const updateCondition = (index: number, patch: Partial<AutomationCondition>) => {
    setConditions((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  const updateConditionConfig = (index: number, patch: any) => {
    setConditions((current) =>
      current.map((item, i) => (i === index ? { ...item, config: { ...item.config, ...patch } } : item)),
    )
  }

  const changeConditionType = (index: number, value: string) => {
    const type = value as AutomationConditionType
    let config: any = { path: '', value: '' }
    if (type === 'IS_WEEKDAY') config = { weekdays: [1, 2, 3, 4, 5] }
    if (type === 'TIME_WINDOW') config = { start: '08:00', end: '18:00' }
    if (type === 'FIELD_GREATER_THAN' || type === 'FIELD_LESS_THAN') config = { path: '', value: 0 }
    updateCondition(index, { type, config })
  }

  const updateAction = (index: number, patch: Partial<AutomationAction>) => {
    setActions((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  const updateActionConfig = (index: number, patch: any) => {
    setActions((current) =>
      current.map((item, i) => (i === index ? { ...item, config: { ...item.config, ...patch } } : item)),
    )
  }

  const changeActionType = (index: number, value: string) => {
    updateAction(index, { type: value as AutomationActionType, config: actionConfigFor(value as AutomationActionType) })
  }

  const validate = (): string | null => {
    if (!name.trim()) return 'Dê um nome para a automação.'

    if (trigger.type === 'SCHEDULE') {
      const kind = trigger.config.kind as AutomationScheduleKind
      const time = String(trigger.config.time || '')
      if (!TIME_PATTERN.test(time)) return 'Horário inválido (use HH:mm).'
      if (kind === 'WEEKLY' && !(trigger.config.weekdays || []).length) {
        return 'Escolha ao menos um dia da semana.'
      }
      if (kind === 'MONTHLY') {
        const day = Number(trigger.config.day)
        if (!Number.isInteger(day) || day < 1 || day > 31) return 'Dia do mês inválido (1–31).'
      }
    }

    if (trigger.type === 'INTERVAL') {
      const every = Number(trigger.config.every)
      if (!Number.isInteger(every) || every < 1 || every > 10080) return 'Intervalo inválido (1–10080).'
    }

    for (const condition of conditions) {
      if (condition.type === 'IS_WEEKDAY') {
        if (!(condition.config.weekdays || []).length) return 'Escolha ao menos um dia da semana.'
        continue
      }
      if (condition.type === 'TIME_WINDOW') {
        if (!TIME_PATTERN.test(String(condition.config.start || ''))) return 'Início da faixa inválido (HH:mm).'
        if (!TIME_PATTERN.test(String(condition.config.end || ''))) return 'Fim da faixa inválido (HH:mm).'
        continue
      }
      if (!String(condition.config.path || '').trim()) return 'Informe o campo da condição.'
    }

    if (!actions.length) return 'Adicione ao menos uma ação.'

    for (const action of actions) {
      if (!String(action.config.title || '').trim()) return 'Toda ação precisa de um título.'
      if (action.type === 'SEND_PUSH' && !String(action.config.body || '').trim()) {
        return 'A ação de push precisa de uma mensagem.'
      }
    }

    return null
  }

  const buildPayload = (): AutomationDefinitionPayload => {
    let triggerConfig: any
    if (trigger.type === 'SCHEDULE') {
      const kind = trigger.config.kind as AutomationScheduleKind
      triggerConfig =
        kind === 'WEEKLY'
          ? { kind, time: trigger.config.time, weekdays: trigger.config.weekdays }
          : kind === 'MONTHLY'
            ? { kind, time: trigger.config.time, day: Number(trigger.config.day) }
            : { kind: 'DAILY', time: trigger.config.time }
    } else if (trigger.type === 'INTERVAL') {
      triggerConfig = { every: Number(trigger.config.every), unit: trigger.config.unit }
    } else {
      triggerConfig = { event: trigger.config.event }
    }

    const payloadConditions = conditions.map((condition, index) => {
      let config: any
      if (condition.type === 'IS_WEEKDAY') {
        config = { weekdays: condition.config.weekdays }
      } else if (condition.type === 'TIME_WINDOW') {
        config = { start: condition.config.start, end: condition.config.end }
      } else if (condition.type === 'FIELD_GREATER_THAN' || condition.type === 'FIELD_LESS_THAN') {
        config = { path: String(condition.config.path || '').trim(), value: Number(condition.config.value) }
      } else {
        config = { path: String(condition.config.path || '').trim(), value: condition.config.value ?? '' }
      }
      return { type: condition.type, config, negate: !!condition.negate, order: index }
    })

    const payloadActions = actions.map((action, index) => {
      let config: any
      if (action.type === 'CREATE_TASK') {
        config = {
          title: String(action.config.title || '').trim(),
          priority: Number(action.config.priority) || 2,
        }
        if (action.config.description) config.description = String(action.config.description)
        if (action.config.dueOffsetDays !== undefined && action.config.dueOffsetDays !== null && action.config.dueOffsetDays !== ('' as any)) {
          config.dueOffsetDays = Number(action.config.dueOffsetDays)
        }
      } else if (action.type === 'ADD_ACTIVITY_LOG') {
        config = {
          title: String(action.config.title || '').trim(),
          type: (action.config.type || 'NOTE') as AutomationActivityType,
        }
        if (action.config.description) config.description = String(action.config.description)
      } else {
        config = {
          title: String(action.config.title || '').trim(),
          body: String(action.config.body || '').trim(),
        }
      }
      return { type: action.type, config, order: index }
    })

    return {
      name: name.trim(),
      description: description.trim() || undefined,
      isActive,
      triggers: [{ type: trigger.type, config: triggerConfig, isActive: true }],
      conditions: payloadConditions,
      actions: payloadActions,
    }
  }

  const save = async () => {
    const problem = validate()
    if (problem) {
      Alert.alert('Revise a automação', problem)
      return
    }

    setSaving(true)
    try {
      const payload = buildPayload()
      if (automationId) await automationService.update(automationId, payload)
      else await automationService.create(payload)
      router.back()
    } catch (error: any) {
      const message = error?.response?.data?.message || 'Não foi possível salvar a automação.'
      Alert.alert('Erro', message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={{ color: COLORS.textMuted }}>Carregando automação...</Text>
      </View>
    )
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={{ color: COLORS.primary, fontSize: FONT_SIZE.lg }}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{automationId ? '✏️ Editar automação' : '➕ Nova automação'}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: SPACING.md, paddingBottom: SPACING.xxl }} keyboardShouldPersistTaps="handled">
        <Text style={styles.sectionLabel}>Identificação</Text>
        <Card>
          <Input label="Nome" value={name} onChangeText={setName} placeholder="Ex.: Cobrar lead no dia seguinte" />
          <Input
            label="Descrição (opcional)"
            value={description}
            onChangeText={setDescription}
            placeholder="Para que serve esta regra?"
            multiline
            numberOfLines={2}
          />
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Ativa</Text>
            <Switch
              value={isActive}
              onValueChange={setIsActive}
              trackColor={{ false: COLORS.surfaceLight, true: COLORS.primary + '88' }}
              thumbColor={isActive ? COLORS.primary : COLORS.textMuted}
            />
          </View>
        </Card>

        <Text style={styles.sectionLabel}>Gatilho</Text>
        <Card>
          <Select
            label="Quando acontece"
            value={trigger.type}
            options={TRIGGER_OPTIONS}
            onChange={changeTriggerType}
          />

          {trigger.type === 'SCHEDULE' && (
            <>
              <Select
                label="Repetição"
                value={String(trigger.config.kind)}
                options={SCHEDULE_KIND_OPTIONS}
                onChange={changeScheduleKind}
              />
              <Input
                label="Horário (HH:mm)"
                value={String(trigger.config.time || '')}
                onChangeText={(text) => updateTriggerConfig({ time: text })}
                placeholder="09:00"
              />
              {trigger.config.kind === 'WEEKLY' && (
                <WeekdayPicker
                  values={(trigger.config.weekdays as number[]) || []}
                  onChange={(values) => updateTriggerConfig({ weekdays: values })}
                />
              )}
              {trigger.config.kind === 'MONTHLY' && (
                <Input
                  label="Dia do mês"
                  value={String(trigger.config.day ?? 1)}
                  onChangeText={(text) => updateTriggerConfig({ day: text.replace(/\D/g, '') })}
                  keyboardType="number-pad"
                  placeholder="1"
                />
              )}
            </>
          )}

          {trigger.type === 'INTERVAL' && (
            <>
              <Input
                label="A cada (quantidade)"
                value={String(trigger.config.every ?? 30)}
                onChangeText={(text) => updateTriggerConfig({ every: text.replace(/\D/g, '') })}
                keyboardType="number-pad"
                placeholder="30"
              />
              <Select
                label="Unidade"
                value={String(trigger.config.unit || 'MINUTES')}
                options={INTERVAL_UNIT_OPTIONS}
                onChange={(value) => updateTriggerConfig({ unit: value as AutomationIntervalUnit })}
              />
            </>
          )}

          {trigger.type === 'EVENT' && (
            <Select
              label="Evento"
              value={String(trigger.config.event || 'TASK_COMPLETED')}
              options={EVENT_OPTIONS}
              onChange={(value) => updateTriggerConfig({ event: value as AutomationEvent })}
            />
          )}
        </Card>

        <Text style={styles.sectionLabel}>Condições (opcional)</Text>
        <Card>
          {conditions.length === 0 && (
            <Text style={styles.hint}>
              Sem condições, a ação acontece sempre que o gatilho for disparado.
            </Text>
          )}

          {conditions.map((condition, index) => (
            <View key={`condition-${index}`} style={styles.itemBox}>
              <View style={styles.rowBetween}>
                <Text style={styles.itemTitle}>Condição {index + 1}</Text>
                <TouchableOpacity onPress={() => setConditions((current) => current.filter((_, i) => i !== index))}>
                  <Text style={{ color: COLORS.danger, fontSize: FONT_SIZE.sm, fontWeight: '600' }}>Remover</Text>
                </TouchableOpacity>
              </View>

              <Select
                label="Tipo"
                value={condition.type}
                options={CONDITION_OPTIONS}
                onChange={(value) => changeConditionType(index, value)}
              />

              {(condition.type === 'FIELD_EQUALS' ||
                condition.type === 'FIELD_NOT_EQUALS' ||
                condition.type === 'FIELD_CONTAINS' ||
                condition.type === 'FIELD_GREATER_THAN' ||
                condition.type === 'FIELD_LESS_THAN') && (
                <>
                  <Input
                    label="Campo"
                    value={String(condition.config.path || '')}
                    onChangeText={(text) => updateConditionConfig(index, { path: text })}
                    placeholder="event.type"
                  />
                  <Input
                    label="Valor"
                    value={String(condition.config.value ?? '')}
                    onChangeText={(text) => updateConditionConfig(index, { value: text })}
                    keyboardType={
                      condition.type === 'FIELD_GREATER_THAN' || condition.type === 'FIELD_LESS_THAN'
                        ? 'numeric'
                        : 'default'
                    }
                    placeholder="TASK_COMPLETED"
                  />
                </>
              )}

              {condition.type === 'IS_WEEKDAY' && (
                <WeekdayPicker
                  values={(condition.config.weekdays as number[]) || []}
                  onChange={(values) => updateConditionConfig(index, { weekdays: values })}
                />
              )}

              {condition.type === 'TIME_WINDOW' && (
                <>
                  <Input
                    label="Início (HH:mm)"
                    value={String(condition.config.start || '')}
                    onChangeText={(text) => updateConditionConfig(index, { start: text })}
                    placeholder="08:00"
                  />
                  <Input
                    label="Fim (HH:mm)"
                    value={String(condition.config.end || '')}
                    onChangeText={(text) => updateConditionConfig(index, { end: text })}
                    placeholder="18:00"
                  />
                </>
              )}

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Negar condição</Text>
                <Switch
                  value={!!condition.negate}
                  onValueChange={(value) => updateCondition(index, { negate: value })}
                  trackColor={{ false: COLORS.surfaceLight, true: COLORS.primary + '88' }}
                  thumbColor={condition.negate ? COLORS.primary : COLORS.textMuted}
                />
              </View>
            </View>
          ))}

          {conditions.length < 10 && (
            <Button
              title="➕ Adicionar condição"
              onPress={() => setConditions((current) => [...current, defaultCondition()])}
              variant="secondary"
              size="sm"
            />
          )}
        </Card>

        <Text style={styles.sectionLabel}>Ações</Text>
        <Card>
          {actions.map((action, index) => (
            <View key={`action-${index}`} style={styles.itemBox}>
              <View style={styles.rowBetween}>
                <Text style={styles.itemTitle}>Ação {index + 1}</Text>
                {actions.length > 1 && (
                  <TouchableOpacity onPress={() => setActions((current) => current.filter((_, i) => i !== index))}>
                    <Text style={{ color: COLORS.danger, fontSize: FONT_SIZE.sm, fontWeight: '600' }}>Remover</Text>
                  </TouchableOpacity>
                )}
              </View>

              <Select
                label="O que fazer"
                value={action.type}
                options={ACTION_OPTIONS}
                onChange={(value) => changeActionType(index, value)}
              />

              <Input
                label="Título"
                value={String(action.config.title || '')}
                onChangeText={(text) => updateActionConfig(index, { title: text })}
                placeholder={
                  action.type === 'CREATE_TASK'
                    ? 'Tarefa a criar'
                    : action.type === 'ADD_ACTIVITY_LOG'
                      ? 'Registro na atividade'
                      : 'Título da notificação'
                }
              />

              {action.type === 'SEND_PUSH' && (
                <Input
                  label="Mensagem"
                  value={String(action.config.body || '')}
                  onChangeText={(text) => updateActionConfig(index, { body: text })}
                  placeholder="Ex.: Lead não respondido há 2 dias"
                  multiline
                  numberOfLines={2}
                />
              )}

              {action.type === 'CREATE_TASK' && (
                <>
                  <Input
                    label="Descrição (opcional)"
                    value={String(action.config.description || '')}
                    onChangeText={(text) => updateActionConfig(index, { description: text })}
                    placeholder="Detalhes da tarefa"
                    multiline
                    numberOfLines={2}
                  />
                  <Select
                    label="Prioridade"
                    value={String(action.config.priority ?? 2)}
                    options={PRIORITY_OPTIONS}
                    onChange={(value) => updateActionConfig(index, { priority: Number(value) })}
                  />
                  <Input
                    label="Prazo em dias (opcional)"
                    value={
                      action.config.dueOffsetDays === undefined || action.config.dueOffsetDays === null
                        ? ''
                        : String(action.config.dueOffsetDays)
                    }
                    onChangeText={(text) =>
                      updateActionConfig(index, { dueOffsetDays: text === '' ? undefined : Number(text.replace(/\D/g, '')) })
                    }
                    keyboardType="number-pad"
                    placeholder="0"
                  />
                </>
              )}

              {action.type === 'ADD_ACTIVITY_LOG' && (
                <>
                  <Input
                    label="Descrição (opcional)"
                    value={String(action.config.description || '')}
                    onChangeText={(text) => updateActionConfig(index, { description: text })}
                    placeholder="Detalhes do registro"
                    multiline
                    numberOfLines={2}
                  />
                  <Select
                    label="Tipo de atividade"
                    value={String(action.config.type || 'NOTE')}
                    options={ACTIVITY_OPTIONS}
                    onChange={(value) => updateActionConfig(index, { type: value as AutomationActivityType })}
                  />
                </>
              )}
            </View>
          ))}

          {actions.length < 10 && (
            <Button
              title="➕ Adicionar ação"
              onPress={() => setActions((current) => [...current, defaultAction()])}
              variant="secondary"
              size="sm"
            />
          )}
        </Card>

        <Text style={styles.hint}>
          Nesta fase as automações não mexem em valores, saldos ou histórico financeiro — apenas em
          tarefas, atividades e notificações.
        </Text>

        <Button
          title={saving ? 'Salvando...' : 'Salvar automação'}
          onPress={save}
          loading={saving}
          style={{ marginTop: SPACING.md }}
        />
      </ScrollView>
    </View>
  )
}

function WeekdayPicker({ values, onChange }: { values: number[]; onChange: (values: number[]) => void }) {
  return (
    <View style={{ marginBottom: SPACING.md }}>
      <Text style={styles.fieldLabel}>Dias</Text>
      <View style={styles.weekdayRow}>
        {WEEKDAY_LABELS.map((label, day) => {
          const selected = values.includes(day)
          return (
            <TouchableOpacity
              key={label}
              onPress={() => onChange(toggleWeekday(values, day))}
              style={[styles.weekdayChip, selected && styles.weekdayChipSelected]}
            >
              <Text style={[styles.weekdayText, selected && { color: COLORS.text }]}>{label}</Text>
            </TouchableOpacity>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.lg,
    paddingTop: SPACING.xl + 8,
  },
  title: { fontSize: FONT_SIZE.lg, fontWeight: '800', color: COLORS.text },
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
    paddingHorizontal: SPACING.xs,
  },
  hint: { color: COLORS.textMuted, fontSize: FONT_SIZE.xs, lineHeight: 17, marginBottom: SPACING.md },
  fieldLabel: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    marginBottom: 6,
    fontWeight: '600',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
  },
  switchLabel: { color: COLORS.text, fontSize: FONT_SIZE.md },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  itemBox: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    backgroundColor: COLORS.surfaceLight,
  },
  itemTitle: { color: COLORS.text, fontSize: FONT_SIZE.md, fontWeight: '700' },
  weekdayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  weekdayChip: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  weekdayChipSelected: { backgroundColor: COLORS.primary + '33', borderColor: COLORS.primary },
  weekdayText: { color: COLORS.textMuted, fontSize: FONT_SIZE.xs, fontWeight: '700' },
})
