<div align="center">

<img width="100%" src="https://capsule-render.vercel.app/api?type=waving&height=200&color=0:050608,35:17191D,70:454A52,100:9EA4AD&text=ReqAW&fontColor=FFFFFF&fontSize=64&fontAlignY=38&desc=Solicita%C3%A7%C3%B5es%20entre%20setores%2C%20com%20chat%20interno&descAlignY=58&descSize=18" alt="ReqAW">

<img src="app/icone.png" width="96" alt="Ícone do ReqAW">

### Quando um pedido chega para o seu setor, uma luz desce sobre o aviso

<p>
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript">
  <img src="https://img.shields.io/badge/Electron-47848F?style=for-the-badge&logo=electron&logoColor=white" alt="Electron">
  <img src="https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase">
  <img src="https://img.shields.io/badge/Realtime-tempo%20real-3ECF8E?style=for-the-badge" alt="Tempo real">
  <img src="https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel">
  <img src="https://img.shields.io/badge/Windows-7%20a%2011-9EA4AD?style=for-the-badge&logo=windows&logoColor=white" alt="Windows 7 a 11">
</p>

<a href="#-sobre">Sobre</a> •
<a href="#-destaques">Destaques</a> •
<a href="#-como-rodar">Como rodar</a> •
<a href="#%EF%B8%8F-ligar-o-supabase">Supabase</a> •
<a href="#-estrutura">Estrutura</a>

</div>

---

## 📌 Sobre

O **ReqAW** é um sistema minimalista de **solicitações entre setores** (Cadastro, Compras, Fiscal, Financeiro, Recebimento, TI…) com **chat interno**. Em vez de pedidos perdidos em e-mail e WhatsApp, cada solicitação tem setor de destino, campos próprios e histórico, e o setor é avisado na hora, dentro do app ou no canto da tela do PC.

O visual segue o design system **CREDX + Luz**, com temas Escuro, Claro e Automático (segue o Windows).

<!-- 📸 Coloque aqui um print do aviso com o feixe de luz: ![Aviso](docs/print-aviso.png) -->

## ✨ Destaques

| | |
|---|---|
| ✨ **Aviso com feixe de luz** | Janela transparente na área de trabalho, com lugar e tamanho escolhidos por conta |
| 💬 **Chat interno** | Conversa por solicitação, com imagens anexadas |
| 📋 **Campos por tipo de pedido** | Códigos, CFOP, pedido, IPI… cada tipo de solicitação pede o que precisa |
| 🔁 **Repassar e encaminhar** | Repassa para um colega ou encaminha para outro setor |
| ⚡ **Tempo real** | Supabase Realtime, com segurança por linha (RLS) |
| 🖥️ **PC e web com o mesmo código** | A mesma interface roda no Electron e no site da Vercel |
| 🪟 **Roda no Windows 7** | Electron 22.3.27, a última versão compatível; por isso o CSS evita `color-mix`, `:has` e aninhamento |
| 🧩 **Modo demonstração** | Provedor local com dados de exemplo, sem precisar de servidor |

## 🚀 Como rodar

```powershell
npm install
npm run iniciar
```

- Fechar (botão vermelho) esconde na bandeja, e o ReqAW continua recebendo solicitações. Para sair: ícone da bandeja → **Sair**.
- `Ctrl+Shift+N` simula uma solicitação chegando (teste do aviso). `Ctrl+Shift+I` abre as ferramentas de desenvolvedor.
- `npm run instalador` gera o instalador em `instalador/`.

## 🗄️ Ligar o Supabase

1. Crie o projeto no Supabase.
2. No **SQL Editor**, rode em ordem os arquivos de `supabase/migracoes/` (`001` a `005`).
3. Em **Settings → API**, copie a *Project URL* e a chave *anon public* para `app/js/config.js` e troque `provedor` para `'supabase'`.
4. A tela de entrada vira login com e-mail e senha, e cada pessoa cria a conta escolhendo o setor.

**Site na Vercel:** importe o repositório. O `vercel.json` já publica a pasta `app/` sem etapa de build.

## 📁 Estrutura

```
Req-AW/
├── main.js              → processo principal: janela sem moldura, bandeja, janela do aviso
├── preload.js           → ponte segura (window.reqawNativo)
├── notificacao.html     → janela transparente do aviso na área de trabalho
├── app/                 → a interface (a MESMA para o PC e para o site)
│   ├── estilos/         → tokens.css e componentes.css (design system)
│   └── js/
│       ├── dados.js             → estado em memória + eventos (a tela só conversa com ele)
│       ├── provedor-local.js    → dados de demonstração no localStorage
│       ├── provedor-supabase.js → servidor real com tempo real
│       ├── aviso.js             → aviso com feixe de luz
│       └── app.js               → telas e ações
└── supabase/migracoes/  → tabelas, RLS, tempo real, anexos, avisos, repasse e encaminhamento
```

### 🎨 Temas

Para criar um tema, copie o bloco `[data-tema="escuro"]` em `app/estilos/tokens.css` com um nome novo e acrescente o tema em `ReqAW.Temas.lista` (`app/js/interface.js`).

### 🛣️ Próximos passos

- Lista oficial de tipos de solicitação (hoje é provisória, em `app/js/dados.js`)
- App de celular, com o mesmo `app/` empacotado

---

<div align="center">

### 👨‍💻 Autor

**Desenvolvido por [Caio Victor Rodrigues](https://github.com/CaioRods)** para a Alimentos Wilson
<br>
Estudante de Sistemas de Informação e ADS · CRdevs

<a href="https://github.com/CaioRods"><img src="https://img.shields.io/badge/GitHub-CaioRods-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub de Caio Rodrigues"></a>

<img width="100%" src="https://capsule-render.vercel.app/api?type=waving&height=100&section=footer&color=0:050608,35:17191D,70:454A52,100:9EA4AD" alt="">

</div>
