import { useEffect, useState } from 'react'
import { Banknote, HardHat, Pencil, Plus, UserPlus } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { VINCULOS } from '../../lib/constants'
import { money, today } from '../../lib/format'
import { ConfirmButton, EmptyState, Field, Modal, StatCard } from '../../components/ui'
import { useToast } from '../../components/Toast'
import LancamentoModal from '../../components/LancamentoModal'
import LancamentoLista from '../../components/LancamentoLista'
import { FuncionarioModal } from '../Funcionarios'
import { resumoEmpreitadas } from '../../lib/empreitada'

function CamposCombinado({ combinado, setCombinado, obs, setObs }) {
  return (
    <div className="rounded-xl bg-zinc-50 p-3">
      <Field label="Valor combinado de mão de obra (opcional)">
        <input
          className="input"
          type="number"
          step="0.01"
          min="0"
          inputMode="decimal"
          placeholder="Ex.: 200000"
          value={combinado}
          onChange={(e) => setCombinado(e.target.value)}
        />
      </Field>
      <p className="mt-1.5 text-xs text-zinc-500">
        Para empreitada: o total que ele vai receber nesta obra, pago aos poucos. O sistema mostra quanto já foi pago e quanto falta,
        e já conta o que falta no lucro previsto.
      </p>
      <Field label="Observação do combinado" className="mt-3">
        <input className="input" placeholder="Ex.: mão de obra completa até o acabamento" value={obs} onChange={(e) => setObs(e.target.value)} />
      </Field>
    </div>
  )
}

function CombinadoModal({ vinculo, onClose, onSaved }) {
  const toast = useToast()
  const [combinado, setCombinado] = useState('')
  const [obs, setObs] = useState('')

  useEffect(() => {
    if (vinculo) { setCombinado(vinculo.valor_combinado ?? ''); setObs(vinculo.obs_combinado ?? '') }
  }, [vinculo])

  async function salvar(e) {
    e.preventDefault()
    const { error } = await supabase
      .from('obra_funcionarios')
      .update({ valor_combinado: combinado === '' ? null : Number(combinado), obs_combinado: obs || null })
      .eq('obra_id', vinculo.obra_id)
      .eq('funcionario_id', vinculo.funcionario_id)
    if (error) return toast(error.message, 'erro')
    toast('Valor combinado salvo')
    onSaved()
    onClose()
  }

  return (
    <Modal
      open={!!vinculo}
      onClose={onClose}
      title={`Valor combinado — ${vinculo?.funcionarios?.nome ?? ''}`}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" form="form-combinado">Salvar</button>
        </>
      }
    >
      <form id="form-combinado" onSubmit={salvar}>
        <CamposCombinado combinado={combinado} setCombinado={setCombinado} obs={obs} setObs={setObs} />
        <p className="mt-3 text-xs text-zinc-500">Deixe o valor em branco para tirar o combinado (os pagamentos continuam registrados).</p>
      </form>
    </Modal>
  )
}

