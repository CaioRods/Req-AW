-- ReqAW — posição/tamanho dos avisos por conta e setor fixo
-- 1) cada pessoa guarda onde os avisos aparecem e o tamanho deles
--    {solicitacao: {x, y, escala}, mensagem: {x, y, escala}}  (x e y de 0 a 1)
alter table public.perfis add column if not exists avisos jsonb;

-- 2) o setor é escolhido só ao criar a conta. Depois disso a própria pessoa não muda;
--    o administrador muda pelo painel do Supabase / SQL (papel service_role ou postgres).
create or replace function public.impedir_troca_de_setor()
returns trigger language plpgsql as $$
begin
  if new.setor_id is distinct from old.setor_id
     and coalesce(auth.role(), '') not in ('service_role', 'supabase_admin')
     and current_user not in ('postgres', 'supabase_admin', 'service_role') then
    raise exception 'O setor só pode ser alterado pelo administrador.';
  end if;
  return new;
end $$;

drop trigger if exists perfis_setor_fixo on public.perfis;
create trigger perfis_setor_fixo before update on public.perfis
  for each row execute function public.impedir_troca_de_setor();
