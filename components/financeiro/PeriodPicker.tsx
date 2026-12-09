import React, { useEffect, useState } from 'react'
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native'
import { Modal } from '../ui/Modal'
import { COLORS, SPACING, FONT_SIZE, RADIUS } from '../../constants/theme'
import { getDayOfWeekSP, getWeekDatesSP } from '../../utils/date'

type Period = 'day' | 'week' | 'month'

interface PeriodPickerProps {
  visible: boolean
  mode: Period
  /** Data civil "YYYY-MM-DD" de referência do período atualmente exibido. */
  anchor: string
  onClose: () => void
  /** Devolve a data civil escolhida (no modo Mês, sempre o dia 01 do mês). */
  onSelect: (dayString: string) => void
}

export const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]
const WEEKDAY_LABELS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/**
 * Seletor de período da área de Finanças (Resumo), no estilo dos apps de
 * corrida: calendário para escolher um dia específico (ou qualquer dia da
 * semana desejada) e grade de meses com navegação de ano para o modo Mês.
 * Navega por todo o histórico — não há limite no mês atual.
 *
 * Trabalha apenas com datas civis "YYYY-MM-DD"; a conversão para instantes
 * em America/Sao_Paulo fica no backend (`utils/date-sp.ts`).
 */
export function PeriodPicker({ visible, mode, anchor, onClose, onSelect }: PeriodPickerProps) {
  const [anchorYear, anchorMonth] = anchor.split('-').map(Number)
  const [viewYear, setViewYear] = useState(anchorYear)
  const [viewMonth, setViewMonth] = useState(anchorMonth) // 1-12

  useEffect(() => {
    if (visible) {
      setViewYear(anchorYear)
      setViewMonth(anchorMonth)
    }
  }, [visible, anchorYear, anchorMonth])

  const shiftMonth = (delta: number) => {
    const total = viewYear * 12 + (viewMonth - 1) + delta
    setViewYear(Math.floor(total / 12))
    setViewMonth(((total % 12) + 12) % 12 + 1)
  }

  const selectMonth = (month: number) => {
    onSelect(`${viewYear}-${pad(month)}-01`)
    onClose()
  }

  const selectDay = (day: number) => {
    onSelect(`${viewYear}-${pad(viewMonth)}-${pad(day)}`)
    onClose()
  }

  const firstDayOffset = getDayOfWeekSP(`${viewYear}-${pad(viewMonth)}-01`)
  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate()
  const cells: Array<number | null> = [
    ...Array.from({ length: firstDayOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]
  const selectedWeek = mode === 'week' ? getWeekDatesSP(anchor) : null

  const isSelectedDay = (day: number) => {
    const dayString = `${viewYear}-${pad(viewMonth)}-${pad(day)}`
    if (mode === 'day') return dayString === anchor
    if (selectedWeek) return selectedWeek.includes(dayString)
    return false
  }

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={mode === 'month' ? '📅 Selecionar mês' : mode === 'week' ? '📅 Selecionar semana' : '📅 Selecionar dia'}
    >
      <View style={styles.navRow}>
        <TouchableOpacity onPress={() => setViewYear(viewYear - 1)} style={styles.navButton}>
          <Text style={styles.navButtonText}>«</Text>
        </TouchableOpacity>
        {mode !== 'month' && (
          <TouchableOpacity onPress={() => shiftMonth(-1)} style={styles.navButton}>
            <Text style={styles.navButtonText}>‹</Text>
          </TouchableOpacity>
        )}
        <Text style={styles.navLabel}>
          {mode === 'month' ? String(viewYear) : `${MONTH_NAMES[viewMonth - 1]} de ${viewYear}`}
        </Text>
        {mode !== 'month' && (
          <TouchableOpacity onPress={() => shiftMonth(1)} style={styles.navButton}>
            <Text style={styles.navButtonText}>›</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={() => setViewYear(viewYear + 1)} style={styles.navButton}>
          <Text style={styles.navButtonText}>»</Text>
        </TouchableOpacity>
      </View>

      {mode === 'month' ? (
        <View style={styles.monthGrid}>
          {MONTH_NAMES.map((name, index) => {
            const month = index + 1
            const selected = viewYear === anchorYear && month === anchorMonth
            return (
              <TouchableOpacity
                key={name}
                onPress={() => selectMonth(month)}
                style={[styles.monthCell, selected && styles.cellSelected]}
              >
                <Text style={[styles.cellText, selected && styles.cellTextSelected]}>
                  {name.slice(0, 3)}
                </Text>
              </TouchableOpacity>
            )
          })}
        </View>
      ) : (
        <View>
          <View style={styles.weekRow}>
            {WEEKDAY_LABELS.map((label, index) => (
              <Text key={`${label}-${index}`} style={styles.weekdayText}>{label}</Text>
            ))}
          </View>
          <View style={styles.dayGrid}>
            {cells.map((day, index) => (
              <View key={`cell-${index}`} style={styles.dayCellWrapper}>
                {day === null ? null : (
                  <TouchableOpacity
                    onPress={() => selectDay(day)}
                    style={[styles.dayCell, isSelectedDay(day) && styles.cellSelected]}
                  >
                    <Text style={[styles.cellText, isSelectedDay(day) && styles.cellTextSelected]}>
                      {day}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>
          {mode === 'week' && (
            <Text style={styles.hint}>Toque em qualquer dia para ver a semana correspondente.</Text>
          )}
        </View>
      )}
    </Modal>
  )
}

const styles = StyleSheet.create({
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING.md },
  navButton: { paddingHorizontal: SPACING.sm, paddingVertical: SPACING.xs },
  navButtonText: { color: COLORS.primary, fontSize: FONT_SIZE.xl, fontWeight: '800' },
  navLabel: { color: COLORS.text, fontSize: FONT_SIZE.md, fontWeight: '700', flex: 1, textAlign: 'center' },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  monthCell: {
    width: '33.33%', paddingVertical: SPACING.md, alignItems: 'center',
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: 'transparent',
  },
  weekRow: { flexDirection: 'row', marginBottom: SPACING.xs },
  weekdayText: { width: '14.28%', textAlign: 'center', color: COLORS.textMuted, fontSize: FONT_SIZE.xs, fontWeight: '700' },
  dayGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCellWrapper: { width: '14.28%', alignItems: 'center', paddingVertical: 2 },
  dayCell: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  cellSelected: { backgroundColor: COLORS.primary + '33', borderColor: COLORS.primary, borderWidth: 1 },
  cellText: { color: COLORS.text, fontSize: FONT_SIZE.sm, fontWeight: '600' },
  cellTextSelected: { color: COLORS.primary, fontWeight: '800' },
  hint: { color: COLORS.textMuted, fontSize: FONT_SIZE.xs, textAlign: 'center', marginTop: SPACING.sm },
})