function VincularModal({ open, onClose, obraId, jaVinculados, onSaved }) {
  const toast = useToast()
  const [todos, setTodos] = useState([])
  const [funcId, setFuncId] = useState('')
  const [funcao, setFuncao] = useState('')
  const [combinado, setCombinado] = useState('')
  const [obs, setObs] = useState('')
  const [novo, setNovo] = useState(false)

  const carregar = () =>
    supabase.from('funcionarios').select('*').order('nome').then(({ data }) => setTodos(data ?? []))

  useEffect(() => {
    if (open) { carregar(); setFuncId(''); setFuncao(''); setCombinado(''); setObs('') }
  }, [open])

  const disponiveis = todos.filter((f) => !jaVinculados.includes(f.id))

  async function vincular(e) {
    e.preventDefault()
    const { error } = await supabase.from('obra_funcionarios').insert({
      obra_id: obraId, funcionario_id: funcId, funcao_na_obra: funcao || null, data_inicio: today(),
      valor_combinado: combinado === '' ? null : Number(combinado), obs_combinado: obs || null,
    })
    if (error) return toast(error.message, 'erro')
    // se estava inativo, volta a ficar ativo ao entrar numa obra
    if (todos.find((f) => f.id === funcId)?.ativo === false) {
      await supabase.from('funcionarios').update({ ativo: true }).eq('id', funcId)
    }
    toast('Funcionário vinculado à obra')
    onSaved()
    onClose()
  }

  return (
    <>
      <Modal
        open={open && !novo}
        onClose={onClose}
        title="Vincular funcionário à obra"
        footer={
          <>
            <button className="btn-ghost" onClick={onClose}>Cancelar</button>
            <button className="btn-primary" form="form-vinc" disabled={!funcId}>Vincular</button>
          </>
        }
      >
        <form id="form-vinc" onSubmit={vincular} className="space-y-4">
          <Field label="Funcionário">
            <div className="flex gap-2">
              <select className="input" required value={funcId} onChange={(e) => setFuncId(e.target.value)}>
                <option value="">Selecione…</option>
                {disponiveis.map((f) => <option key={f.id} value={f.id}>{f.nome}{f.funcao ? ` — ${f.funcao}` : ''}{f.ativo ? '' : ' (inativo)'}</option>)}
              </select>
              <button type="button" className="btn-outline !px-3" title="Cadastrar novo" onClick={() => setNovo(true)}>
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </Field>
          <Field label="Função nesta obra (opcional)">
            <input className="input" value={funcao} onChange={(e) => setFuncao(e.target.value)} />
          </Field>
          <CamposCombinado combinado={combinado} setCombinado={setCombinado} obs={obs} setObs={setObs} />
        </form>
      </Modal>
      <FuncionarioModal
        open={open && novo}
        onClose={() => setNovo(false)}
        onSaved={(f) => { carregar(); setFuncId(f.id) }}
      />
    </>
  )
}

