import React, { useCallback, useState } from 'react'
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  RefreshControl,
  Alert,
} from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { automationService } from '../services/automation.service'
import type { Automation, AutomationTrigger } from '../types/automation.types'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { COLORS, SPACING, FONT_SIZE } from '../constants/theme'
import { formatDate, formatTime } from '../utils/date'

function triggerLabel(trigger?: AutomationTrigger): string {
  if (!trigger) return 'Sem gatilho'
  const config: any = trigger.config || {}
  if (trigger.type === 'EVENT') {
    return config.event === 'TASK_COMPLETED'
      ? '⚡ Ao concluir uma tarefa'
      : config.event === 'LEAD_CREATED'
        ? '⚡ Ao criar um lead'
        : '⚡ Evento'
  }
  if (trigger.type === 'INTERVAL') {
    const unit = config.unit === 'MINUTES' ? 'min' : config.unit === 'HOURS' ? 'h' : 'd'
    return `🔁 A cada ${config.every ?? '?'} ${unit}`
  }
  if (config.kind === 'WEEKLY') return `📅 Semanal às ${config.time ?? ''}`
  if (config.kind === 'MONTHLY') return `📅 Mensal, dia ${config.day ?? '?'} às ${config.time ?? ''}`
  return `📅 Diariamente às ${config.time ?? ''}`
}

export default function AutomacoesScreen() {
  const router = useRouter()
  const [automations, setAutomations] = useState<Automation[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    try {
      setError(false)
      const result = await automationService.list(1, 50)
      setAutomations(result.items || [])
    } catch {
      setError(true)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useFocusEffect(useCallback(() => { load() }, [load]))

  const toggle = async (automation: Automation, value: boolean) => {
    setAutomations((current) =>
      current.map((item) => (item.id === automation.id ? { ...item, isActive: value } : item)),
    )
    try {
      await automationService.toggle(automation.id, value)
    } catch {
      Alert.alert('Erro', 'Não foi possível alterar o estado da automação.')
      load()
    }
  }

  const remove = (automation: Automation) => {
    Alert.alert('Excluir automação', `Excluir "${automation.name}"? O histórico é apagado junto.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await automationService.remove(automation.id)
            setAutomations((current) => current.filter((item) => item.id !== automation.id))
          } catch {
            Alert.alert('Erro', 'Não foi possível excluir a automação.')
          }
        },
      },
    ])
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={{ color: COLORS.primary, fontSize: FONT_SIZE.lg }}>‹</Text>
        </TouchableOpacity>
        <View>
          <Text style={styles.title}>🤖 Automações</Text>
          <Text style={styles.subtitle}>
            {automations.length} automaç{automations.length === 1 ? 'ão' : 'ões'}
          </Text>
        </View>
        <TouchableOpacity onPress={() => router.push('/automacoes-historico' as any)}>
          <Text style={{ color: COLORS.primary, fontSize: FONT_SIZE.lg }}>🕘</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: SPACING.md, paddingBottom: SPACING.xxl }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); load() }}
            tintColor={COLORS.primary}
          />
        }
      >
        <Button
          title="➕ Nova automação"
          onPress={() => router.push('/automacao-editor' as any)}
          style={{ marginBottom: SPACING.md }}
        />

        <Text style={styles.hint}>
          As automações rodam no servidor mesmo com o app fechado. Em plano gratuito, o disparo
          pode levar alguns minutos — não é um relógio de precisão.
        </Text>

        {loading ? null : automations.length === 0 && !error ? (
          <EmptyState
            icon="🤖"
            title="Nenhuma automação ainda"
            subtitle="Crie uma regra: quando algo acontecer, o North executa ações por você."
          />
        ) : null}

        {error && (
          <Text style={styles.errorText}>Não foi possível carregar. Puxe para tentar de novo.</Text>
        )}

        {automations.map((automation) => {
          const nextRun = automation.schedules?.find((schedule) => schedule.isActive && schedule.nextRunAt)
          return (
            <Card key={automation.id} style={{ marginBottom: SPACING.md }}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() =>
                  router.push({ pathname: '/automacao-editor', params: { id: automation.id } } as any)
                }
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.name, !automation.isActive && { color: COLORS.textMuted }]}>
                    {automation.name}
                  </Text>
                  <Switch
                    value={automation.isActive}
                    onValueChange={(value) => toggle(automation, value)}
                    trackColor={{ false: COLORS.surfaceLight, true: COLORS.primary + '88' }}
                    thumbColor={automation.isActive ? COLORS.primary : COLORS.textMuted}
                  />
                </View>

                {!!automation.description && (
                  <Text style={styles.description}>{automation.description}</Text>
                )}

                <Text style={styles.trigger}>{triggerLabel(automation.triggers[0])}</Text>

                <View style={styles.footerRow}>
                  <Text style={styles.meta}>
                    {automation.actions.length} aç{automation.actions.length === 1 ? 'ão' : 'ões'}
                    {nextRun?.nextRunAt
                      ? `  ·  próxima: ${formatDate(nextRun.nextRunAt)} ${formatTime(nextRun.nextRunAt)}`
                      : ''}
                  </Text>
                  <Text style={[styles.status, { color: automation.isActive ? COLORS.success : COLORS.textMuted }]}>
                    {automation.isActive ? 'Ativa' : 'Pausada'}
                  </Text>
                </View>
              </TouchableOpacity>

              <View style={styles.actionsRow}>
                <TouchableOpacity
                  onPress={() => router.push({ pathname: '/automacoes-historico', params: { automationId: automation.id } } as any)}
                >
                  <Text style={styles.link}>Histórico</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => remove(automation)}>
                  <Text style={[styles.link, { color: COLORS.danger }]}>Excluir</Text>
                </TouchableOpacity>
              </View>
            </Card>
          )
        })}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.lg,
    paddingTop: SPACING.xl + 8,
  },
  title: { fontSize: FONT_SIZE.xl, fontWeight: '800', color: COLORS.text },
  subtitle: { fontSize: FONT_SIZE.sm, color: COLORS.textMuted, marginTop: 2 },
  hint: { color: COLORS.textMuted, fontSize: FONT_SIZE.xs, lineHeight: 17, marginBottom: SPACING.md },
  errorText: { color: COLORS.danger, fontSize: FONT_SIZE.sm, marginBottom: SPACING.md },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACING.sm },
  name: { color: COLORS.text, fontSize: FONT_SIZE.md, fontWeight: '700', flex: 1 },
  description: { color: COLORS.textSecondary, fontSize: FONT_SIZE.sm, marginTop: SPACING.xs },
  trigger: { color: COLORS.primary, fontSize: FONT_SIZE.sm, marginTop: SPACING.sm, fontWeight: '600' },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: SPACING.sm, gap: SPACING.sm },
  meta: { color: COLORS.textMuted, fontSize: FONT_SIZE.xs, flex: 1 },
  status: { fontSize: FONT_SIZE.xs, fontWeight: '700' },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
  },
  link: { color: COLORS.primary, fontSize: FONT_SIZE.sm, fontWeight: '600' },
})
