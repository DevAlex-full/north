import React, { useCallback, useState } from 'react'
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { automationService } from '../services/automation.service'
import type { AutomationExecution } from '../types/automation.types'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { Select } from '../components/ui/Select'
import { COLORS, SPACING, FONT_SIZE, RADIUS } from '../constants/theme'
import { formatDateShort, formatTime } from '../utils/date'

const STATUS_OPTIONS = [
  { label: 'Todos os status', value: '' },
  { label: 'Sucesso', value: 'SUCCESS' },
  { label: 'Falhou', value: 'FAILED' },
  { label: 'Pendente', value: 'PENDING' },
  { label: 'Em execução', value: 'RUNNING' },
  { label: 'Ignorada', value: 'SKIPPED' },
  { label: 'Cancelada', value: 'CANCELLED' },
]

const STATUS_LABELS: Record<string, string> = {
  SUCCESS: 'Sucesso',
  FAILED: 'Falhou',
  PENDING: 'Pendente',
  RUNNING: 'Em execução',
  SKIPPED: 'Ignorada',
  CANCELLED: 'Cancelada',
}

function statusColor(status: string): string {
  if (status === 'SUCCESS') return COLORS.success
  if (status === 'FAILED' || status === 'CANCELLED') return COLORS.danger
  if (status === 'RUNNING' || status === 'PENDING') return COLORS.warning
  return COLORS.textMuted
}

function dateTime(value?: string | null): string {
  if (!value) return '-'
  return `${formatDateShort(value)} ${formatTime(value)}`
}

export default function AutomacoesHistoricoScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ automationId?: string }>()
  const automationId = typeof params.automationId === 'string' ? params.automationId : undefined

  const [executions, setExecutions] = useState<AutomationExecution[]>([])
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(false)

  const load = useCallback(
    async (pageToLoad = 1, append = false) => {
      if (!append) setLoading(true)
      setError(false)
      try {
        const result = await automationService.listExecutions({
          automationId,
          status: status || undefined,
          page: pageToLoad,
          limit: 20,
        })
        setExecutions((current) => (append ? [...current, ...(result.items || [])] : result.items || []))
        setPage(result.page || pageToLoad)
        setTotal(result.total || 0)
      } catch {
        setError(true)
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [automationId, status],
  )

  useFocusEffect(
    useCallback(() => {
      load(1, false)
    }, [load]),
  )

  const hasMore = executions.length < total

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={{ color: COLORS.primary, fontSize: FONT_SIZE.lg }}>‹</Text>
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={styles.title}>🕘 Histórico</Text>
          <Text style={styles.subtitle}>
            {automationId ? 'Execuções desta automação' : 'Todas as execuções'}
          </Text>
        </View>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        contentContainerStyle={{ padding: SPACING.md, paddingBottom: SPACING.xxl }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              load(1, false)
            }}
            tintColor={COLORS.primary}
          />
        }
      >
        <Card style={{ marginBottom: SPACING.md }}>
          <Select
            label="Filtrar por status"
            value={status}
            options={STATUS_OPTIONS}
            onChange={setStatus}
            placeholder="Todos os status"
          />
        </Card>

        {error && (
          <Text style={styles.errorText}>Não foi possível carregar. Puxe para tentar de novo.</Text>
        )}

        {!loading && !error && executions.length === 0 && (
          <EmptyState
            icon="🕘"
            title="Nenhuma execução"
            subtitle="Quando uma automação for disparada, o resultado aparecerá aqui."
          />
        )}

        {executions.map((execution) => (
          <TouchableOpacity
            key={execution.id}
            activeOpacity={0.8}
            onPress={() =>
              router.push({ pathname: '/automacao-execucao', params: { id: execution.id } } as any)
            }
          >
            <Card style={styles.executionCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.name} numberOfLines={2}>
                  {execution.automation?.name || 'Automação'}
                </Text>
                <View style={[styles.badge, { backgroundColor: statusColor(execution.status) + '22' }]}>
                  <Text style={[styles.badgeText, { color: statusColor(execution.status) }]}>
                    {STATUS_LABELS[execution.status] || execution.status}
                  </Text>
                </View>
              </View>

              <Text style={styles.meta}>Agendada: {dateTime(execution.scheduledFor)}</Text>
              <Text style={styles.meta}>
                Tentativa {execution.attempt ?? 0}
                {execution.maxAttempts ? ` de ${execution.maxAttempts}` : ''}
                {execution.actions ? ` · ${execution.actions.length} ações` : ''}
              </Text>

              {!!execution.errorMessage && (
                <Text style={styles.errorPreview} numberOfLines={2}>
                  {execution.errorMessage}
                </Text>
              )}

              <Text style={styles.link}>Ver detalhes ›</Text>
            </Card>
          </TouchableOpacity>
        ))}

        {hasMore && (
          <Button
            title={loading ? 'Carregando...' : 'Carregar mais'}
            onPress={() => load(page + 1, true)}
            variant="secondary"
            loading={loading && executions.length > 0}
          />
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
  headerText: { flex: 1, alignItems: 'center' },
  title: { fontSize: FONT_SIZE.xl, fontWeight: '800', color: COLORS.text },
  subtitle: { fontSize: FONT_SIZE.sm, color: COLORS.textMuted, marginTop: 2 },
  executionCard: { marginBottom: SPACING.md },
  rowBetween: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm },
  name: { flex: 1, color: COLORS.text, fontSize: FONT_SIZE.md, fontWeight: '700' },
  badge: { borderRadius: RADIUS.full, paddingHorizontal: SPACING.sm, paddingVertical: 3 },
  badgeText: { fontSize: FONT_SIZE.xs, fontWeight: '700' },
  meta: { color: COLORS.textMuted, fontSize: FONT_SIZE.xs, marginTop: SPACING.xs },
  errorPreview: { color: COLORS.danger, fontSize: FONT_SIZE.sm, marginTop: SPACING.sm },
  errorText: { color: COLORS.danger, fontSize: FONT_SIZE.sm, marginBottom: SPACING.md },
  link: { color: COLORS.primary, fontSize: FONT_SIZE.sm, fontWeight: '600', marginTop: SPACING.md },
})
