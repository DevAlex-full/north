import React, { useCallback, useState } from 'react'
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { automationService } from '../services/automation.service'
import type { AutomationExecution } from '../types/automation.types'
import { actionDisplayStatus, pushDeliveryHint } from '../utils/automation-display'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { COLORS, SPACING, FONT_SIZE, RADIUS } from '../constants/theme'
import { formatDateShort, formatTime } from '../utils/date'

const STATUS_LABELS: Record<string, string> = {
  SUCCESS: 'Sucesso',
  FAILED: 'Falhou',
  PENDING: 'Pendente',
  RUNNING: 'Em execução',
  SKIPPED: 'Ignorada',
  CANCELLED: 'Cancelada',
  SENDING: 'Enviando',
  SENT: 'Enviada à Expo',
  DELIVERED: 'Entregue',
  AMBIGUOUS: 'Resultado incerto',
}

const ACTION_LABELS: Record<string, string> = {
  CREATE_TASK: 'Criar tarefa',
  ADD_ACTIVITY_LOG: 'Registrar atividade',
  SEND_PUSH: 'Enviar notificação push',
}

function statusColor(status: string): string {
  if (status === 'SUCCESS' || status === 'DELIVERED') return COLORS.success
  if (status === 'FAILED' || status === 'CANCELLED' || status === 'AMBIGUOUS') return COLORS.danger
  if (status === 'RUNNING' || status === 'PENDING' || status === 'SENDING' || status === 'SENT') {
    return COLORS.warning
  }
  return COLORS.textMuted
}

function dateTime(value?: string | null): string {
  if (!value) return '-'
  return `${formatDateShort(value)} ${formatTime(value)}`
}

function actionResult(result: unknown): string | null {
  if (result === undefined || result === null) return null
  if (typeof result === 'string') return result
  try {
    return JSON.stringify(result, null, 2)
  } catch {
    return String(result)
  }
}

