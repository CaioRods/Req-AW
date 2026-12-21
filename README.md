# ReqAW

Sistema minimalista de **solicitações entre setores** (Cadastro, Compras, Fiscal, Financeiro, Recebimento, TI…) com **chat interno**.
Quando uma solicitação chega para o seu setor, uma **luz desce** sobre o aviso — dentro do app ou no canto da tela do PC.

Visual: design system **CREDX + Luz** (skill `credx-luz`), temas Escuro e Claro (e Automático, que segue o Windows).

## Como rodar (programa de PC)

```powershell
npm install
npm run iniciar
```

- Electron **22.3.27** — última versão que roda no Windows 7 e 8 (Chromium 108). Por isso o CSS não usa `color-mix`, `:has` nem aninhamento.
- Fechar (botão vermelho) esconde na bandeja; o ReqAW continua recebendo solicitações. Para sair: ícone da bandeja → Sair.
- `Ctrl+Shift+N` simula uma solicitação chegando (teste do aviso). `Ctrl+Shift+I` abre as ferramentas de desenvolvedor.
- `npm run instalador` gera o instalador em `instalador/`.

## Estrutura

```
main.js            processo principal: janela sem moldura, bandeja, janela do aviso
preload.js         ponte segura (window.reqawNativo)
notificacao.html   janela transparente do aviso na área de trabalho
app/               a interface (a MESMA para o PC e para o site na Vercel)
  index.html
  estilos/         tokens.css e componentes.css (design system), reqaw.css, notificacao.css, abertura.css
  js/
    config.js            escolhe o provedor de dados (local ou supabase)
    dados.js             estado em memória + eventos (a tela só conversa com ele)
    provedor-local.js    dados de demonstração no localStorage
    provedor-supabase.js servidor real com tempo real
    interface.js         utilidades, temas e sons
    aviso.js             aviso com feixe de luz
    abertura.js          abertura cinematográfica
    app.js               telas e ações
  vendor/supabase.js     biblioteca do Supabase (copiada por "npm run preparar")
supabase/migracoes/001_estrutura.sql   tabelas, segurança (RLS), tempo real e fotos
supabase/migracoes/002_dados_da_solicitacao.sql   campos de cada tipo (códigos, CFOP, pedido, IPI)
supabase/migracoes/003_imagens_anexadas.sql      imagens no chat e nas solicitações
supabase/migracoes/004_avisos_e_setor_fixo.sql  lugar/tamanho dos avisos por conta e setor fixo
supabase/migracoes/005_repassar_e_encaminhar.sql  repassar para colega e encaminhar para outro setor
vercel.json        publica a pasta app/ como site
```

## Ligar o Supabase

1. Crie o projeto no Supabase.
2. No **SQL Editor**, rode `supabase/migracoes/001_estrutura.sql` e depois `002_dados_da_solicitacao.sql` `003_imagens_anexadas.sql` `004_avisos_e_setor_fixo.sql` e `005_repassar_e_encaminhar.sql`.
3. Em **Settings → API**, copie a *Project URL* e a chave *anon public* para `app/js/config.js` e troque `provedor` para `'supabase'`.
4. A tela de entrada vira login com e-mail e senha; cada pessoa cria a conta escolhendo o setor.

## Publicar o site na Vercel

Importe o repositório na Vercel. O `vercel.json` já publica a pasta `app/` sem etapa de build.

## Temas

Escuro e Claro são os padrões. Para criar outro tema: copie o bloco `[data-tema="escuro"]` em `app/estilos/tokens.css` com um nome novo e acrescente o tema em `ReqAW.Temas.lista` (`app/js/interface.js`).

## Próximos passos

- Lista oficial de tipos de solicitação (hoje é provisória, em `app/js/dados.js`).
- App de celular (o mesmo `app/` empacotado).
