import type { AutomationExecutionAction } from '../types/automation.types'

/**
 * Fase 7.1 — revisão final: status VISUAL de uma ação de push.
 *
 * A ação da execução é gravada como SUCCESS quando a Expo ACEITA o envio.
 * Entrega de verdade (receipt "ok") vive no efeito (`pushStatus`). Exibir
 * apenas o status da ação faria o usuário ler "Sucesso" para um push que
 * nunca foi entregue — e `execution.status === 'SENT'` nunca é verdadeiro,
 * porque SENT é status do efeito, não da execução.
 */

export function actionDisplayStatus(
  action: Pick<AutomationExecutionAction, 'type' | 'status' | 'pushStatus'>,
): string {
  if (action.type === 'SEND_PUSH' && action.pushStatus) return action.pushStatus
  return action.status
}

/**
 * Texto de alerta da tela de detalhe: só aparece quando existe um push cuja
 * entrega NÃO foi confirmada (aceito pela Expo ou resultado incerto).
 * Retorna null quando não há nada a alertar.
 */
export function pushDeliveryHint(
  actions: Array<Pick<AutomationExecutionAction, 'type' | 'pushStatus'>> | undefined,
): string | null {
  const items = actions ?? []
  if (items.some((action) => action.type === 'SEND_PUSH' && action.pushStatus === 'AMBIGUOUS')) {
    return 'Resultado do push incerto: o envio foi interrompido e NÃO é reenviado automaticamente, para não duplicar a notificação.'
  }
  if (items.some((action) => action.type === 'SEND_PUSH' && action.pushStatus === 'SENT')) {
    return 'Enviada à Expo não significa entregue no aparelho. Puxe para atualizar: o status muda para "Entregue" quando o recibo chega.'
  }
  return null
}
