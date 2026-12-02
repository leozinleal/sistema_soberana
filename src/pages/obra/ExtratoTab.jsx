import { useMemo, useState } from 'react'
import { Download, FileSearch, RotateCcw } from 'lucide-react'
import { CATEGORIAS, TODAS_CATEGORIAS } from '../../lib/constants'
import { date, money } from '../../lib/format'
import { EmptyState, Field, StatCard } from '../../components/ui'
import { useToast } from '../../components/Toast'
import LancamentoLista from '../../components/LancamentoLista'
import { resumoEmpreitadas } from '../../lib/empreitada'

const filtrosVazios = { de: '', ate: '', tipo: '', categoria: '', status: '', funcionario: '', fornecedor: '', busca: '' }

export default function ExtratoTab({ obra, lancamentos, equipe }) {
  const toast = useToast()
  const [f, setF] = useState(filtrosVazios)
  const [gerando, setGerando] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  const linhas = useMemo(
    () =>
      lancamentos
        .filter((l) => {
          if (f.de && l.data < f.de) return false
          if (f.ate && l.data > f.ate) return false
          if (f.tipo && l.tipo !== f.tipo) return false
          if (f.categoria && l.categoria !== f.categoria) return false
          if (f.status && l.status !== f.status) return false
          if (f.funcionario && l.funcionarios?.id !== f.funcionario) return false
          if (f.fornecedor && l.fornecedores?.id !== f.fornecedor) return false
          if (f.busca) {
            const txt = [l.descricao, l.fornecedor, l.fornecedores?.nome, l.funcionarios?.nome, l.notas?.numero].join(' ').toLowerCase()
            if (!txt.includes(f.busca.toLowerCase())) return false
          }
          return true
        })
        .sort((a, b) => a.data.localeCompare(b.data)),
    [lancamentos, f],
  )

  // fornecedores que aparecem nos lançamentos desta obra
  const fornecedores = [...new Map(lancamentos.filter((l) => l.fornecedores).map((l) => [l.fornecedores.id, l.fornecedores.nome])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1]))

  const soma = (fn) => linhas.filter(fn).reduce((s, l) => s + Number(l.valor), 0)
  const entradas = soma((l) => l.tipo === 'entrada' && l.status === 'pago')
  const saidas = soma((l) => l.tipo === 'saida' && l.status === 'pago')

  // Resumo da obra inteira (não depende dos filtros)
  const contrato = Number(obra.valor_contrato) || 0
  const empreitadas = resumoEmpreitadas(equipe, lancamentos)
  const faltaEmpreitadas = empreitadas.saldoTotal
  // empreitada do funcionário filtrado, se ele tiver valor combinado
  const empFiltro = f.funcionario ? empreitadas.porFuncionario[f.funcionario] : null
  const custoTotal = lancamentos.filter((l) => l.tipo === 'saida').reduce((s, l) => s + Number(l.valor), 0) + faltaEmpreitadas
  const lucroPrevisto = contrato - custoTotal

  const descFiltros = () => {
    const p = []
    if (f.de || f.ate) p.push(`período ${f.de ? date(f.de) : 'início'} a ${f.ate ? date(f.ate) : 'hoje'}`)
    if (f.tipo) p.push(f.tipo === 'entrada' ? 'somente entradas' : 'somente saídas')
    if (f.categoria) p.push(TODAS_CATEGORIAS[f.categoria])
    if (f.status) p.push(f.status === 'pago' ? 'pagos' : 'pendentes')
    if (f.funcionario) p.push(`funcionário ${equipe.find((e) => e.funcionario_id === f.funcionario)?.funcionarios?.nome ?? ''}`)
    if (f.fornecedor) p.push(`fornecedor ${fornecedores.find(([id]) => id === f.fornecedor)?.[1] ?? ''}`)
    if (f.busca) p.push(`busca "${f.busca}"`)
    return p.length ? p.join(' · ') : 'todos os lançamentos'
  }

  async function baixar() {
    setGerando(true)
    try {
      const { gerarExtratoPDF } = await import('../../lib/pdf') // carrega só quando precisa
      await gerarExtratoPDF(obra, linhas, descFiltros(), { contrato, custoTotal, faltaEmpreitadas, empreitada: empFiltro })
    } catch (err) {
      toast('Erro ao gerar PDF: ' + err.message, 'erro')
    } finally {
      setGerando(false)
    }
  }

  const categorias = f.tipo ? CATEGORIAS[f.tipo] : TODAS_CATEGORIAS

  return (
    <>
      <div className="card mb-4 p-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Field label="De"><input type="date" className="input" value={f.de} onChange={set('de')} /></Field>
          <Field label="Até"><input type="date" className="input" value={f.ate} onChange={set('ate')} /></Field>
          <Field label="Tipo">
            <select className="input" value={f.tipo} onChange={(e) => setF((x) => ({ ...x, tipo: e.target.value, categoria: '' }))}>
              <option value="">Todos</option>
              <option value="entrada">Entradas</option>
              <option value="saida">Saídas</option>
            </select>
          </Field>
          <Field label="Categoria">
            <select className="input" value={f.categoria} onChange={set('categoria')}>
              <option value="">Todas</option>
              {Object.entries(categorias).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Situação">
            <select className="input" value={f.status} onChange={set('status')}>
              <option value="">Todas</option>
              <option value="pago">Pagos / recebidos</option>
              <option value="pendente">Pendentes</option>
            </select>
          </Field>
          <Field label="Funcionário">
            <select className="input" value={f.funcionario} onChange={set('funcionario')}>
              <option value="">Todos</option>
              {equipe.map(({ funcionarios: fu }) => fu && <option key={fu.id} value={fu.id}>{fu.nome}</option>)}
            </select>
          </Field>
          <Field label="Fornecedor">
            <select className="input" value={f.fornecedor} onChange={set('fornecedor')}>
              <option value="">Todos</option>
              {fornecedores.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
            </select>
          </Field>
          <Field label="Buscar">
            <input className="input" placeholder="Descrição, fornecedor…" value={f.busca} onChange={set('busca')} />
          </Field>
        </div>
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <button className="btn-ghost" onClick={() => setF(filtrosVazios)}>
            <RotateCcw className="h-4 w-4" /> Limpar filtros
          </button>
          <button className="btn-primary" onClick={baixar} disabled={!linhas.length || gerando}>
            <Download className="h-4 w-4" /> {gerando ? 'Gerando…' : 'Baixar extrato em PDF'}
          </button>
        </div>
      </div>

      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-zinc-500">Resumo da obra (todos os lançamentos)</p>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Valor original do contrato" value={contrato ? money(contrato) : 'Não informado'} />
        <StatCard label="Custo total previsto" value={money(custoTotal)} hint={faltaEmpreitadas ? `Pago + a pagar + ${money(faltaEmpreitadas)} que falta das empreitadas` : 'Pago + a pagar'} tone="red" />
        <StatCard
          label="Lucro previsto"
          value={contrato ? money(lucroPrevisto) : '—'}
          hint={contrato ? 'Contrato − custo total' : 'Informe o valor do contrato na obra'}
          tone={lucroPrevisto < 0 ? 'red' : 'green'}
        />
      </div>

      {empFiltro && (
        <>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-zinc-500">Empreitada combinada — {empFiltro.nome}</p>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Valor combinado" value={money(empFiltro.combinado)} />
            <StatCard label="Já pago" value={money(empFiltro.pago)} tone="red" />
            <StatCard label="Lançado a pagar" value={money(empFiltro.pendente)} tone="amber" />
            <StatCard label="Falta" value={money(empFiltro.saldo)} hint="Ainda não lançado" tone="amber" />
          </div>
        </>
      )}

      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-zinc-500">Lançamentos filtrados</p>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Lançamentos" value={linhas.length} />
        <StatCard label="Entradas pagas" value={money(entradas)} tone="green" />
        <StatCard label="Saídas pagas" value={money(saidas)} tone="red" />
        <StatCard label="Saldo do período" value={money(entradas - saidas)} tone={entradas - saidas < 0 ? 'red' : 'default'} />
      </div>

      {linhas.length === 0 ? (
        <EmptyState icon={FileSearch} title="Nada encontrado" text="Ajuste os filtros para ver os lançamentos." />
      ) : (
        <LancamentoLista itens={linhas} />
      )}
    </>
  )
}
