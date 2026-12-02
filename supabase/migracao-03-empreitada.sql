-- =====================================================================
--  MIGRAÇÃO 03 — Valor combinado (empreitada) por funcionário na obra
--  Ex.: "Seu Jorge vai receber R$ 200 mil de mão de obra nesta obra"
--  Rodar UMA vez no SQL Editor
-- =====================================================================

alter table public.obra_funcionarios
  add column if not exists valor_combinado numeric(14,2) check (valor_combinado is null or valor_combinado >= 0),
  add column if not exists obs_combinado text;

grant select, insert, update, delete on public.obra_funcionarios to authenticated;

-- Resumo das obras agora inclui o que ainda falta pagar das empreitadas
-- (valor combinado − tudo já lançado para aquele funcionário na obra)
create or replace view public.obras_resumo
with (security_invoker = true) as
select
  o.id,
  o.nome,
  o.status,
  o.valor_contrato,
  o.orcamento_previsto,
  coalesce(sum(l.valor) filter (where l.tipo = 'entrada' and l.status = 'pago'), 0)   as entradas_pagas,
  coalesce(sum(l.valor) filter (where l.tipo = 'saida'   and l.status = 'pago'), 0)   as saidas_pagas,
  coalesce(sum(l.valor) filter (where l.tipo = 'entrada' and l.status = 'pendente'), 0) as a_receber,
  coalesce(sum(l.valor) filter (where l.tipo = 'saida'   and l.status = 'pendente'), 0) as a_pagar,
  coalesce(sum(l.valor) filter (where l.tipo = 'entrada' and l.status = 'pago'), 0)
  - coalesce(sum(l.valor) filter (where l.tipo = 'saida' and l.status = 'pago'), 0)   as saldo,
  (
    select coalesce(sum(greatest(ofu.valor_combinado - coalesce((
      select sum(x.valor) from public.lancamentos x
      where x.obra_id = ofu.obra_id and x.funcionario_id = ofu.funcionario_id and x.tipo = 'saida'
    ), 0), 0)), 0)
    from public.obra_funcionarios ofu
    where ofu.obra_id = o.id and ofu.valor_combinado is not null
  ) as empreitadas_a_pagar
from public.obras o
left join public.lancamentos l on l.obra_id = o.id
group by o.id;

grant select on public.obras_resumo to authenticated;