export default function EquipeTab({ obra, equipe, lancamentos, recarregar }) {
  const toast = useToast()
  const [vincular, setVincular] = useState(false)
  const [pagamento, setPagamento] = useState({ open: false })
  const [editCombinado, setEditCombinado] = useState(null)
  const empreitadas = resumoEmpreitadas(equipe, lancamentos)

  const pagamentos = lancamentos.filter((l) => l.categoria === 'mao_de_obra')
  const pagoPor = (id) => pagamentos.filter((l) => l.funcionarios?.id === id && l.status === 'pago').reduce((s, l) => s + Number(l.valor), 0)
  const totalPago = pagamentos.filter((l) => l.status === 'pago').reduce((s, l) => s + Number(l.valor), 0)
  const totalPendente = pagamentos.filter((l) => l.status === 'pendente').reduce((s, l) => s + Number(l.valor), 0)

  async function desvincular(funcId) {
    const { error } = await supabase.from('obra_funcionarios').delete().eq('obra_id', obra.id).eq('funcionario_id', funcId)
    if (error) return toast(error.message, 'erro')
    toast('Removido da obra (os pagamentos continuam registrados)')
    recarregar()
  }

  async function excluirPagamento(l) {
    const { error } = await supabase.from('lancamentos').delete().eq('id', l.id)
    if (error) return toast(error.message, 'erro')
    toast('Pagamento excluído')
    recarregar()
  }

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Funcionários na obra" value={equipe.length} />
        <StatCard label="Pago em mão de obra" value={money(totalPago)} tone="red" />
        <StatCard label="Lançado a pagar" value={money(totalPendente)} tone="amber" />
        <StatCard
          label="Falta das empreitadas"
          value={empreitadas.itens.length ? money(empreitadas.saldoTotal) : '—'}
          hint={empreitadas.itens.length ? 'Combinado ainda não lançado' : 'Nenhum valor combinado'}
          tone="amber"
        />
        <div className="col-span-2 flex flex-col gap-2 sm:flex-row lg:col-span-1 lg:flex-col lg:justify-center">
          <button className="btn-brand" onClick={() => setPagamento({ open: true, preset: { tipo: 'saida', categoria: 'mao_de_obra' } })} disabled={!equipe.length}>
            <Banknote className="h-4 w-4" /> Registrar pagamento
          </button>
          <button className="btn-outline" onClick={() => setVincular(true)}>
            <UserPlus className="h-4 w-4" /> Vincular funcionário
          </button>
        </div>
      </div>

      {equipe.length === 0 ? (
        <EmptyState icon={HardHat} title="Nenhum funcionário nesta obra" text="Vincule os funcionários que trabalham aqui para registrar os pagamentos, que saem do valor da obra." />
      ) : (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {equipe.map((vinculo) => {
            const { funcionarios: f, funcao_na_obra } = vinculo
            if (!f) return null
            const emp = empreitadas.porFuncionario[f.id]
            return (
            <div key={f.id} className="card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-bold">{f.nome}</p>
                  <p className="text-xs text-zinc-500">{[funcao_na_obra || f.funcao, VINCULOS[f.tipo_vinculo]].filter(Boolean).join(' · ')}</p>
                  {f.chave_pix && <p className="mt-1 truncate text-xs text-zinc-500">PIX: {f.chave_pix}</p>}
                </div>
                <ConfirmButton className="btn-ghost !px-2 !py-1 text-xs text-zinc-400" confirmText="Remover?" onConfirm={() => desvincular(f.id)}>
                  Remover
                </ConfirmButton>
              </div>
              {emp && (
                <div className="mt-3 rounded-xl bg-zinc-50 p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-semibold uppercase text-zinc-500">Empreitada combinada</p>
                    <button className="btn-ghost !p-1" title="Editar valor combinado" onClick={() => setEditCombinado(vinculo)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-lg font-extrabold">{money(emp.combinado)}</p>
                  {vinculo.obs_combinado && <p className="text-xs text-zinc-500">{vinculo.obs_combinado}</p>}
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-200">
                    <div className="h-full rounded-full bg-ink" style={{ width: `${emp.combinado ? Math.min(100, (emp.pago / emp.combinado) * 100) : 0}%` }} />
                  </div>
                  <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs">
                    <span>Pago <b>{money(emp.pago)}</b></span>
                    {emp.pendente > 0 && <span className="text-amber-700">A pagar <b>{money(emp.pendente)}</b></span>}
                    <span>Falta <b>{money(emp.saldo)}</b></span>
                  </div>
                  {emp.pago + emp.pendente > emp.combinado && (
                    <p className="mt-1 text-xs font-semibold text-red-600">Pagamentos passaram do combinado em {money(emp.pago + emp.pendente - emp.combinado)}</p>
                  )}
                </div>
              )}
              <div className="mt-3 flex items-end justify-between border-t border-zinc-100 pt-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-zinc-400">Recebeu nesta obra</p>
                  <p className="font-extrabold">{money(pagoPor(f.id))}</p>
                  {!emp && (
                    <button className="mt-0.5 text-xs font-semibold text-zinc-500 underline hover:text-ink" onClick={() => setEditCombinado(vinculo)}>
                      Definir valor combinado
                    </button>
                  )}
                </div>
                <button
                  className="btn-primary !px-3 !py-1.5 text-xs"
                  onClick={() =>
                    setPagamento({
                      open: true,
                      preset: { tipo: 'saida', categoria: 'mao_de_obra', funcionario_id: f.id, valor: emp ? '' : f.valor_diaria ?? '' },
                    })
                  }
                >
                  <Banknote className="h-3.5 w-3.5" /> Pagar
                </button>
              </div>
            </div>
            )
          })}
        </div>
      )}

      {pagamentos.length > 0 && (
        <>
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-zinc-500">Pagamentos de funcionários</h3>
          <LancamentoLista itens={pagamentos} onEditar={(l) => setPagamento({ open: true, lancamento: l })} onExcluir={excluirPagamento} />
        </>
      )}

      <CombinadoModal vinculo={editCombinado} onClose={() => setEditCombinado(null)} onSaved={recarregar} />
      <VincularModal
        open={vincular}
        onClose={() => setVincular(false)}
        obraId={obra.id}
        jaVinculados={equipe.map((e) => e.funcionario_id)}
        onSaved={recarregar}
      />
      <LancamentoModal
        open={pagamento.open}
        onClose={() => setPagamento({ open: false })}
        obraId={obra.id}
        lancamento={pagamento.lancamento}
        preset={pagamento.preset}
        equipe={equipe}
        onSaved={recarregar}
      />
    </>
  )
}