export default function AutomacaoExecucaoScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ id?: string }>()
  const executionId = typeof params.id === 'string' ? params.id : undefined

  const [execution, setExecution] = useState<AutomationExecution | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [replaying, setReplaying] = useState(false)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    if (!executionId) {
      setError(true)
      setLoading(false)
      return
    }
    setError(false)
    try {
      setExecution(await automationService.getExecution(executionId))
    } catch {
      setError(true)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [executionId])

  useFocusEffect(
    useCallback(() => {
      load()
    }, [load]),
  )

  const replay = async () => {
    if (!executionId) return
    setReplaying(true)
    try {
      const created = await automationService.replayExecution(executionId)
      router.replace({ pathname: '/automacao-execucao', params: { id: created.id } } as any)
    } catch (error: any) {
      Alert.alert('Não foi possível reexecutar', error?.response?.data?.message || 'Tente novamente.')
    } finally {
      setReplaying(false)
    }
  }

  const canReplay = !!execution && execution.status !== 'PENDING' && execution.status !== 'RUNNING'

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={{ color: COLORS.primary, fontSize: FONT_SIZE.lg }}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Detalhe da execução</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        contentContainerStyle={{ padding: SPACING.md, paddingBottom: SPACING.xxl }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              load()
            }}
            tintColor={COLORS.primary}
          />
        }
      >
        {loading && <Text style={styles.muted}>Carregando execução...</Text>}
        {!loading && error && (
          <Text style={styles.errorText}>Não foi possível carregar esta execução.</Text>
        )}

        {execution && (
          <>
            <Card style={{ marginBottom: SPACING.md }}>
              <View style={styles.rowBetween}>
                <Text style={styles.name}>{execution.automation?.name || 'Automação'}</Text>
                <View style={[styles.badge, { backgroundColor: statusColor(execution.status) + '22' }]}>
                  <Text style={[styles.badgeText, { color: statusColor(execution.status) }]}>
                    {STATUS_LABELS[execution.status] || execution.status}
                  </Text>
                </View>
              </View>

              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Agendada para</Text>
                <Text style={styles.detailValue}>{dateTime(execution.scheduledFor)}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Iniciada em</Text>
                <Text style={styles.detailValue}>{dateTime(execution.startedAt)}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Finalizada em</Text>
                <Text style={styles.detailValue}>{dateTime(execution.finishedAt)}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Tentativa</Text>
                <Text style={styles.detailValue}>
                  {execution.attempt ?? 0}
                  {execution.maxAttempts ? ` / ${execution.maxAttempts}` : ''}
                </Text>
              </View>
              {execution.durationMs !== undefined && execution.durationMs !== null && (
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Duração</Text>
                  <Text style={styles.detailValue}>{execution.durationMs} ms</Text>
                </View>
              )}

              {!!execution.errorMessage && (
                <View style={styles.errorBox}>
                  {!!execution.errorCode && <Text style={styles.errorCode}>{execution.errorCode}</Text>}
                  <Text style={styles.errorMessage}>{execution.errorMessage}</Text>
                </View>
              )}
            </Card>

            <Text style={styles.sectionLabel}>Ações</Text>
            {(execution.actions || []).length === 0 ? (
              <Card>
                <Text style={styles.muted}>Nenhuma ação registrada nesta execução.</Text>
              </Card>
            ) : (
              execution.actions?.map((action, index) => {
                const result = actionResult(action.result)
                // Para push, o que interessa é o status do EFEITO (aceito,
                // entregue, incerto), não o da ação.
                const displayStatus = actionDisplayStatus(action)
                return (
                  <Card key={action.id || `${action.type}-${index}`} style={styles.actionCard}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.actionName}>
                        {index + 1}. {ACTION_LABELS[action.type] || action.type}
                      </Text>
                      <Text style={[styles.actionStatus, { color: statusColor(displayStatus) }]}>
                        {STATUS_LABELS[displayStatus] || displayStatus}
                      </Text>
                    </View>
                    <Text style={styles.meta}>
                      {dateTime(action.startedAt)} → {dateTime(action.finishedAt)}
                    </Text>
                    {!!action.errorMessage && <Text style={styles.actionError}>{action.errorMessage}</Text>}
                    {!!result && (
                      <View style={styles.resultBox}>
                        <Text style={styles.resultLabel}>Resultado</Text>
                        <Text style={styles.resultText}>{result}</Text>
                      </View>
                    )}
                  </Card>
                )
              })
            )}

            {canReplay && (
              <>
                <Button
                  title={replaying ? 'Reexecutando...' : '↻ Reexecutar ações pendentes'}
                  onPress={replay}
                  loading={replaying}
                  variant="secondary"
                  style={{ marginTop: SPACING.md }}
                />
                <Text style={styles.replayHint}>
                  O replay usa a definição original. Ações já concluídas não são repetidas; uma nova
                  execução será aberta com o resultado.
                </Text>
              </>
            )}

            {pushDeliveryHint(execution.actions) && (
              <Text style={styles.replayHint}>{pushDeliveryHint(execution.actions)}</Text>
            )}
          </>
        )}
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
  title: { fontSize: FONT_SIZE.lg, fontWeight: '800', color: COLORS.text },
  rowBetween: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm },
  name: { flex: 1, color: COLORS.text, fontSize: FONT_SIZE.lg, fontWeight: '700' },
  badge: { borderRadius: RADIUS.full, paddingHorizontal: SPACING.sm, paddingVertical: 3 },
  badgeText: { fontSize: FONT_SIZE.xs, fontWeight: '700' },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.md,
    marginTop: SPACING.sm,
  },
  detailLabel: { color: COLORS.textMuted, fontSize: FONT_SIZE.sm },
  detailValue: { color: COLORS.text, fontSize: FONT_SIZE.sm, textAlign: 'right', flex: 1 },
  errorBox: {
    marginTop: SPACING.md,
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.danger + '18',
  },
  errorCode: { color: COLORS.danger, fontSize: FONT_SIZE.xs, fontWeight: '700', marginBottom: 3 },
  errorMessage: { color: COLORS.danger, fontSize: FONT_SIZE.sm },
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: SPACING.sm,
  },
  actionCard: { marginBottom: SPACING.sm },
  actionName: { flex: 1, color: COLORS.text, fontSize: FONT_SIZE.md, fontWeight: '700' },
  actionStatus: { fontSize: FONT_SIZE.xs, fontWeight: '700' },
  meta: { color: COLORS.textMuted, fontSize: FONT_SIZE.xs, marginTop: SPACING.xs },
  actionError: { color: COLORS.danger, fontSize: FONT_SIZE.sm, marginTop: SPACING.sm },
  resultBox: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    padding: SPACING.sm,
    marginTop: SPACING.sm,
  },
  resultLabel: { color: COLORS.textMuted, fontSize: FONT_SIZE.xs, marginBottom: SPACING.xs },
  resultText: { color: COLORS.textSecondary, fontSize: FONT_SIZE.xs, fontFamily: 'monospace' },
  replayHint: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
    lineHeight: 17,
    textAlign: 'center',
    marginTop: SPACING.sm,
  },
  muted: { color: COLORS.textMuted, fontSize: FONT_SIZE.sm },
  errorText: { color: COLORS.danger, fontSize: FONT_SIZE.sm },
})
