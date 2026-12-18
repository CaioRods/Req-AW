-- ReqAW — campos próprios de cada tipo de solicitação
-- Ex.: códigos de produto para cadastrar, produto + CFOP, nº único do pedido,
-- valor do imposto, % de IPI. Guardado como JSON: {tipoId, valores}.
alter table public.solicitacoes add column if not exists dados jsonb;
