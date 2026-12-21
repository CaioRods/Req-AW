-- ReqAW — repassar para um colega e encaminhar para outro setor
-- Quem está no setor de destino pode mudar o setor de destino (a solicitação caiu no lugar errado).
-- Sem "with check" o Postgres reaplicaria a regra na linha nova e barraria o encaminhamento,
-- então a regra nova libera a linha nova e um gatilho protege o que não pode mudar.

drop policy if exists "solicitacoes: altera se o setor participa" on public.solicitacoes;
create policy "solicitacoes: altera se o setor participa" on public.solicitacoes for update to authenticated
  using (public.meu_setor() in (setor_origem, setor_destino))
  with check (true);

create or replace function public.proteger_solicitacao()
returns trigger language plpgsql as $$
begin
  if new.autor_id is distinct from old.autor_id or new.setor_origem is distinct from old.setor_origem
     or new.numero is distinct from old.numero then
    raise exception 'Autor, setor de origem e número da solicitação não podem mudar.';
  end if;
  -- só quem recebeu pode encaminhar para outro setor
  if new.setor_destino is distinct from old.setor_destino
     and coalesce(auth.role(), '') not in ('service_role', 'supabase_admin')
     and public.meu_setor() is distinct from old.setor_destino then
    raise exception 'Só o setor que recebeu pode encaminhar a solicitação.';
  end if;
  return new;
end $$;

drop trigger if exists solicitacoes_protegidas on public.solicitacoes;
create trigger solicitacoes_protegidas before update on public.solicitacoes
  for each row execute function public.proteger_solicitacao();
