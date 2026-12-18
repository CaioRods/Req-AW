-- ReqAW — imagens anexadas no chat, na conversa da solicitação e na própria solicitação
-- Cada anexo: {url, largura, altura, nome}. Os arquivos ficam no balde "anexos".
alter table public.solicitacoes          add column if not exists anexos jsonb not null default '[]'::jsonb;
alter table public.solicitacao_mensagens add column if not exists anexos jsonb;
alter table public.mensagens             add column if not exists anexos jsonb;

-- mensagem só com imagem pode vir sem texto
alter table public.solicitacao_mensagens alter column texto drop not null;
alter table public.mensagens             alter column texto drop not null;

-- balde público para leitura (os endereços só são conhecidos por quem vê a mensagem);
-- cada pessoa só envia para a própria pasta
insert into storage.buckets (id, name, public) values ('anexos', 'anexos', true)
  on conflict (id) do nothing;
drop policy if exists "anexos: leitura" on storage.objects;
create policy "anexos: leitura" on storage.objects for select using (bucket_id = 'anexos');
drop policy if exists "anexos: envia na própria pasta" on storage.objects;
create policy "anexos: envia na própria pasta" on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos' and (storage.foldername(name))[1] = auth.uid()::text);
