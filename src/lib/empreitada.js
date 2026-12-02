/**
 * Empreitadas: valor combinado de mão de obra com um funcionário numa obra
 * (ex.: "Seu Jorge vai receber R$ 200 mil"), pago aos poucos.
 *
 * Para cada funcionário com valor combinado:
 *   pago     = pagamentos já feitos (status pago)
 *   pendente = pagamentos lançados como "a pagar"
 *   saldo    = combinado − (pago + pendente)  → o que ainda nem foi lançado
 */
export function resumoEmpreitadas(equipe, lancamentos) {
  const itens = equipe
    .filter((e) => e.valor_combinado != null && e.funcionarios)
    .map((e) => {
      const deste = lancamentos.filter((l) => l.tipo === 'saida' && l.funcionarios?.id === e.funcionario_id)
      const pago = deste.filter((l) => l.status === 'pago').reduce((s, l) => s + Number(l.valor), 0)
      const pendente = deste.filter((l) => l.status === 'pendente').reduce((s, l) => s + Number(l.valor), 0)
      const combinado = Number(e.valor_combinado)
      return { funcionarioId: e.funcionario_id, nome: e.funcionarios.nome, combinado, pago, pendente, saldo: Math.max(0, combinado - pago - pendente) }
    })
  return { itens, saldoTotal: itens.reduce((s, i) => s + i.saldo, 0), porFuncionario: Object.fromEntries(itens.map((i) => [i.funcionarioId, i])) }
}

/** Custo total previsto da obra: saídas pagas + a pagar + o que falta das empreitadas */
export function custoPrevisto(lancamentos, equipe) {
  const saidas = lancamentos.filter((l) => l.tipo === 'saida').reduce((s, l) => s + Number(l.valor), 0)
  return saidas + resumoEmpreitadas(equipe, lancamentos).saldoTotal
}
