/* ReqAW — telas e comportamento do app.
   Telas: entrar, início, recebidas, enviadas, conversas, setores e perfil.
   Toda a tela é redesenhada a partir do estado (ReqAW.Dados); foco, texto digitado
   e posição de rolagem são preservados entre um desenho e outro.
   A luz (feixe) NÃO aparece nas telas: ela é reservada para a chegada de uma
   solicitação (aviso.js / notificacao.css). */
(function () {
  var R = window.ReqAW, D = R.Dados, esc = R.esc, ic = R.icone;
  var nativo = window.reqawNativo || null;
  var raiz = document.documentElement;

  var ui = {
    tela: 'inicio',           // inicio | recebidas | enviadas | chat | setores | perfil
    editandoAviso: 'solicitacao',   // qual aviso está sendo posicionado no perfil
    centralAberta: false,     // painel do sino (central de avisos)
    centralNovos: {},         // o que estava sem ver quando o painel abriu
    status: 'abertas',        // abertas | resolvidas | todas (lista de solicitações)
    copiados: (function () { try { return JSON.parse(localStorage.getItem('reqaw:copiados')) || {}; } catch (e) { return {}; } })(),
    busca: '',
    solicId: null,
    conversaId: null,
    rascunhos: {},
    digitando: {},            // conversaId → usuarioId (demonstração)
    modoLogin: 'entrar',      // entrar | cadastrar (Supabase)
    erroLogin: ''
  };
  var PESO_PRIORIDADE = {urgente: 0, alta: 1, normal: 2, baixa: 3};

  function eu() { return D.usuarioAtual(); }
  function setorDe(id) { return D.setor(id) || {id: '', nome: '—', cor: 'info', descricao: ''}; }

  // ==========================================================================
  // INÍCIO DO APP
  // ==========================================================================
  function iniciar() {
    R.Temas.aplicar(D.preferencias());
    raiz.classList.add(nativo ? 'nativo' : 'navegador');
    var comAbertura = R.Abertura.deveExibir();
    if (comAbertura) document.body.classList.add('com-abertura');
    var abertura = comAbertura ? R.Abertura.exibir({obterCor: function () { var u = eu(); return u ? R.luzDoSetor(setorDe(u.setorId).cor)[0] : null; }}) : Promise.resolve();

    D.iniciar().then(function () {
      lembrarEtapas();
      if (nativo) {
        montarSemaforo();
        if (nativo.aoAbrirConversa) nativo.aoAbrirConversa(function (id) { ui.tela = 'chat'; ui.conversaId = id; R.fecharModal(true); render(); });
      }
      ligarEventos();
      render();
      abertura.then(function () {
        document.body.classList.remove('com-abertura');
        if (comAbertura) {
          document.body.classList.add('app-entrando');
          setTimeout(function () { document.body.classList.remove('app-entrando'); }, 1400);
        }
        agendarDemonstracao();
      });
    }).catch(function (erro) {
      console.error(erro);
      abertura.then(function () {
        document.body.classList.remove('com-abertura');
        document.getElementById('app').innerHTML =
          '<div class="vazio" style="height:100vh"><div class="icone-vazio">' + ic('alerta') + '</div><h4>Não foi possível iniciar o ReqAW</h4><p>' + esc(erro.message || erro) + '</p></div>';
      });
    });
  }

  // o semáforo fica fixo no canto, fora do que é redesenhado
  function montarSemaforo() {
    var el = document.createElement('div');
    el.className = 'semaforo semaforo-janela';
    el.id = 'semaforo';
    el.innerHTML =
      '<button class="fechar" data-janela="fechar" title="Fechar (o ReqAW continua na bandeja)"><svg viewBox="0 0 12 12"><path d="M3.6 3.6l4.8 4.8M8.4 3.6L3.6 8.4"/></svg></button>' +
      '<button class="minimizar" data-janela="minimizar" title="Minimizar"><svg viewBox="0 0 12 12"><path d="M3 6h6"/></svg></button>' +
      '<button class="expandir" data-janela="maximizar" title="Expandir"><svg viewBox="0 0 12 12"><path class="abrir" d="M3.2 8.8V5.3l3.5 3.5zM8.8 3.2v3.5L5.3 3.2z"/><path class="restaurar" d="M5.8 6.2H2.6l3.2 3.2zM6.2 5.8V2.6l3.2 3.2z"/></svg></button>';
    document.body.appendChild(el);
    ligarSemaforo();
  }

  // ==========================================================================
  // DESENHO
  // ==========================================================================
  var desenhoAgendado = false;
  function agendarRender() {
    if (desenhoAgendado) return;
    desenhoAgendado = true;
    requestAnimationFrame(function () { desenhoAgendado = false; render(); });
  }

  var ultimaTela = null;
  // números do início sobem de 0 até o valor ao chegar na tela
  function contarNumeros() {
    document.querySelectorAll('.resumo .numero-grande').forEach(function (el) {
      var alvo = +el.textContent; if (!alvo) return;
      var inicio = performance.now(), duracao = 700;
      el.textContent = '0';
      (function passo(agora) {
        var p = Math.min(1, (agora - inicio) / duracao), suave = 1 - Math.pow(1 - p, 3);
        if (!document.body.contains(el)) return;
        el.textContent = Math.round(alvo * suave);
        if (p < 1) requestAnimationFrame(passo);
      })(inicio);
    });
  }
  function render() {
    if (ui.segurarRender) return;
    var u = eu();
    aplicarCorSetor(u);
    R.Aviso.configurar(u && u.avisos);
    if (!u) {
      if (!document.querySelector('.tela-login')) montarLogin();
      if (nativo && nativo.informarPendentes) nativo.informarPendentes(0);
      return;
    }
    // guarda foco, seleção e rolagens
    var ativo = document.activeElement, idFoco = ativo && ativo.id, selecao = null;
    if (idFoco && ativo.setSelectionRange) { try { selecao = [ativo.selectionStart, ativo.selectionEnd]; } catch (e) {} }
    var rolagens = {};
    document.querySelectorAll('[data-rolagem]').forEach(function (el) {
      rolagens[el.getAttribute('data-rolagem')] = {topo: el.scrollTop, noFim: el.scrollHeight - el.scrollTop - el.clientHeight < 40};
    });

    var app = document.getElementById('app');
    {
      var telas = {inicio: telaInicio, recebidas: telaSolicitacoes, enviadas: telaSolicitacoes, chat: telaChat, setores: telaSetores, perfil: telaPerfil};
      var trocouTela = ultimaTela !== ui.tela;
      ultimaTela = ui.tela;
      app.innerHTML = '<div class="app' + (trocouTela ? ' tela-entrando' : '') + '">' + menuLateral(u) +
        '<main class="principal" id="conteudo">' + (telas[ui.tela] || telaInicio)(u) + '</main></div>';
      if (trocouTela && ui.tela === 'inicio') contarNumeros();
    }

    // restaura rolagens (conversas grudam no fim)
    document.querySelectorAll('[data-rolagem]').forEach(function (el) {
      var chave = el.getAttribute('data-rolagem'), r = rolagens[chave];
      if (el.hasAttribute('data-grudar-fim') && (!r || r.noFim)) el.scrollTop = el.scrollHeight;
      else if (r) el.scrollTop = r.topo;
    });
    if (idFoco) {
      var el = document.getElementById(idFoco);
      if (el) { el.focus(); if (selecao && el.setSelectionRange) try { el.setSelectionRange(selecao[0], selecao[1]); } catch (e) {} }
    }
    document.querySelectorAll('textarea[data-auto]').forEach(ajustarAltura);

    // marca como lido o que está na tela
    if (u) setTimeout(function () {
      if ((ui.tela === 'recebidas' || ui.tela === 'enviadas') && ui.solicId) D.marcarLida(ui.solicId, u);
      if (ui.tela === 'chat' && ui.conversaId && document.hasFocus()) D.marcarConversaLida(ui.conversaId, u);
    }, 0);
    if (nativo && nativo.informarPendentes) nativo.informarPendentes(u ? D.pendentesParaMim(u) : 0);
  }

  // ---------- menu lateral: nomes claros, contadores e ação principal ----------
  function menuLateral(u) {
    var recebidas = D.solicitacoes(u, 'recebidas'), enviadas = D.solicitacoes(u, 'enviadas');
    var abertasRec = recebidas.filter(function (s) { return s.status !== 'resolvida'; }).length;
    var novasRec = recebidas.filter(function (s) { return s.status === 'aberta'; }).length;
    var abertasEnv = enviadas.filter(function (s) { return s.status !== 'resolvida'; }).length;
    var naoLidas = D.mensagensNaoLidas(u);
    var tema = raiz.getAttribute('data-tema');
    function item(tela, icone, rotulo, contador, destaque) {
      return '<button class="item-menu' + (ui.tela === tela ? ' ativo' : '') + '" data-acao="ir" data-tela="' + tela + '" title="' + rotulo + '">' +
        ic(icone) + '<span class="rotulo-menu">' + rotulo + '</span>' +
        (contador ? '<span class="contador' + (destaque ? ' destaque' : '') + '">' + (contador > 99 ? '99+' : contador) + '</span>' : '') + '</button>';
    }
    return '<aside class="menu-lateral">' +
      '<div class="menu-topo"></div>' +
      '<div class="marca-app"><span class="logo-app" id="logo-app">' + ic('logo') + '</span><span class="textos-marca"><span class="nome">Req<em>AW</em></span><span class="apoio">Solicitações</span></span></div>' +
      '<button class="botao primario largo" data-acao="nova-solicitacao" title="Nova solicitação (Ctrl+N)">' + ic('mais') + '<span class="rotulo-menu">Nova solicitação</span></button>' +
      '<nav class="menu" aria-label="Navegação">' +
        item('inicio', 'inicio', 'Início') +
        '<div class="menu-titulo">Solicitações</div>' +
        item('recebidas', 'caixa', 'Recebidas', abertasRec, novasRec > 0) +
        item('enviadas', 'enviar', 'Enviadas', abertasEnv) +
        '<div class="menu-titulo">Equipe</div>' +
        item('chat', 'chat', 'Conversas', naoLidas, naoLidas > 0) +
        item('setores', 'setores', 'Setores') +
      '</nav>' +
      '<div class="menu-espaco"></div>' +
      (D.modo() === 'local' ? '<button class="selo-modo" data-acao="modo-local" title="Os dados ficam só neste computador"><i></i><span class="rotulo-menu">Só neste computador</span></button>' : '') +
      '<div class="cartao-usuario">' +
        '<button class="quem" data-acao="ir" data-tela="perfil" title="Seu perfil">' + R.avatar(u, 'sm', true) + '</button>' +
        '<div class="info-usuario"><span class="nome">' + esc(u.nome) + '</span>' +
          '<button class="trocar-status ' + esc(u.status || 'disponivel') + '" data-acao="menu-status" title="Mudar status"><i></i>' +
            esc((D.STATUS_PERFIL[u.status] || D.STATUS_PERFIL.disponivel).nome) + ic('seta-baixo', 'icone-xs') + '</button>' +
          (ui.menuStatus ? '<div class="menu-status">' + Object.keys(D.STATUS_PERFIL).map(function (st) {
            return '<button data-acao="status-perfil" data-valor="' + st + '" class="' + st + (u.status === st ? ' ativo' : '') + '"><i></i>' + D.STATUS_PERFIL[st].nome +
              '<small>' + {disponivel: 'Recebe avisos normalmente', ocupado: 'Avisos chegam sem som', ausente: 'Fora da mesa · volta sozinho ao mexer'}[st] + '</small></button>';
          }).join('') + '</div>' : '') +
        '</div>' +
        '<button class="botao-mini" data-acao="tema" data-valor="' + (tema === 'escuro' ? 'claro' : 'escuro') + '" title="' + (tema === 'escuro' ? 'Tema claro' : 'Tema escuro') + '">' + ic(tema === 'escuro' ? 'sol' : 'lua', 'icone-sm') + '</button>' +
        '<button class="botao-mini" data-acao="sair" title="Trocar de usuário">' + ic('sair', 'icone-sm') + '</button>' +
      '</div>' +
    '</aside>';
  }

  // ---------- partes comuns ----------
  function cabecalho(titulo, subtitulo, acoes) {
    return '<header class="cabecalho"><div class="titulos"><h1>' + titulo + '</h1>' + (subtitulo ? '<p>' + subtitulo + '</p>' : '') + '</div>' + (acoes || '') + sinoCentral() + '</header>';
  }

  // ---------- central de avisos (sino) ----------
  // montada a partir das próprias solicitações: funciona igual no modo local e no Supabase;
  // só "até quando já vi" fica guardado neste aparelho
  function chaveVistos(u) { return 'reqaw:avisos-vistos:' + u.id; }
  function vistoAte(u) { return +(localStorage.getItem(chaveVistos(u)) || 0); }
  function itensCentral(u) {
    var itens = [];
    D.solicitacoes(u, 'todas').forEach(function (s) {
      if (s.setorDestino === u.setorId && s.autorId !== u.id) itens.push({s: s, em: s.criadaEm, tipo: 'nova', quem: s.autorId});
      s.mensagens.forEach(function (m) {
        if (m.autorId === u.id) return;
        if (m.tipo === 'evento') {
          var t = (m.texto || '').toLowerCase();
          var tipo = /resolvid/.test(t) ? 'resolvida' : /reabr/.test(t) ? 'aberta' : /aguard|informa/.test(t) ? 'aguardando' : /assum|andamento/.test(t) ? 'andamento' : 'evento';
          itens.push({s: s, em: m.em, tipo: tipo, quem: m.autorId, texto: m.texto});
        } else itens.push({s: s, em: m.em, tipo: 'resposta', quem: m.autorId, texto: m.texto || 'Enviou uma imagem'});
      });
    });
    itens.sort(function (a, b) { return b.em - a.em; });
    return itens.slice(0, 30);
  }
  var ICONE_CENTRAL = {nova: 'caixa', aberta: 'trocar', andamento: 'mao', aguardando: 'alerta', resolvida: 'check', resposta: 'chat', evento: 'luz'};
  function sinoCentral() {
    var u = eu(); if (!u) return '';
    var visto = vistoAte(u), novos = itensCentral(u).filter(function (i) { return i.em > visto; }).length;
    return '<div class="central-ancora"><button class="botao-sino' + (novos ? ' com-novos' : '') + (ui.centralAberta ? ' aberto' : '') + '" data-acao="central" title="Avisos">' + ic('sino') +
      (novos ? '<span class="contador-sino">' + (novos > 9 ? '9+' : novos) + '</span>' : '') + '</button>' +
      (ui.centralAberta ? painelCentral(u) : '') + '</div>';
  }
  function painelCentral(u) {
    var itens = itensCentral(u), diaAnterior = null;
    var lista = itens.map(function (i) {
      var quem = D.usuario(i.quem), nome = quem ? R.primeiroNome(quem.nome) : 'Alguém', s = i.s;
      var principal = i.tipo === 'nova' ? '<b>' + esc(nome) + '</b> pediu ao seu setor'
        : i.tipo === 'resposta' ? '<b>' + esc(nome) + '</b> respondeu: “' + esc(i.texto.length > 60 ? i.texto.slice(0, 60) + '…' : i.texto) + '”'
        : esc(i.texto);
      var dia = R.dia(i.em), separador = dia !== diaAnterior ? '<div class="central-dia">' + dia + '</div>' : '';
      diaAnterior = dia;
      var urg = i.tipo === 'nova' && (s.prioridade === 'urgente' || s.prioridade === 'alta') ? '<span class="chip ' + D.PRIORIDADES[s.prioridade].classe + '">' + D.PRIORIDADES[s.prioridade].nome + '</span>' : '';
      return separador + '<button class="item-central tipo-' + i.tipo + (ui.centralNovos[i.s.id + i.em] ? ' novo' : '') + '" data-acao="abrir-solic" data-id="' + s.id + '">' +
        '<span class="icone-central">' + ic(ICONE_CENTRAL[i.tipo] || 'luz', 'icone-sm') + '</span>' +
        '<span class="texto-central"><span class="linha-principal">' + principal + '</span>' +
          '<span class="linha-solic">' + R.numero(s.numero) + ' · ' + esc(s.titulo) + '</span></span>' +
        '<span class="lado-central">' + urg + '<span class="quando">' + R.quando(i.em) + '</span></span></button>';
    }).join('');
    var abrindo = ui.centralAbrindo; ui.centralAbrindo = false;
    return '<div class="central-avisos' + (abrindo ? ' abrindo' : '') + '" role="dialog" aria-label="Avisos">' +
      '<div class="central-topo"><b>Avisos</b><span class="espaco"></span>' +
        '<button class="link" data-acao="ir" data-tela="perfil">Onde aparecem</button></div>' +
      '<div class="central-lista">' + (lista || '<div class="central-vazio">' + ic('sino') + '<span>Nenhum aviso ainda.</span></div>') + '</div>' +
      '<div class="central-rodape"><span><kbd>?</kbd> atalhos do teclado</span><button class="link" data-acao="atalhos">Ver atalhos</button></div>' +
    '</div>';
  }
  function abrirCentral() {
    var u = eu(); if (!u) return;
    ui.centralAberta = !ui.centralAberta;
    ui.centralAbrindo = ui.centralAberta;
    if (ui.centralAberta) {
      var visto = vistoAte(u);
      ui.centralNovos = {};
      itensCentral(u).forEach(function (i) { if (i.em > visto) ui.centralNovos[i.s.id + i.em] = true; });
      try { localStorage.setItem(chaveVistos(u), String(Date.now())); } catch (e) {}
    }
    render();
  }

  // ---------- atalhos do teclado ----------
  function abrirAtalhos() {
    var lista = [
      [['Ctrl', 'N'], 'Nova solicitação'],
      [['Ctrl', 'K'], 'Buscar'],
      [['↑', '↓'], 'Andar pela lista de solicitações'],
      [['Enter'], 'Enviar mensagem'],
      [['Shift', 'Enter'], 'Pular linha na mensagem'],
      [['Ctrl', 'V'], 'Colar imagem na mensagem'],
      [['Esc'], 'Fechar janela, painel ou imagem'],
      [['?'], 'Mostrar estes atalhos']
    ];
    ui.centralAberta = false;
    R.abrirModal(cabecalhoModal('luz', 'Atalhos do teclado') +
      '<div class="lista-atalhos">' + lista.map(function (a) {
        return '<div class="atalho-linha"><span>' + a[1] + '</span><span class="teclas">' + a[0].map(function (k) { return '<kbd>' + k + '</kbd>'; }).join('<i>+</i>') + '</span></div>';
      }).join('') + '</div>', {classe: 'modal-estreito'});
  }

  // há quanto tempo a solicitação espera: a cor muda com a demora
  function idade(ms) {
    var min = Math.max(0, Math.round((Date.now() - ms) / 60000)), h = min / 60;
    var texto = min < 60 ? 'há ' + Math.max(1, min) + ' min' : h < 24 ? 'há ' + Math.round(h) + ' h' : 'há ' + Math.round(h / 24) + (Math.round(h / 24) === 1 ? ' dia' : ' dias');
    return '<span class="idade' + (h >= 24 ? ' atrasada' : h >= 4 ? ' atencao' : '') + '" title="Esperando desde ' + R.hora(ms) + '"><i></i>' + texto + '</span>';
  }

  // semana em barras-pílula: quantas chegaram por dia (hoje em destaque)
  function cartaoSemana(u) {
    var recebidas = D.solicitacoes(u, 'recebidas'), hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    var nomes = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], dias = [];
    for (var i = 6; i >= 0; i--) {
      var inicio = hoje.getTime() - i * 86400000, fim = inicio + 86400000;
      dias.push({nome: i === 0 ? 'hoje' : nomes[new Date(inicio).getDay()], hoje: i === 0,
        qtd: recebidas.filter(function (s) { return s.criadaEm >= inicio && s.criadaEm < fim; }).length});
    }
    var maior = Math.max.apply(null, dias.map(function (d) { return d.qtd; }).concat([1]));
    var naSemana = dias.reduce(function (t, d) { return t + d.qtd; }, 0);
    var resolvidas = recebidas.filter(function (s) { return s.status === 'resolvida' && s.atualizadaEm >= hoje.getTime() - 6 * 86400000; }).length;
    return '<article class="cartao cartao-semana"><div class="cartao-titulo-linha"><h3 class="cartao-titulo">Sua semana</h3><span class="espaco"></span>' +
        '<span class="legenda-semana"><b>' + naSemana + '</b> chegaram · <b>' + resolvidas + '</b> resolvidas</span></div>' +
      '<div class="barras-semana">' + dias.map(function (d, i) {
        return '<div class="dia-semana' + (d.hoje ? ' hoje' : '') + '" title="' + d.qtd + (d.qtd === 1 ? ' solicitação' : ' solicitações') + '">' +
          '<span class="valor">' + (d.qtd || '') + '</span><span class="barra" style="--altura:' + Math.max(8, Math.round(d.qtd / maior * 100)) + '%;animation-delay:' + (i * 50) + 'ms"></span><span class="nome">' + d.nome + '</span></div>';
      }).join('') + '</div></article>';
  }
  function saudacaoDoDia() {
    var h = new Date().getHours();
    return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  }
  function vazio(titulo, texto, icone, ok) {
    return '<div class="vazio"><div class="icone-vazio' + (ok ? ' ok' : '') + '">' + ic(icone || 'caixa') + '</div><h4>' + titulo + '</h4><p>' + (texto || '') + '</p></div>';
  }
  function ordenar(lista) {
    return lista.slice().sort(function (a, b) {
      var ra = a.status === 'resolvida' ? 1 : 0, rb = b.status === 'resolvida' ? 1 : 0;
      if (ra !== rb) return ra - rb;
      var pa = PESO_PRIORIDADE[a.prioridade], pb = PESO_PRIORIDADE[b.prioridade];
      if (!ra && pa !== pb) return pa - pb;
      return b.atualizadaEm - a.atualizadaEm;
    });
  }

  function itemSolic(s, u, ativo) {
    var recebida = s.setorDestino === u.setorId;
    var outro = setorDe(recebida ? s.setorOrigem : s.setorDestino);
    var autor = D.usuario(s.autorId);
    var naoLida = D.naoLida(s, u);
    return '<button class="item-solic cor-' + outro.cor + (ativo ? ' ativo' : '') + (naoLida ? ' nao-lida' : '') + '" data-acao="abrir-solic" data-id="' + s.id + '">' +
      '<div class="linha1"><span class="numero">' + R.numero(s.numero) + '</span><span>' + (recebida ? 'de ' : 'para ') + esc(outro.nome) + '</span>' +
        '<span class="espaco"></span><span>' + R.quando(s.atualizadaEm) + '</span></div>' +
      '<div class="titulo-solic">' + esc(s.titulo) + '</div>' +
      '<div class="linha3">' + R.chipStatus(s.status) + R.chipPrioridade(s.prioridade) + '<span class="espaco" style="flex:1"></span>' + R.avatar(autor, 'xs') + '</div>' +
    '</button>';
  }

  // ==========================================================================
  // TELA: LOGIN — palco animado à esquerda, formulário à direita.
  // É montada uma vez (a cena roda num canvas); trocar entre "entrar" e "criar
  // conta" só redesenha o formulário.
  // ==========================================================================
  function botaoTema() {
    var tema = raiz.getAttribute('data-tema');
    return '<button class="botao-mini" data-acao="tema" data-valor="' + (tema === 'escuro' ? 'claro' : 'escuro') + '" title="' + (tema === 'escuro' ? 'Tema claro' : 'Tema escuro') + '">' + ic(tema === 'escuro' ? 'sol' : 'lua', 'icone-sm') + '</button>';
  }
  var cenaLogin = null;
  // a cor principal do sistema segue o setor da conta (Fiscal = limão)
  function aplicarCorSetor(u, suave) {
    var cor = u ? (setorDe(u.setorId).cor || '') : '';
    var alvo = cor && cor !== 'primaria' && cor !== 'terciaria' ? cor : null;
    if (raiz.getAttribute('data-cor-setor') === alvo) return;
    if (suave) { raiz.classList.add('trocando-cor'); setTimeout(function () { raiz.classList.remove('trocando-cor'); }, 900); }
    if (alvo) raiz.setAttribute('data-cor-setor', alvo); else raiz.removeAttribute('data-cor-setor');
  }

  function montarLogin() {
    var setores = D.setores();
    document.getElementById('app').innerHTML =
      '<div class="tela-login">' +
        '<section class="login-palco">' +
          '<canvas id="cena-login" aria-hidden="true"></canvas>' +
          '<div class="login-palco-texto">' +
            '<div class="marca-app"><span class="logo-app">' + ic('logo') + '</span><span class="textos-marca"><span class="nome">Req<em>AW</em></span><span class="apoio">Solicitações</span></span></div>' +
            '<div><h2>Peça, acompanhe e resolva <em>entre setores.</em></h2>' +
              '<p>Quando um setor precisa de você, a luz avisa — na cor de quem pediu.</p>' +
              '<div class="login-setores">' + setores.map(function (s) {
                return '<span><i style="--luz:' + R.luzDoSetor(s.cor)[0] + '"></i>' + esc(s.nome) + '</span>';
              }).join('') + '</div></div>' +
          '</div>' +
        '</section>' +
        '<section class="login-lado">' +
          '<div class="login-topo">' + botaoTema() + '</div>' +
          '<div class="login-caixa" id="login-caixa">' + formularioLogin() + '</div>' +
          '<div class="login-rodape">ReqAW · solicitações entre setores</div>' +
        '</section>' +
      '</div>';
    cenaLogin = R.CenaLogin.iniciar(document.getElementById('cena-login'), setores);
  }

  function formularioLogin() {
    var cadastrar = ui.modoLogin === 'cadastrar', local = D.modo() === 'local';
    var demo = '';
    if (local && !cadastrar) {
      demo = '<div class="login-demo"><div class="titulo-demo">Demonstração · clique em alguém para preencher · senha <b>reqaw</b></div>' +
        '<div class="demo-perfis">' + D.usuarios().map(function (m) {
          return '<button type="button" data-acao="demo-email" data-email="' + esc(m.email) + '" title="' + esc(m.nome) + ' · ' + esc(setorDe(m.setorId).nome) + '">' + R.avatar(m, '') + '</button>';
        }).join('') + '</div></div>';
    }
    function campo(nome, tipo, rotulo, icone, extra) {
      return '<label class="campo-flutuante"><input name="' + nome + '" type="' + tipo + '" placeholder=" " ' + (extra || '') + ' required><span>' + rotulo + '</span>' +
        (nome === 'senha' ? '<button type="button" class="ver-senha" data-acao="ver-senha" title="Mostrar senha">' + ic('olho', 'icone-sm') + '</button>' : ic(icone, 'icone-sm icone-campo')) + '</label>';
    }
    return '<form class="login-form" data-form="' + (cadastrar ? 'cadastro' : 'login') + '" novalidate>' +
      (cadastrar ? '<h1>Crie sua <em>conta</em></h1>' : '<h1>Bem-vindo <em>de volta</em></h1>') +
      '<p class="sub">' + (cadastrar ? 'Leva um minuto. Escolha o seu setor.' : 'Entre com o seu e-mail da empresa.') + '</p>' +
      (cadastrar ? campo('nome', 'text', 'Nome completo', 'usuario', 'autocomplete="name" maxlength="80"') +
        '<label class="campo-flutuante"><select name="setorId" required>' + opcoesSetor('') + '</select><span>Setor</span>' + ic('setores', 'icone-sm icone-campo') + '</label>' : '') +
      campo('email', 'email', 'E-mail', 'email', 'autocomplete="username" maxlength="120"') +
      campo('senha', 'password', 'Senha', 'cadeado', 'autocomplete="' + (cadastrar ? 'new-password' : 'current-password') + '" minlength="4"') +
      (cadastrar ? '' : '<div class="login-linha"><label class="marcar"><input type="checkbox" name="lembrar" checked><i></i>Manter conectado</label></div>') +
      '<p class="erro-login' + (ui.erroLogin && /criada/i.test(ui.erroLogin) ? ' ok' : '') + '">' + esc(ui.erroLogin || '') + '</p>' +
      '<button class="botao primario botao-login" type="submit"><span class="rotulo-botao">' + (cadastrar ? 'Criar conta e entrar' : 'Entrar') + '</span>' +
        '<span class="seta">' + ic('seta-dir', 'icone-sm') + '</span><span class="girando"></span></button>' +
      '<div class="login-troca">' + (cadastrar ? 'Já tem conta? <button type="button" data-acao="alternar-login">Entrar</button>' : 'Ainda não tem conta? <button type="button" data-acao="alternar-login">Criar conta</button>') + '</div>' +
      demo +
    '</form>';
  }

  // login ou cadastro com animação de carregando, erro (treme) e saída
  function enviarLogin(form, tipo, dados) {
    var botao = form.querySelector('.botao-login'), erroEl = form.querySelector('.erro-login');
    function falhar(mensagem) {
      ui.segurarRender = false;
      botao.classList.remove('carregando');
      erroEl.className = 'erro-login'; erroEl.textContent = mensagem;
      form.classList.remove('tremer'); form.classList.add('sem-entrada'); void form.offsetWidth; form.classList.add('tremer');
    }
    if (tipo === 'cadastro' && (!dados.nome || !dados.setorId)) return falhar('Preencha o nome e escolha o setor.');
    if (!dados.email || !/.+@.+\..+/.test(dados.email)) return falhar('Digite um e-mail válido.');
    if (!dados.senha || dados.senha.length < 4) return falhar('A senha precisa ter pelo menos 4 caracteres.');
    botao.classList.add('carregando'); erroEl.textContent = '';
    ui.segurarRender = true;
    var etapa = tipo === 'cadastro' ? D.cadastrar(dados.email, dados.senha, {nome: dados.nome, setorId: dados.setorId}) : Promise.resolve();
    etapa.then(function () { return D.entrarComEmail(dados.email, dados.senha); }).then(function () {
      // a estrela do setor da conta vai para o centro e acende o sistema na cor dela
      var quem = eu(), cor = quem ? setorDe(quem.setorId).cor : 'primaria';
      var tela = document.querySelector('.tela-login');
      if (tela) tela.classList.add('saindo');
      if (cenaLogin) cenaLogin.focar(cor);
      if (R.Sons && R.Sons.abertura) R.Sons.abertura(0.9);
      setTimeout(function () {
        var clarao = document.createElement('div');
        clarao.className = 'clarao-setor';
        clarao.style.setProperty('--clarao-rgb', R.luzDoSetor(cor)[0]);
        document.body.appendChild(clarao);
        setTimeout(function () { clarao.remove(); }, 1300);
      }, 1500);
      setTimeout(function () {
        if (cenaLogin) { cenaLogin.parar(); cenaLogin = null; }
        aplicarCorSetor(eu(), true);
        ui.segurarRender = false; ui.erroLogin = ''; ui.modoLogin = 'entrar'; ui.tela = 'inicio';
        render();
        document.body.classList.add('app-entrando');
        setTimeout(function () { document.body.classList.remove('app-entrando'); }, 1400);
        var quem = eu();
        if (quem) R.toast('Bem-vindo, ' + R.primeiroNome(quem.nome) + '!', 'Você entrou como ' + setorDe(quem.setorId).nome + '.', {avatar: R.avatar(quem, 'sm')});
        lembrarEtapas();
        agendarDemonstracao();
      }, 1650);
    }).catch(function (erro) { falhar(traduzirErro(erro)); });
  }

  // ==========================================================================
  // TELA: INÍCIO — só o que precisa de atenção, sem gráficos
  // ==========================================================================
  function telaInicio(u) {
    var setor = setorDe(u.setorId);
    var recebidas = D.solicitacoes(u, 'recebidas'), enviadas = D.solicitacoes(u, 'enviadas');
    var abertasRec = ordenar(recebidas.filter(function (s) { return s.status !== 'resolvida'; }));
    var novas = recebidas.filter(function (s) { return s.status === 'aberta'; }).length;
    var comigo = recebidas.filter(function (s) { return s.responsavelId === u.id && s.status !== 'resolvida'; }).length;
    var esperando = enviadas.filter(function (s) { return s.status !== 'resolvida'; }).length;

    function resumo(icone, numero, legenda, tela, destaque) {
      return '<button class="resumo' + (destaque ? ' destaque' : '') + '" data-acao="ir" data-tela="' + tela + '">' +
        '<span class="icone-redondo">' + ic(icone) + '</span>' +
        '<span><span class="numero-grande" style="display:block">' + numero + '</span><span class="legenda-resumo" style="display:block">' + legenda + '</span></span>' +
        '<span class="seta">' + ic('seta-dir') + '</span></button>';
    }

    var atencao = abertasRec.slice(0, 7).map(function (s) {
      var origem = setorDe(s.setorOrigem), autor = D.usuario(s.autorId);
      return '<button class="linha-atencao" data-acao="abrir-solic" data-id="' + s.id + '">' +
        '<span class="marcador-prioridade ' + s.prioridade + '"></span>' +
        '<span class="info-linha"><span class="titulo-linha" style="display:block">' + esc(s.titulo) + '</span>' +
          '<span class="sub"><span class="numero">' + R.numero(s.numero) + '</span>' + R.chipSetor(origem.id) + '<span>' + esc(autor ? R.primeiroNome(autor.nome) : '') + '</span>' + idade(s.criadaEm) + '</span></span>' +
        R.chipStatus(s.status) + (s.prioridade === 'urgente' || s.prioridade === 'alta' ? R.chipPrioridade(s.prioridade) : '') +
      '</button>';
    }).join('');

    var urgentes = abertasRec.filter(function (s) { return s.prioridade === 'urgente'; }).length;
    return cabecalho(saudacaoDoDia() + ', <em>' + esc(R.primeiroNome(u.nome)) + '</em>', R.dataLonga(Date.now()) + ' · ' + esc(setor.nome) +
          (urgentes ? ' <button class="alerta-urgentes" data-acao="ir" data-tela="recebidas"><i></i>' + urgentes + (urgentes === 1 ? ' urgente esperando' : ' urgentes esperando') + '</button>' : ''),
        '<label class="busca"><input id="busca-inicio" type="search" placeholder="Buscar solicitação ou nota…" data-acao="buscar-inicio">' + ic('busca') + '<kbd>Ctrl K</kbd></label>') +
      '<div class="corpo" data-rolagem="inicio">' +
        '<div class="resumos">' +
          resumo('caixa', novas, novas === 1 ? 'nova para o ' + esc(setor.nome) : 'novas para o ' + esc(setor.nome), 'recebidas', novas > 0) +
          resumo('mao', comigo, 'com você agora', 'recebidas') +
          resumo('enviar', esperando, 'enviadas aguardando outros setores', 'enviadas') +
        '</div>' +
        '<div class="colunas-inicio">' +
          '<article class="cartao">' +
            '<div class="cartao-titulo-linha"><h3 class="cartao-titulo">Precisa da sua atenção</h3><span class="espaco"></span>' +
              (abertasRec.length ? '<button class="link" data-acao="ir" data-tela="recebidas">Ver todas (' + abertasRec.length + ')</button>' : '') + '</div>' +
            (atencao || vazio('Tudo em dia', 'Nenhuma solicitação aberta para o ' + esc(setor.nome) + '. Quando chegar uma, a luz avisa.', 'check', true)) +
          '</article>' +
          '<div style="display:flex;flex-direction:column;gap:14px">' +
            '<article class="cartao"><div class="cartao-titulo-linha"><h3 class="cartao-titulo">Últimas atividades</h3></div><div class="linha-do-tempo">' + atividades(u) + '</div></article>' +
            cartaoSemana(u) +
            '<article class="cartao" style="display:flex;align-items:center;gap:12px">' +
              '<span class="icone-canal cor-' + setor.cor + '">' + esc(setor.nome.slice(0, 2)) + '</span>' +
              '<div style="flex:1;min-width:0"><b style="font-weight:500">Canal do ' + esc(setor.nome) + '</b><div style="font-size:12px;color:var(--texto-fraco)">Recados rápidos para o seu setor</div></div>' +
              '<button class="botao" data-acao="abrir-conversa" data-id="setor-' + u.setorId + '">Abrir</button>' +
            '</article>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function atividades(u) {
    var itens = [];
    D.solicitacoes(u, 'todas').forEach(function (s) {
      var autor = D.usuario(s.autorId);
      if (s.autorId !== u.id) itens.push({em: s.criadaEm, quem: autor, s: s, texto: '<b>' + esc(autor ? R.primeiroNome(autor.nome) : 'Alguém') + '</b> pediu ao ' + esc(setorDe(s.setorDestino).nome) + ': ' + esc(s.titulo)});
      s.mensagens.forEach(function (m) {
        if (m.autorId === u.id) return;
        var quem = D.usuario(m.autorId);
        itens.push({em: m.em, quem: quem, s: s, texto: m.tipo === 'evento'
          ? esc(m.texto) + ' <span style="color:var(--texto-fraco)">' + R.numero(s.numero) + '</span>'
          : '<b>' + esc(quem ? R.primeiroNome(quem.nome) : '') + '</b> respondeu em ' + R.numero(s.numero) + ': “' + esc(m.texto.length > 70 ? m.texto.slice(0, 70) + '…' : m.texto) + '”'});
      });
    });
    itens.sort(function (a, b) { return b.em - a.em; });
    if (!itens.length) return '<p style="color:var(--texto-fraco);font-size:13px;margin:0">Nada por enquanto.</p>';
    return itens.slice(0, 6).map(function (a) {
      return '<button class="atividade" data-acao="abrir-solic" data-id="' + a.s.id + '" style="border:0;background:transparent;width:100%;text-align:left;cursor:pointer;color:inherit;padding-left:0;padding-right:0">' +
        R.avatar(a.quem, 'xs') + '<div style="min-width:0"><div class="texto">' + a.texto + '</div><div class="quando">' + R.quando(a.em) + '</div></div></button>';
    }).join('');
  }

  // ==========================================================================
  // TELAS: RECEBIDAS / ENVIADAS
  // ==========================================================================
  function filtrarLista(u) {
    var termo = ui.busca.trim().toLowerCase();
    return ordenar(D.solicitacoes(u, ui.tela).filter(function (s) {
      if (ui.status === 'abertas' && s.status === 'resolvida') return false;
      if (ui.status === 'resolvidas' && s.status !== 'resolvida') return false;
      if (!termo) return true;
      return [s.titulo, s.descricao, s.tipo, R.numero(s.numero), String(s.numero), s.nota.numero, s.nota.fornecedor]
        .join(' ').toLowerCase().indexOf(termo) >= 0;
    }));
  }

  // recibo de leitura: "Visto" (conversa a dois) ou "Visto por N" (canal / solicitação)
  function recibo(m, u, lidas) {
    var viram = Object.keys(lidas).filter(function (id) { return id !== u.id && lidas[id] >= m.em; });
    if (!viram.length) return '<div class="recibo">' + ic('check', 'icone-xs') + 'Enviada</div>';
    var texto = viram.length === 1 ? 'Visto' + (Object.keys(lidas).length > 2 ? ' por ' + esc(R.primeiroNome((D.usuario(viram[0]) || {}).nome || '')) : '') : 'Visto por ' + viram.length;
    return '<div class="recibo visto">' + ic('check', 'icone-xs') + ic('check', 'icone-xs segundo') + texto + '</div>';
  }
  function telaSolicitacoes(u) {
    var recebidas = ui.tela === 'recebidas', setor = setorDe(u.setorId);
    var todas = D.solicitacoes(u, ui.tela);
    var abertas = todas.filter(function (x) { return x.status !== 'resolvida'; }).length;
    var lista = filtrarLista(u);
    var s = ui.solicId ? D.solicitacao(ui.solicId) : null;
    if (s && !(recebidas ? s.setorDestino === u.setorId : s.setorOrigem === u.setorId)) s = null;

    function aba(valor, rotulo, total) {
      return '<button data-acao="filtro-status" data-valor="' + valor + '" class="' + (ui.status === valor ? 'ativo' : '') + '">' + rotulo +
        (total != null ? '<span class="qtd">' + total + '</span>' : '') + '</button>';
    }

    return cabecalho(recebidas ? 'Recebidas' : 'Enviadas',
        recebidas ? 'O que outros setores pediram para o ' + esc(setor.nome) + '.' : 'O que o ' + esc(setor.nome) + ' pediu para outros setores.',
        '<label class="busca"><input id="busca-solic" type="search" placeholder="Buscar por título, nota, fornecedor…" value="' + esc(ui.busca) + '" data-acao="buscar">' + ic('busca') + '<kbd>Ctrl K</kbd></label>') +
      '<div class="corpo dividido">' +
        '<div class="cartao coluna">' +
          '<div class="abas">' + aba('abertas', 'Abertas', abertas) + aba('resolvidas', 'Resolvidas', todas.length - abertas) + aba('todas', 'Todas') + '</div>' +
          '<div class="coluna-rolagem" data-rolagem="lista-' + ui.tela + '">' +
            (lista.length ? lista.map(function (x) { return itemSolic(x, u, x.id === ui.solicId); }).join('')
              : ui.busca ? vazio('Nada encontrado', 'Nenhuma solicitação com "' + esc(ui.busca) + '".', 'busca')
              : recebidas ? vazio(ui.status === 'abertas' ? 'Tudo em dia' : 'Nada por aqui', ui.status === 'abertas' ? 'Nenhum pedido aberto para o ' + esc(setor.nome) + '.' : '', 'check', ui.status === 'abertas')
              : vazio('Nada por aqui', 'Para pedir algo a outro setor, use <b>Nova solicitação</b>.', 'enviar')) +
          '</div>' +
        '</div>' +
        '<div class="cartao detalhe">' + (s ? detalheSolic(s, u)
          : vazio('Escolha uma solicitação', 'Clique em um item da lista para ver os detalhes, em que etapa está e conversar com o outro setor.<span class="dica-teclas"><kbd>↑</kbd><kbd>↓</kbd> andam pela lista</span>', 'caixa')) + '</div>' +
      '</div>';
  }

  // etapas: Nova → Em andamento → Resolvida ("aguardando" é uma pausa da etapa 2)
  function etapas(s) {
    var indice = {aberta: 0, andamento: 1, aguardando: 1, resolvida: 2}[s.status];
    function etapa(i, rotulo) {
      var classe = i < indice || s.status === 'resolvida' ? 'feita' : i === indice ? 'atual' + (s.status === 'aguardando' ? ' espera' : '') : '';
      return '<div class="etapa ' + classe + '"><i>' + (classe === 'feita' ? '✓' : '') + '</i>' + rotulo +
        (i === 1 && s.status === 'aguardando' ? ' <span class="nota-etapa">· aguardando retorno</span>' : '') + '</div>';
    }
    return '<div class="etapas">' + etapa(0, 'Nova') + '<span class="ligacao' + (indice >= 1 ? ' feita' : '') + '"></span>' +
      etapa(1, 'Em andamento') + '<span class="ligacao' + (indice >= 2 ? ' feita' : '') + '"></span>' + etapa(2, 'Resolvida') + '</div>';
  }

  // o próximo passo, explicado em palavras, com o botão certo
  function proximoPasso(s, u) {
    var souDestino = s.setorDestino === u.setorId;
    var origem = setorDe(s.setorOrigem), destino = setorDe(s.setorDestino);
    var resp = D.usuario(s.responsavelId), nomeResp = resp ? (resp.id === u.id ? 'Você' : R.primeiroNome(resp.nome)) : '';
    var titulo, texto, botoes = '';
    function botao(acao, valor, rotulo, icone, primario) {
      return '<button class="botao' + (primario ? ' primario' : '') + '" data-acao="' + acao + '" data-id="' + s.id + '"' + (valor ? ' data-valor="' + valor + '"' : '') + '>' + ic(icone, 'icone-sm') + rotulo + '</button>';
    }
    if (souDestino) {
      if (s.status === 'aberta') {
        titulo = 'Ninguém pegou ainda'; texto = 'Assuma para o ' + esc(origem.nome) + ' saber que você está cuidando.';
        botoes = botao('assumir', '', 'Assumir', 'mao', true);
      } else if (s.status === 'andamento') {
        titulo = nomeResp + (nomeResp === 'Você' ? ' está cuidando' : ' está cuidando disso'); texto = 'Precisa de algo do ' + esc(origem.nome) + '? Peça abaixo. Terminou? Marque como resolvida.';
        botoes = botao('mudar-status', 'aguardando', 'Pedir informação', 'chat') + botao('mudar-status', 'resolvida', 'Marcar como resolvida', 'check', true);
      } else if (s.status === 'aguardando') {
        titulo = 'Esperando o ' + esc(origem.nome); texto = 'Quando responderem, a solicitação volta para "Em andamento" sozinha.';
        botoes = botao('mudar-status', 'andamento', 'Retomar', 'trocar') + botao('mudar-status', 'resolvida', 'Marcar como resolvida', 'check', true);
      } else {
        titulo = 'Resolvida' + (resp ? ' por ' + esc(resp.nome) : ''); texto = 'Se precisar mexer de novo, reabra.';
        botoes = botao('mudar-status', 'aberta', 'Reabrir', 'trocar');
      }
    } else {
      if (s.status === 'aberta') { titulo = 'Enviada ao ' + esc(destino.nome); texto = 'Aguardando alguém do ' + esc(destino.nome) + ' assumir. Você recebe um aviso quando andar.'; }
      else if (s.status === 'andamento') { titulo = esc(nomeResp || destino.nome) + ' está cuidando'; texto = 'Você será avisado quando for resolvida.'; }
      else if (s.status === 'aguardando') { titulo = 'O ' + esc(destino.nome) + ' precisa de você'; texto = 'Responda na conversa abaixo para a solicitação andar.'; }
      else { titulo = 'Resolvida'; texto = 'O problema voltou? Reabra e o ' + esc(destino.nome) + ' é avisado.'; botoes = botao('mudar-status', 'aberta', 'Reabrir', 'trocar'); }
    }
    if (souDestino && s.status !== 'resolvida') botoes = botao('repassar', '', 'Repassar', 'trocar') + botoes;
    var tom = s.status === 'resolvida' ? 'ok' : s.status === 'aguardando' ? 'espera' : s.status === 'andamento' ? 'andando' : 'novo';
    var iconeTom = {ok: 'check', espera: 'alerta', andando: 'mao', novo: 'luz'}[tom];
    return '<div class="proximo-passo tom-' + tom + '"><span class="icone-passo">' + ic(iconeTom, 'icone-sm') + '</span><div class="texto"><b>' + titulo + '</b>' + texto + '</div>' + botoes + '</div>';
  }

  function detalheSolic(s, u) {
    var autor = D.usuario(s.autorId), responsavel = D.usuario(s.responsavelId);
    var souDestino = s.setorDestino === u.setorId;
    var outro = setorDe(souDestino ? s.setorOrigem : s.setorDestino);
    return '<div class="detalhe-rolagem cor-' + outro.cor + ' estado-' + s.status + '" data-rolagem="detalhe-' + s.id + '">' +
        '<div class="topo-detalhe"><div class="detalhe-meta"><span class="numero">' + R.numero(s.numero) + '</span>' + (s.tipo ? '<span>· ' + esc(s.tipo) + '</span>' : '') +
          '<span style="flex:1"></span>' + R.chipPrioridade(s.prioridade) + '</div>' +
        '<h2 class="detalhe-titulo selecionavel">' + esc(s.titulo) + '</h2>' +
        '<div class="rota">' + R.avatar(autor, 'xs') + '<b style="color:var(--texto);font-weight:500">' + esc(autor ? autor.nome : '—') + '</b>' +
          R.chipSetor(s.setorOrigem) + ic('seta-dir', 'icone-sm') + R.chipSetor(s.setorDestino) + '<span>· ' + R.quando(s.criadaEm) + '</span></div></div>' +
        etapas(s) + proximoPasso(s, u) +
        R.TiposSolicitacao.detalheHTML(s, (ui.copiados[s.id] || {})) +
        (s.descricao ? '<p class="descricao-solic">' + esc(s.descricao) + '</p>' : '') +
        (s.anexos && s.anexos.length ? '<div class="secao-titulo">Imagens anexadas</div>' + R.Anexos.galeriaHTML(s.anexos, 's:' + s.id) : '') +
        '<div class="ficha">' +
          '<div><span>Responsável</span><b>' + (responsavel ? esc(responsavel.nome) : 'Ninguém ainda') + '</b></div>' +
          '<div><span>Nota</span><b>' + esc(s.nota.numero || '—') + '</b></div>' +
          '<div><span>Fornecedor</span><b title="' + esc(s.nota.fornecedor) + '">' + esc(s.nota.fornecedor || '—') + '</b></div>' +
          '<div><span>Aberta em</span><b>' + new Date(s.criadaEm).toLocaleDateString('pt-BR') + ' ' + R.hora(s.criadaEm) + '</b></div>' +
        '</div>' +
        '<div class="secao-titulo">Conversa com o ' + esc(outro.nome) + '</div>' +
        '<div class="mensagens">' + mensagensHTML(s.mensagens, u, true, null, s.lidas) + '</div>' +
      '</div>' +
      '<div class="rodape-compositor">' + respostasRapidas(s, souDestino) + compositor('solic:' + s.id, 'Escreva para o ' + outro.nome + '…') + '</div>';
  }

  // frases prontas que preenchem a caixa de texto (não enviam sozinhas)
  var RESPOSTAS_RAPIDAS = {
    destino: ['Recebido, já estou vendo.', 'Pode me mandar o XML ou a foto da nota?', 'Resolvido, pode conferir.'],
    origem: ['Obrigado!', 'Segue a informação em anexo.', 'Alguma novidade?']
  };
  function respostasRapidas(s, souDestino) {
    if (s.status === 'resolvida') return '';
    var lista = RESPOSTAS_RAPIDAS[souDestino ? 'destino' : 'origem'];
    return '<div class="respostas-rapidas">' + lista.map(function (t) {
      return '<button type="button" class="resposta-rapida" data-acao="resposta-rapida" data-alvo="solic:' + s.id + '" data-valor="' + esc(t) + '">' + esc(t) + '</button>';
    }).join('') + '</div>';
  }

  // repassar: para um colega do setor ou encaminhar para outro setor (caiu no lugar errado)
  function abrirRepassar(id) {
    var s = D.solicitacao(id), u = eu();
    if (!s) return;
    var colegas = D.membros(s.setorDestino).filter(function (m) { return m.id !== s.responsavelId; });
    var setores = D.setores().filter(function (x) { return x.id !== s.setorDestino && x.id !== s.setorOrigem; });
    R.abrirModal(cabecalhoModal('trocar', 'Repassar ' + R.numero(s.numero)) +
      '<div style="max-height:60vh;overflow:auto">' +
      '<div class="rotulo grupo-titulo" style="margin-top:0">Para alguém do ' + esc(setorDe(s.setorDestino).nome) + '</div>' +
      (colegas.length ? colegas.map(function (m) {
        return '<button class="pessoa" data-acao="repassar-pessoa" data-id="' + s.id + '" data-valor="' + m.id + '">' + R.avatar(m, 'sm', true) +
          '<div class="info"><div class="nome">' + esc(m.id === u.id ? m.nome + ' (você)' : m.nome) + '</div><div class="sub">' + esc(m.cargo || '') + '</div></div></button>';
      }).join('') : '<p class="sem-itens">Ninguém mais no setor.</p>') +
      '<div class="rotulo grupo-titulo">Caiu no setor errado? Encaminhe</div>' +
      setores.map(function (x) {
        return '<button class="pessoa" data-acao="encaminhar-setor" data-id="' + s.id + '" data-valor="' + x.id + '"><span class="icone-canal cor-' + x.cor + '">' + esc(x.nome.slice(0, 2)) + '</span>' +
          '<div class="info"><div class="nome">' + esc(x.nome) + '</div><div class="sub">' + esc(x.descricao || '') + '</div></div></button>';
      }).join('') +
      '</div>', {classe: 'estreito'});
  }

  function explicarModoLocal() {
    R.abrirModal(cabecalhoModal('alerta', 'Os dados estão só neste computador') +
      '<p style="color:var(--texto-suave);line-height:1.55;margin:0 0 10px">O ReqAW está no <b>modo de demonstração</b>: cada computador (e cada navegador) guarda as próprias solicitações. ' +
      'Por isso uma pessoa de outro setor, em outra máquina, <b>não vê nem consegue assumir</b> o que você envia daqui.</p>' +
      '<p style="color:var(--texto-suave);line-height:1.55;margin:0">Para todos os setores verem as mesmas solicitações em tempo real, o app precisa ser ligado ao servidor (Supabase). Depois disso este aviso some.</p>' +
      '<div class="modal-rodape"><button class="botao primario" data-acao="fechar-modal">Entendi</button></div>', {classe: 'estreito'});
  }

  // ---------- mensagens (solicitação e chat) ----------
  function mensagensHTML(lista, u, mostrarAutor, digitandoId, lidas) {
    if (!lista.length && !digitandoId) return '<div class="conversa-vazia"><span class="icone-conversa-vazia">' + ic('chat') + '</span><b>Nenhuma mensagem ainda</b><span>Escreva abaixo para começar a conversa.</span></div>';
    var html = '', diaAnterior = null, anterior = null;
    // "Visto" só embaixo da última mensagem minha
    var ultimaMinha = null;
    lista.forEach(function (m) { if (m.autorId === u.id && m.tipo !== 'evento') ultimaMinha = m; });
    lista.forEach(function (m) {
      var dia = new Date(m.em).toDateString();
      if (dia !== diaAnterior) { html += '<div class="separador-dia">' + R.dia(m.em) + '</div>'; diaAnterior = dia; anterior = null; }
      if (m.tipo === 'evento') { html += '<div class="evento-sistema">' + esc(m.texto) + ' · ' + R.hora(m.em) + '</div>'; anterior = null; return; }
      var autor = D.usuario(m.autorId), minha = m.autorId === u.id;
      var seguida = anterior && anterior.autorId === m.autorId && m.em - anterior.em < 5 * 60000;
      html += '<div class="mensagem' + (minha ? ' minha' : '') + (seguida ? ' seguida' : '') + '">' +
        (minha ? '' : R.avatar(autor, 'xs')) +
        '<div class="bolha">' +
          (!minha && !seguida && mostrarAutor ? '<div class="autor">' + esc(autor ? autor.nome : '—') + '</div>' : '') +
          R.Anexos.galeriaHTML(m.anexos, 'm:' + m.id) +
          (m.texto ? '<span class="mensagem-texto">' + esc(m.texto) + '</span>' : '') + '<span class="hora">' + R.hora(m.em) + '</span>' +
        '</div></div>';
      anterior = m;
      if (minha && lidas && m === ultimaMinha) html += recibo(m, u, lidas);
    });
    if (digitandoId) {
      html += '<div class="mensagem">' + R.avatar(D.usuario(digitandoId), 'xs') + '<div class="bolha digitando"><i></i><i></i><i></i></div></div>';
    }
    return html;
  }
  function compositor(alvo, dica) {
    var id = 'compositor-' + alvo.replace(/[^a-z0-9-]/gi, '-');
    return '<div class="zona-compositor" data-zona-anexo="' + alvo + '">' + R.Anexos.pendentesHTML(alvo) +
      '<form class="compositor" data-form="enviar" data-alvo="' + alvo + '">' + R.Anexos.botaoHTML(alvo) +
      '<textarea id="' + id + '" rows="1" data-auto data-rascunho="' + alvo + '" placeholder="' + esc(dica) + '">' + esc(ui.rascunhos[alvo] || '') + '</textarea>' +
      '<button class="botao icone-so primario" type="submit" title="Enviar (Enter)">' + ic('enviar') + '</button></form>' +
      '<div class="dica-compositor">Enter envia · Shift+Enter pula linha · Ctrl+V cola imagem</div></div>';
  }

  // ==========================================================================
  // TELA: CONVERSAS
  // ==========================================================================
  function nomeConversa(c, u) {
    if (c.tipo === 'setor') return setorDe(c.setorId).nome;
    var outro = D.usuario(c.participantes.filter(function (id) { return id !== u.id; })[0]);
    return outro ? outro.nome : 'Conversa';
  }
  function iconeConversa(c, u) {
    if (c.tipo === 'setor') { var s = setorDe(c.setorId); return '<span class="icone-canal cor-' + s.cor + '">' + esc(s.nome.slice(0, 2)) + '</span>'; }
    return R.avatar(D.usuario(c.participantes.filter(function (id) { return id !== u.id; })[0]), '', true);
  }
  function itemConversa(c, u, ativo) {
    var ultima = c.mensagens[c.mensagens.length - 1], naoLidas = D.naoLidasConversa(c, u);
    var previa = '';
    if (ultima) {
      var autor = D.usuario(ultima.autorId);
      previa = (ultima.autorId === u.id ? 'Você: ' : (c.tipo === 'setor' && autor ? R.primeiroNome(autor.nome) + ': ' : '')) + (ultima.texto || (ultima.anexos && ultima.anexos.length ? 'Imagem' : ''));
    }
    return '<button class="item-conversa' + (ativo ? ' ativo' : '') + (naoLidas ? ' nao-lida' : '') + '" data-acao="abrir-conversa" data-id="' + c.id + '">' +
      iconeConversa(c, u) +
      '<div class="info"><div class="nome">' + esc(nomeConversa(c, u)) + '</div>' +
        '<div class="previa">' + esc(previa || 'Sem mensagens') + '</div></div>' +
      '<div class="lado">' + (ultima ? R.quando(ultima.em) : '') + (naoLidas ? '<span class="contador">' + naoLidas + '</span>' : '') + '</div>' +
    '</button>';
  }

  function telaChat(u) {
    var conversas = D.conversas(u);
    if (!ui.conversaId || !D.conversa(ui.conversaId)) ui.conversaId = 'setor-' + u.setorId;
    var c = D.conversa(ui.conversaId);
    var canais = conversas.filter(function (x) { return x.tipo === 'setor'; });
    var diretas = conversas.filter(function (x) { return x.tipo === 'direta'; });

    var cabeca = '';
    if (c) {
      if (c.tipo === 'setor') {
        var s = setorDe(c.setorId), membros = D.membros(c.setorId);
        cabeca = iconeConversa(c, u) + '<div class="info"><div class="nome">Canal do ' + esc(s.nome) + '</div><div class="sub">' + membros.length + ' pessoa' + (membros.length === 1 ? '' : 's') + ' · todos do setor veem</div></div>' +
          '<div class="pilha-avatares">' + membros.slice(0, 4).map(function (m) { return R.avatar(m, 'sm'); }).join('') + '</div>';
      } else {
        var outro = D.usuario(c.participantes.filter(function (id) { return id !== u.id; })[0]);
        cabeca = R.avatar(outro, '', true) + '<div class="info"><div class="nome">' + esc(outro ? outro.nome : '') + '</div>' +
          '<div class="sub">' + (outro ? '<span class="presenca ' + esc(outro.status || 'disponivel') + '"><i></i>' + (D.STATUS_PERFIL[outro.status] || D.STATUS_PERFIL.disponivel).nome + '</span> · ' + esc((outro.cargo ? outro.cargo + ' · ' : '') + setorDe(outro.setorId).nome) : '') + '</div></div>' +
          (outro ? '<button class="botao" data-acao="ver-pessoa" data-id="' + outro.id + '">' + ic('usuario', 'icone-sm') + 'Ver perfil</button>' : '');
      }
    }

    return cabecalho('Conversas', 'Recados rápidos, sem abrir solicitação.',
        '<button class="botao" data-acao="nova-conversa">' + ic('mais') + 'Conversar com alguém</button>') +
      '<div class="corpo dividido">' +
        '<div class="cartao coluna"><div class="coluna-rolagem" data-rolagem="lista-conversas">' +
          '<div class="rotulo grupo-titulo" style="margin-top:0">Canais dos setores</div>' + canais.map(function (x) { return itemConversa(x, u, x.id === ui.conversaId); }).join('') +
          '<div class="rotulo grupo-titulo">Mensagens diretas</div>' + (diretas.length ? diretas.map(function (x) { return itemConversa(x, u, x.id === ui.conversaId); }).join('')
            : '<p style="color:var(--texto-fraco);font-size:13px;margin:4px">Nenhuma ainda.</p>') +
        '</div></div>' +
        '<div class="cartao detalhe">' + (c ?
          '<div class="cabeca-conversa">' + cabeca + '</div>' +
          '<div class="detalhe-rolagem" data-rolagem="chat-' + c.id + '" data-grudar-fim><div class="mensagens">' + mensagensHTML(c.mensagens, u, c.tipo === 'setor', ui.digitando[c.id], c.lidas) + '</div></div>' +
          '<div class="rodape-compositor">' + compositor('chat:' + c.id, 'Mensagem para ' + (c.tipo === 'setor' ? 'o canal do ' : '') + nomeConversa(c, u) + '…') + '</div>'
          : vazio('Escolha uma conversa', '', 'chat')) + '</div>' +
      '</div>';
  }

  // ==========================================================================
  // TELA: SETORES
  // ==========================================================================
  // abertas com o setor, tempo médio para resolver e quem está disponível
  function numerosSetor(s, membros) {
    var todas = D.todasSolicitacoes().filter(function (x) { return x.setorDestino === s.id; });
    var abertas = todas.filter(function (x) { return x.status !== 'resolvida'; }).length;
    var feitas = todas.filter(function (x) { return x.status === 'resolvida'; });
    var media = feitas.length ? feitas.reduce(function (t, x) { return t + (x.atualizadaEm - x.criadaEm); }, 0) / feitas.length : 0;
    var mediaTxt = !media ? '—' : media < 3600000 ? Math.max(1, Math.round(media / 60000)) + ' min' : media < 86400000 ? Math.round(media / 3600000) + ' h' : Math.round(media / 86400000) + ' dias';
    var online = membros.filter(function (m) { return (m.status || 'disponivel') === 'disponivel'; }).length;
    return '<div class="numeros-setor">' +
      '<div><b>' + abertas + '</b><span>abertas</span></div>' +
      '<div><b>' + mediaTxt + '</b><span>resolve em média</span></div>' +
      '<div><b>' + online + '<small>/' + membros.length + '</small></b><span>disponíveis</span></div>' +
      '<i class="carga" style="--carga:' + Math.min(100, abertas * 12) + '%;--cor-carga:' + R.luzDoSetor(s.cor)[0] + '" title="Fila do setor"></i></div>';
  }
  function telaSetores(u) {
    return cabecalho('Setores', 'Quem cuida do quê, e com quem falar.') +
      '<div class="corpo" data-rolagem="setores"><div class="grade-setores">' +
      D.setores().map(function (s) {
        var membros = D.membros(s.id), meu = s.id === u.setorId;
        return '<article class="cartao cartao-setor cor-' + s.cor + '">' +
          '<div class="cabeca"><span class="icone-canal cor-' + s.cor + '">' + esc(s.nome.slice(0, 2)) + '</span><h3>' + esc(s.nome) + '</h3>' +
            '<span style="flex:1"></span>' + (meu ? '<span class="chip">Seu setor</span>' : '') + '</div>' +
          '<p>' + esc(s.descricao) + '</p>' + numerosSetor(s, membros) +
          '<div class="lista">' + membros.map(function (m) {
            return '<button class="pessoa" data-acao="ver-pessoa" data-id="' + m.id + '">' + R.avatar(m, 'sm', true) +
              '<div class="info"><div class="nome">' + esc(m.nome) + '</div><div class="sub">' + esc(m.cargo || '') + '</div></div></button>';
          }).join('') + '</div>' +
          '<div class="acoes-cartao">' +
            '<button class="botao" data-acao="abrir-conversa" data-id="setor-' + s.id + '">' + ic('chat', 'icone-sm') + 'Canal</button>' +
            (meu ? '' : '<button class="botao primario" data-acao="nova-solicitacao" data-setor="' + s.id + '">' + ic('mais', 'icone-sm') + 'Pedir ao ' + esc(s.nome) + '</button>') +
          '</div>' +
        '</article>';
      }).join('') + '</div></div>';
  }

  // ==========================================================================
  // TELA: PERFIL
  // ==========================================================================
  function opcoesSetor(selecionado) {
    return '<option value="">Escolha…</option>' + D.setores().map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === selecionado ? ' selected' : '') + '>' + esc(s.nome) + '</option>';
    }).join('');
  }
  // o setor só é escolhido ao criar a conta; depois aparece fixo (só o administrador muda)
  function camposPerfil(p, criando) {
    p = p || {};
    var setor = D.setor(p.setorId) || {};
    return '<div class="formulario">' +
      '<label class="campo inteiro"><span>Nome completo</span><input class="entrada" name="nome" value="' + esc(p.nome) + '" required maxlength="80"></label>' +
      (criando
        ? '<label class="campo"><span>Setor</span><select class="entrada" name="setorId" required>' + opcoesSetor(p.setorId) + '</select></label>'
        : '<div class="campo"><span>Setor</span><div class="setor-fixo">' + R.chipSetor(p.setorId) + '<small>Definido no cadastro da conta</small></div></div>') +
      '<label class="campo"><span>Cargo / função</span><input class="entrada" name="cargo" value="' + esc(p.cargo) + '" maxlength="60"></label>' +
      '<label class="campo"><span>Ramal</span><input class="entrada" name="ramal" value="' + esc(p.ramal) + '" maxlength="10"></label>' +
      '<label class="campo"><span>Telefone / WhatsApp</span><input class="entrada" name="telefone" value="' + esc(p.telefone) + '" maxlength="20"></label>' +
      '<label class="campo inteiro"><span>E-mail</span><input class="entrada" name="email" type="email" value="' + esc(p.email) + '" maxlength="120"></label>' +
      '<label class="campo inteiro"><span>Sobre você</span><textarea class="entrada" name="sobre" maxlength="300" placeholder="O que você faz, quando falar com você…">' + esc(p.sobre) + '</textarea></label>' +
    '</div>';
  }
  // cópia para a área de transferência (com reserva para navegadores antigos)
  function copiarTexto(texto) {
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(texto).catch(function () { copiarAntigo(texto); }); return; }
    copiarAntigo(texto);
  }
  function copiarAntigo(texto) {
    var area = document.createElement('textarea');
    area.value = texto; area.style.position = 'fixed'; area.style.opacity = '0';
    document.body.appendChild(area); area.select();
    try { document.execCommand('copy'); } catch (e) {}
    area.remove();
  }
  // lembra o que cada um já copiou (por solicitação, neste aparelho)
  function marcarCopiado(solicId, chaves) {
    if (!solicId) return;
    var mapa = ui.copiados[solicId] = ui.copiados[solicId] || {};
    chaves.forEach(function (c) { mapa[c] = true; });
    try { localStorage.setItem('reqaw:copiados', JSON.stringify(ui.copiados)); } catch (e) {}
    render();
  }

  function lerFormulario(form) {
    var dados = {};
    Array.prototype.forEach.call(form.elements, function (el) { if (el.name) dados[el.name] = el.value.trim(); });
    return dados;
  }

  function telaPerfil(u) {
    var p = D.preferencias();
    function interruptor(chave, titulo, texto) {
      return '<label class="preferencia"><div class="info"><b>' + titulo + '</b><span>' + texto + '</span></div>' +
        '<span class="interruptor"><input type="checkbox" data-preferencia="' + chave + '"' + (p[chave] ? ' checked' : '') + '><i></i></span></label>';
    }
    return cabecalho('Seu perfil', 'Como os outros setores veem você.') +
      '<div class="corpo" data-rolagem="perfil"><div class="grade-perfil">' +
        '<div style="display:flex;flex-direction:column;gap:14px">' +
          '<article class="cartao cartao-identidade">' +
            '<div class="foto-editavel">' + R.avatar(u, 'xl') +
              '<label class="trocar-foto" title="Trocar foto">' + ic('camera', 'icone-sm') + '<input type="file" accept="image/*" data-acao="foto" hidden></label></div>' +
            '<h2>' + esc(u.nome) + '</h2><div class="cargo">' + esc(u.cargo || '') + '</div>' +
            '<div style="margin:14px 0">' + R.chipSetor(u.setorId) + '</div>' +
            '<div class="segmentado" role="group" aria-label="Status">' + Object.keys(D.STATUS_PERFIL).map(function (st) {
              return '<button data-acao="status-perfil" data-valor="' + st + '" class="' + (u.status === st ? 'ativo' : '') + '">' + D.STATUS_PERFIL[st].nome + '</button>';
            }).join('') + '</div>' +
            (u.foto ? '<div style="margin-top:14px"><button class="botao" data-acao="remover-foto">' + ic('fechar', 'icone-sm') + 'Remover foto</button></div>' : '') +
          '</article>' +
          '<article class="cartao">' +
            '<div class="cartao-topo"><span class="rotulo">Avisos</span></div>' +
            interruptor('som', 'Som', 'Toca um som quando chega solicitação ou mensagem.') +
            interruptor('avisoPC', 'Aviso na área de trabalho', 'Mostra a luz no canto da tela com o ReqAW minimizado.') +
            '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">' +
              '<button class="botao" data-acao="testar-aviso" data-valor="nova">' + ic('luz', 'icone-sm') + 'Testar aviso</button>' +
              '<button class="botao" data-acao="rever-abertura">' + ic('play', 'icone-sm') + 'Rever abertura</button>' +
            '</div>' +
          '</article>' +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:14px">' +
          '<form class="cartao" data-form="perfil">' +
            '<div class="cartao-topo"><h3 class="cartao-titulo">Informações</h3></div>' + camposPerfil(u) +
            '<div class="modal-rodape" style="margin-top:20px"><button class="botao primario" type="submit">' + ic('check', 'icone-sm') + 'Salvar perfil</button></div>' +
          '</form>' +
          '<article class="cartao">' +
            '<div class="cartao-topo"><span class="rotulo">Aparência</span></div>' +
            '<div class="temas">' + R.Temas.lista.map(function (t) {
              var m = t.miniatura;
              return '<button class="tema-opcao' + (p.tema === t.id ? ' ativo' : '') + '" data-acao="tema" data-valor="' + t.id + '">' +
                '<span class="miniatura" style="background:' + m[0] + '"><i style="background:' + m[1] + '"></i><b style="background:' + m[2] + '"></b>' +
                (t.id === 'automatico' ? '<em style="background:' + m[1] + '"></em>' : '') + '</span>' + t.nome + '</button>';
            }).join('') + '</div>' +
            '<div class="preferencia" style="margin-top:8px"><div class="info"><b>Cor da luz do aviso</b><span>A luz que desce quando chega uma solicitação.</span></div>' +
              '<div class="segmentado"><button data-acao="feixe" data-valor="limao" class="' + (p.feixe !== 'ambar' ? 'ativo' : '') + '">Limão</button>' +
              '<button data-acao="feixe" data-valor="ambar" class="' + (p.feixe === 'ambar' ? 'ativo' : '') + '">Âmbar</button></div></div>' +
            (D.demonstracao() ? '<div class="preferencia"><div class="info"><b>Dados de demonstração</b><span>Apaga tudo o que foi feito e volta ao exemplo inicial.</span></div>' +
              '<button class="botao" data-acao="reiniciar-demo">' + ic('trocar', 'icone-sm') + 'Reiniciar</button></div>' : '') +
          '</article>' +
        '</div>' +
        configAvisosHTML() +
      '</div></div>';
  }

  // ---------- onde os avisos aparecem (salvo na conta) ----------
  // a miniatura representa uma tela de 1600 × 900; as contas seguem as do aviso.js
  function geometriaMini(tipo, conf) {
    var mensagem = tipo === 'mensagem', e = conf.escala;
    var w = (mensagem ? 330 : 396) * e / 1600 * 100, h = (mensagem ? 64 : 290) * e / 900 * 100;
    var topo = mensagem ? 0 : 104 * e / 900 * 100, mx = 18 / 1600 * 100, my = 18 / 900 * 100, barra = 7;
    return {w: w, h: h, left: mx + conf.x * Math.max(0, 100 - w - 2 * mx), top: my + topo + conf.y * Math.max(0, 100 - h - topo - 2 * my - barra),
      livreX: 100 - w - 2 * mx, livreY: 100 - h - topo - 2 * my - barra, mx: mx, my: my + topo};
  }
  function estiloMini(tipo, conf) {
    var g = geometriaMini(tipo, conf);
    return 'left:' + g.left.toFixed(2) + '%;top:' + g.top.toFixed(2) + '%;width:' + g.w.toFixed(2) + '%;height:' + g.h.toFixed(2) + '%';
  }
  function configAvisosHTML() {
    var lay = R.Aviso.layout(), qual = ui.editandoAviso || 'solicitacao', c = lay[qual];
    function mini(tipo) {
      return '<div class="mini-aviso ' + tipo + (tipo === qual ? ' editando' : '') + '" data-mini="' + tipo + '" style="' + estiloMini(tipo, lay[tipo]) + '">' +
        (tipo === qual ? '<span class="rotulo-mini">Arraste</span>' : '') + '</div>';
    }
    var cantos = [[0, 0], [.5, 0], [1, 0], [0, 1], [.5, 1], [1, 1]].map(function (p) {
      var ativo = Math.abs(c.x - p[0]) < .02 && Math.abs(c.y - p[1]) < .02;
      return '<button type="button" data-acao="canto-aviso" data-x="' + p[0] + '" data-y="' + p[1] + '" class="' + (ativo ? 'ativo' : '') + '" title="' +
        (p[1] ? 'Embaixo' : 'Em cima') + (p[0] === 0 ? ', à esquerda' : p[0] === 1 ? ', à direita' : ', no meio') + '"></button>';
    }).join('');
    var testes = qual === 'mensagem'
      ? '<button class="botao" data-acao="testar-aviso" data-valor="mensagem">Mensagem</button>'
      : '<button class="botao" data-acao="testar-aviso" data-valor="nova" data-prioridade="normal">Nova</button>' +
        '<button class="botao" data-acao="testar-aviso" data-valor="nova" data-prioridade="urgente">Urgente</button>' +
        '<button class="botao" data-acao="testar-aviso" data-valor="andamento">Em andamento</button>' +
        '<button class="botao" data-acao="testar-aviso" data-valor="aguardando">Precisa de você</button>' +
        '<button class="botao" data-acao="testar-aviso" data-valor="resolvida">Resolvida</button>';
    return '<article class="cartao" style="grid-column:1/-1">' +
      '<div class="cartao-topo"><span class="rotulo">Onde os avisos aparecem</span>' +
        '<div class="segmentado"><button data-acao="posicao-aviso" data-valor="solicitacao" class="' + (qual === 'solicitacao' ? 'ativo' : '') + '">Solicitações</button>' +
        '<button data-acao="posicao-aviso" data-valor="mensagem" class="' + (qual === 'mensagem' ? 'ativo' : '') + '">Mensagens</button></div></div>' +
      '<div class="config-avisos">' +
        '<div class="tela-mini" id="tela-mini"><i class="grade-guia"></i>' + mini(qual === 'mensagem' ? 'solicitacao' : 'mensagem') + mini(qual) + '</div>' +
        '<div class="controles">' +
          '<div><span class="rotulo-controle">Lugares rápidos</span><div class="cantos-rapidos">' + cantos + '</div></div>' +
          '<div><span class="rotulo-controle">Tamanho</span><div class="controle-tamanho">' +
            '<input type="range" min="80" max="130" step="5" value="' + Math.round(c.escala * 100) + '" data-tamanho-aviso>' +
            '<output id="saida-tamanho">' + Math.round(c.escala * 100) + '%</output></div></div>' +
          '<div><span class="rotulo-controle">Ver como fica</span><div class="testes-aviso">' + testes + '</div></div>' +
          '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><button class="botao" data-acao="padrao-aviso">' + ic('trocar', 'icone-sm') + 'Voltar ao padrão</button>' +
            '<small style="color:var(--texto-fraco)">Salvo na sua conta: vale em qualquer computador em que você entrar.</small></div>' +
        '</div>' +
      '</div>' +
    '</article>';
  }
  // grava a posição/tamanho do aviso que está sendo editado (null = volta ao padrão)
  function salvarLayoutAviso(mudanca, soVer) {
    var u = eu(); if (!u) return;
    var qual = ui.editandoAviso || 'solicitacao';
    var novo = JSON.parse(JSON.stringify(R.Aviso.layout()));
    if (mudanca === null) novo[qual] = JSON.parse(JSON.stringify(R.Aviso.PADRAO[qual]));
    else Object.assign(novo[qual], mudanca);
    R.Aviso.configurar(novo);
    if (soVer) return novo;
    D.salvarPerfil({id: u.id, avisos: novo});
    return novo;
  }
  // arrastar o aviso dentro da tela em miniatura
  function arrastarMini(e) {
    var mini = e.target.closest && e.target.closest('.mini-aviso.editando');
    if (!mini || e.button !== 0) return;
    e.preventDefault();
    var tela = document.getElementById('tela-mini'), caixa = tela.getBoundingClientRect(), qual = ui.editandoAviso || 'solicitacao';
    var inicio = mini.getBoundingClientRect(), dx = e.clientX - inicio.left, dy = e.clientY - inicio.top;
    var conf = Object.assign({}, R.Aviso.layout()[qual]), g = geometriaMini(qual, conf);
    tela.classList.add('arrastando');
    function mover(ev) {
      var esq = (ev.clientX - dx - caixa.left) / caixa.width * 100, cima = (ev.clientY - dy - caixa.top) / caixa.height * 100;
      conf.x = Math.max(0, Math.min(1, (esq - g.mx) / g.livreX));
      conf.y = Math.max(0, Math.min(1, (cima - g.my) / g.livreY));
      // perto de um canto/meio: encaixa
      [0, .5, 1].forEach(function (v) { if (Math.abs(conf.x - v) < .04) conf.x = v; if (Math.abs(conf.y - v) < .04) conf.y = v; });
      mini.setAttribute('style', estiloMini(qual, conf));
      salvarLayoutAviso({x: conf.x, y: conf.y}, true);
    }
    function soltar() {
      document.removeEventListener('mousemove', mover);
      document.removeEventListener('mouseup', soltar);
      tela.classList.remove('arrastando');
      salvarLayoutAviso({x: conf.x, y: conf.y});
    }
    document.addEventListener('mousemove', mover);
    document.addEventListener('mouseup', soltar);
  }
  // aviso de exemplo (configurações): mostra como cada momento aparece
  function testarAviso(tipo, prioridade) {
    var u = eu(); if (!u) return;
    var p = D.preferencias(), som = p.som && !ocupado();
    var outros = D.usuarios().filter(function (x) { return x.setorId !== u.setorId; });
    var autor = outros[Math.floor(Math.random() * outros.length)] || u, setor = setorDe(autor.setorId);
    var base = {autorNome: autor.nome, autorFoto: autor.foto && autor.foto.length < 300000 ? autor.foto : '', autorIniciais: R.iniciais(autor.nome), setorNome: setor.nome, setorCor: setor.cor};
    if (tipo === 'mensagem') {
      R.Aviso.mensagem(Object.assign(base, {conversaId: 'setor-' + u.setorId, canal: '', texto: 'É assim que chega uma mensagem. Mude o lugar e o tamanho como preferir!'}),
        {som: som, aoAbrir: function () {}});
      return;
    }
    var exemplos = {
      nova: ['Cadastrar 3 códigos de produto', '123123 · 512351 · 88231'],
      andamento: ['Alteração de CFOP do produto 382003', ''],
      aguardando: ['Falta o número único do pedido', 'Pode mandar o número para eu seguir?'],
      resolvida: ['IPI de 3,25% cadastrado no produto 382003', '']
    };
    var ex = exemplos[tipo] || exemplos.nova, prio = prioridade || 'normal';
    R.Aviso.mostrar(Object.assign(base, {id: null, numero: '#Exemplo', titulo: ex[0], resumo: ex[1], tipo: 'Exemplo', tipoAviso: tipo,
      prioridade: prio, prioridadeNome: D.PRIORIDADES[prio].nome}), {som: som, aoAbrir: function () {}});
  }

  // ==========================================================================
  // MODAIS
  // ==========================================================================
  function cabecalhoModal(icone, titulo) {
    return '<div class="modal-cabecalho"><span class="icone-redondo" style="color:var(--primaria-forte)">' + ic(icone) + '</span><h3>' + titulo + '</h3>' +
      '<button class="mais-opcoes" data-acao="fechar-modal" title="Fechar (Esc)">' + ic('fechar') + '</button></div>';
  }

  // passo 2: o que pedir ao setor escolhido
  function areaTipo(setorId, tipoId) {
    if (!setorId) return '<span><i class="passo-numero">2</i>O que você precisa?</span><p class="dica-passo">Escolha o setor acima para ver o que dá para pedir.</p><input type="hidden" name="tipoId" value="">';
    return '<span><i class="passo-numero">2</i>O que você precisa do ' + esc(setorDe(setorId).nome) + '?</span>' +
      '<div class="escolha-tipos">' + R.TiposSolicitacao.escolhaHTML(setorId, tipoId) + '</div><input type="hidden" name="tipoId" value="' + esc(tipoId || '') + '">';
  }
  // passo 3: os campos do tipo escolhido ("Outros" = título e detalhes livres)
  function areaCampos(setorId, tipoId) {
    var tipo = R.TiposSolicitacao.obter(setorId, tipoId);
    if (!tipo) return '';
    var opc = ' <i class="opcional">(opcional)</i>';
    if (tipo.livre) {
      return '<span><i class="passo-numero">3</i>Descreva o pedido</span><div class="formulario sub-formulario">' +
        '<label class="campo inteiro"><span>Título</span><input class="entrada" name="titulo" maxlength="120" placeholder="Ex.: NCM errado no produto 10452"></label>' +
        '<label class="campo inteiro"><span>Detalhes' + opc + '</span><textarea class="entrada" name="descricao" maxlength="2000" placeholder="O que está acontecendo e o que você precisa que façam…"></textarea></label>' +
        '<label class="campo"><span>Nº da nota' + opc + '</span><input class="entrada" name="notaNumero" maxlength="20"></label>' +
        '<label class="campo"><span>Fornecedor' + opc + '</span><input class="entrada" name="notaFornecedor" maxlength="120"></label></div>';
    }
    return '<span><i class="passo-numero">3</i>' + esc(tipo.nome) + '</span><div class="formulario sub-formulario">' + R.TiposSolicitacao.camposHTML(tipo) +
      '<label class="campo inteiro"><span>Observação' + opc + '</span><textarea class="entrada" name="descricao" rows="2" maxlength="2000" placeholder="Algo a mais que eles precisem saber?"></textarea></label></div>';
  }
  function areaAnexosNova() {
    return '<span>Imagens <i class="opcional">(opcional) — anexe, cole com Ctrl+V ou arraste</i></span>' +
      '<div class="anexos-nova">' + R.Anexos.pendentesHTML('nova') + R.Anexos.botaoHTML('nova', 'Anexar imagem') + '</div>';
  }
  function trocarArea(id, html) {
    var el = document.getElementById(id); if (!el) return;
    el.innerHTML = html;
    el.classList.remove('surgindo'); void el.offsetWidth; el.classList.add('surgindo');
  }

  function abrirNovaSolicitacao(setorPadrao) {
    var u = eu(); if (!u) return;
    R.Anexos.limpar('nova');
    var setores = D.setores().filter(function (s) { return s.id !== u.setorId; });
    R.abrirModal(
      cabecalhoModal('enviar', 'Nova solicitação') +
      '<form data-form="nova-solicitacao" data-zona-anexo="nova" class="urg-normal"><div class="formulario">' +
        '<div class="campo inteiro"><span><i class="passo-numero">1</i>Para qual setor?</span><div class="escolha-setores">' + setores.map(function (s) {
          return '<button type="button" class="cor-' + s.cor + (s.id === setorPadrao ? ' ativo' : '') + '" data-acao="escolher-setor" data-valor="' + s.id + '">' +
            '<b><i class="ponto-setor"></i>' + esc(s.nome) + '</b><span>' + esc(s.descricao || '') + '</span></button>';
        }).join('') + '</div><input type="hidden" name="setorDestino" value="' + esc(setorPadrao || '') + '"></div>' +
        '<div class="campo inteiro" id="area-tipo">' + areaTipo(setorPadrao, null) + '</div>' +
        '<div class="campo inteiro" id="area-campos"></div>' +
        '<div class="campo inteiro" id="area-anexos">' + areaAnexosNova() + '</div>' +
        '<div class="campo inteiro"><span>Urgência</span><div class="segmentado seletor-urgencia" style="display:flex">' + ['baixa', 'normal', 'alta', 'urgente'].map(function (p) {
          return '<button type="button" style="flex:1" data-acao="escolher-prioridade" data-valor="' + p + '" class="' + (p === 'normal' ? 'ativo' : '') + '">' + D.PRIORIDADES[p].nome + '</button>';
        }).join('') + '</div><input type="hidden" name="prioridade" value="normal"><p class="dica-urgencia">' + R.Urgencia.DICAS.normal + '</p></div>' +
      '</div>' +
      '<p class="erro-form" style="color:var(--erro);margin:12px 0 0;min-height:1em"></p>' +
      '<div class="modal-rodape"><button type="button" class="botao" data-acao="fechar-modal">Cancelar</button>' +
        '<button class="botao primario" type="submit">' + ic('enviar', 'icone-sm') + 'Enviar solicitação</button></div></form>'
    );
  }

  function abrirPessoa(id) {
    var u = eu(), p = D.usuario(id); if (!p) return;
    var setor = D.setor(p.setorId) || {};
    var status = D.STATUS_PERFIL[p.status] || {nome: '', classe: ''};
    function linha(icone, rotulo, valor) {
      return valor ? '<div class="preferencia"><span class="icone-redondo">' + ic(icone, 'icone-sm') + '</span><div class="info"><span>' + rotulo + '</span><b class="selecionavel">' + esc(valor) + '</b></div></div>' : '';
    }
    R.abrirModal(
      '<div style="text-align:right;margin:-8px -8px 0"><button class="mais-opcoes" data-acao="fechar-modal">' + ic('fechar') + '</button></div>' +
      '<div style="text-align:center"><div class="foto-editavel">' + R.avatar(p, 'xl') + '</div>' +
        '<h2 style="margin:16px 0 2px;font-weight:500">' + esc(p.nome) + '</h2><div style="color:var(--texto-suave)">' + esc(p.cargo || '') + '</div>' +
        '<div style="display:flex;gap:6px;justify-content:center;margin:14px 0">' + R.chipSetor(p.setorId) + '<span class="chip ' + status.classe + '"><i class="ponto"></i>' + status.nome + '</span></div>' +
        (p.sobre ? '<p style="color:var(--texto-suave);line-height:1.5;margin:0 auto 8px;max-width:340px">' + esc(p.sobre) + '</p>' : '') +
      '</div>' +
      '<div style="margin-top:8px">' + linha('telefone', 'Ramal', p.ramal) + linha('telefone', 'Telefone', p.telefone) + linha('email', 'E-mail', p.email) + '</div>' +
      (u && p.id !== u.id ? '<div class="modal-rodape">' +
        (p.setorId !== u.setorId ? '<button class="botao" data-acao="nova-solicitacao" data-setor="' + p.setorId + '">' + ic('mais', 'icone-sm') + 'Solicitar ao ' + esc(setor.nome || '') + '</button>' : '') +
        '<button class="botao primario" data-acao="conversar-com" data-id="' + p.id + '">' + ic('chat', 'icone-sm') + 'Conversar</button></div>' : ''),
      {classe: 'estreito'}
    );
  }

  function abrirNovaConversa() {
    var u = eu();
    R.abrirModal(cabecalhoModal('chat', 'Nova conversa') +
      '<div style="max-height:60vh;overflow:auto">' + D.setores().map(function (s) {
        var membros = D.membros(s.id).filter(function (m) { return m.id !== u.id; });
        if (!membros.length) return '';
        return '<div class="rotulo grupo-titulo">' + esc(s.nome) + '</div>' + membros.map(function (m) {
          return '<button class="pessoa" data-acao="conversar-com" data-id="' + m.id + '">' + R.avatar(m, 'sm', true) +
            '<div class="info"><div class="nome">' + esc(m.nome) + '</div><div class="sub">' + esc(m.cargo || '') + '</div></div></button>';
        }).join('');
      }).join('') + '</div>', {classe: 'estreito'});
  }

  function abrirCriarPerfil() {
    R.abrirModal(cabecalhoModal('usuario', 'Criar perfil') +
      '<form data-form="novo-perfil">' + camposPerfil({}, true) +
      '<div class="modal-rodape"><button type="button" class="botao" data-acao="fechar-modal">Cancelar</button>' +
      '<button class="botao primario" type="submit">Criar e entrar</button></div></form>');
  }

  function confirmar(titulo, texto, rotulo, aoConfirmar) {
    R.abrirModal(cabecalhoModal('alerta', titulo) + '<p style="color:var(--texto-suave);line-height:1.5;margin:0">' + texto + '</p>' +
      '<div class="modal-rodape"><button class="botao" data-acao="fechar-modal">Cancelar</button><button class="botao primario" id="confirmar-acao">' + rotulo + '</button></div>',
      {classe: 'estreito', aoMontar: function (m) { m.querySelector('#confirmar-acao').addEventListener('click', function () { R.fecharModal(); aoConfirmar(); }); }});
  }

  // ==========================================================================
  // AÇÕES
  // ==========================================================================
  function abrirSolicitacao(id) {
    var s = D.solicitacao(id), u = eu();
    if (!s || !u) return;
    ui.tela = s.setorOrigem === u.setorId && s.setorDestino !== u.setorId ? 'enviadas' : 'recebidas';
    ui.solicId = id;
    ui.status = s.status === 'resolvida' ? 'resolvidas' : 'abertas';
    ui.busca = '';
    R.fecharModal(true);
    render();
  }

  // ---------- aviso com a luz ----------
  // tipoAviso: nova | andamento | aguardando | resolvida | aberta (reaberta)
  // a luz tem a cor do setor de quem agiu
  function avisarSolicitacao(s, tipoAviso, autorId) {
    tipoAviso = tipoAviso || 'nova';
    var autor = D.usuario(autorId || s.autorId), p = D.preferencias();
    var setor = D.setor(autor ? autor.setorId : s.setorOrigem) || {nome: '', cor: 'info'};
    var dados = {
      id: s.id, numero: R.numero(s.numero), titulo: s.titulo, resumo: tipoAviso === 'nova' ? (R.TiposSolicitacao.resumo(s) || s.descricao) : '', tipo: s.tipo, tipoAviso: tipoAviso,
      prioridade: s.prioridade, prioridadeNome: (D.PRIORIDADES[s.prioridade] || {}).nome || '', urgente: s.prioridade === 'urgente', layout: R.Aviso.layout(),
      autorNome: autor ? autor.nome : 'Alguém', autorFoto: autor && autor.foto && autor.foto.length < 300000 ? autor.foto : '',
      autorIniciais: R.iniciais(autor && autor.nome), setorNome: setor.nome, setorCor: setor.cor,
      som: p.som && !ocupado(), tema: raiz.getAttribute('data-tema'), feixe: p.feixe
    };
    var focado = document.hasFocus() && document.visibilityState === 'visible';
    if (nativo && !focado) {
      if (p.avisoPC) nativo.notificarPC(dados);
      return;
    }
    // a luz só existe aqui: no aviso da solicitação que chegou
    R.Aviso.mostrar(dados, {som: p.som && !ocupado(), aoAbrir: abrirSolicitacao});
  }

  // ---------- aviso de mensagem: bolha com "blop" ----------
  function avisarMensagem(c, m) {
    var autor = D.usuario(m.autorId), setor = setorDe(autor ? autor.setorId : ''), p = D.preferencias();
    var dados = {
      conversaId: c.id, texto: m.texto || (m.anexos && m.anexos.length ? (m.anexos.length === 1 ? 'Enviou uma imagem' : 'Enviou ' + m.anexos.length + ' imagens') : ''), canal: c.tipo === 'setor' ? setorDe(c.setorId).nome : '',
      autorNome: autor ? autor.nome : 'Alguém', autorFoto: autor && autor.foto && autor.foto.length < 300000 ? autor.foto : '',
      autorIniciais: R.iniciais(autor && autor.nome), setorNome: setor.nome, setorCor: setor.cor,
      som: p.som && !ocupado(), tema: raiz.getAttribute('data-tema'), layout: R.Aviso.layout()
    };
    var focado = document.hasFocus() && document.visibilityState === 'visible';
    if (nativo && !focado) { if (p.avisoPC && nativo.notificarChat) nativo.notificarChat(dados); return; }
    R.Aviso.mensagem(dados, {som: p.som && !ocupado(), aoAbrir: function (id) { ui.tela = 'chat'; ui.conversaId = id; R.fecharModal(true); render(); }});
  }

  // guarda a etapa já vista de cada solicitação para avisar quando mudar
  var etapaVista = {};
  function lembrarEtapas() { D.todasSolicitacoes().forEach(function (s) { etapaVista[s.id] = s.status; }); }
  function aoMudarEtapa(s) {
    var u = eu(), antes = etapaVista[s.id];
    etapaVista[s.id] = s.status;
    if (!u || antes === undefined || antes === s.status) return;
    var eventos = s.mensagens.filter(function (m) { return m.tipo === 'evento'; });
    var autorId = s.ultimoAutorId || (eventos.length ? eventos[eventos.length - 1].autorId : null);
    if (!autorId || autorId === u.id) return;
    var souOrigem = s.setorOrigem === u.setorId && s.setorDestino !== u.setorId;
    var souDestino = s.setorDestino === u.setorId;
    if (souOrigem && (s.status === 'andamento' || s.status === 'aguardando' || s.status === 'resolvida')) avisarSolicitacao(s, s.status, autorId);
    else if (souDestino && s.status === 'aberta' && antes === 'resolvida') avisarSolicitacao(s, 'aberta', autorId);
  }

  // ---------- demonstração (modo local) ----------
  var MODELOS = {
    cadastro:    [['Alteração de cadastro', 'Fornecedor com CNPJ desatualizado', 'O fornecedor mudou de razão social. Precisamos atualizar antes de lançar a próxima nota.']],
    compras:     [['Divergência no pedido', 'Preço da nota acima do pedido', 'A nota veio R$ 0,42 acima por unidade. Pode confirmar se houve reajuste?']],
    financeiro:  [['Pagamento / boleto', 'Boleto sem nota lançada', 'Chegou um boleto da Transportadora Rápida e não achamos a nota de frete.']],
    recebimento: [['Problema para lançar nota', 'Mercadoria chegou com nota cancelada', 'A nota 33.120 consta como cancelada na SEFAZ, mas o caminhão está aqui.']],
    ti:          [['Acesso ou sistema', 'Atualização do Sankhya hoje às 18h', 'Vamos atualizar o sistema. Precisamos que vocês salvem os lançamentos até as 17h50.']],
    fiscal:      [['Problema para lançar nota', 'TOP sem CFOP de devolução', 'Preciso lançar uma devolução e a TOP não aceita o CFOP 5202.']]
  };
  var RESPOSTAS = ['Certo, vou ver agora.', 'Pode deixar comigo!', 'Já te retorno em 5 minutos.', 'Obrigado pelo aviso!', 'Confirmado, segue normal.', 'Vou checar com o fornecedor e te falo.'];

  function simularChegada(prioridade) {
    var u = eu(); if (!u) return;
    var candidatos = D.usuarios().filter(function (x) { return x.setorId !== u.setorId; });
    var autor = candidatos[Math.floor(Math.random() * candidatos.length)];
    if (!autor) return;
    var modelo = (MODELOS[autor.setorId] || MODELOS.cadastro)[0];
    D.criarSolicitacao({
      setorDestino: u.setorId, tipo: modelo[0], titulo: modelo[1], descricao: modelo[2],
      prioridade: prioridade || (Math.random() < .3 ? 'urgente' : 'alta'),
      notaNumero: String(Math.floor(Math.random() * 90000 + 10000)).replace(/(\d{2})(\d{3})/, '$1.$2'), notaFornecedor: ''
    }, autor);
  }
  function agendarDemonstracao() {
    // só agenda com alguém logado; uma vez por sessão
    if (!D.demonstracao() || !eu()) return;
    try { if (sessionStorage.getItem('reqaw:demo-avisou')) return; sessionStorage.setItem('reqaw:demo-avisou', '1'); } catch (e) {}
    setTimeout(function () { if (eu()) simularChegada('alta'); }, 6000);
    setTimeout(function () {
      var u = eu(); if (!u) return;
      var outros = D.usuarios().filter(function (x) { return x.setorId !== u.setorId; });
      var quem = outros[Math.floor(Math.random() * outros.length)];
      if (quem) D.receberComo(D.conversaDireta(u.id, quem.id).id, quem, 'Oi! Conseguiu ver aquela nota que te mandei?');
    }, 16000);
  }
  // na demonstração o setor de destino assume e depois resolve o que você pediu
  function andarDemonstracao(s) {
    if (!D.demonstracao()) return;
    var membros = D.membros(s.setorDestino);
    var quem = membros[Math.floor(Math.random() * membros.length)];
    if (!quem) return;
    setTimeout(function () {
      var atual = D.solicitacao(s.id);
      if (atual && atual.status === 'aberta') D.atualizarSolicitacao(s.id, {responsavelId: quem.id, status: 'andamento'}, quem, R.primeiroNome(quem.nome) + ' assumiu');
    }, 5000);
    setTimeout(function () {
      var atual = D.solicitacao(s.id);
      if (atual && atual.status === 'andamento') D.atualizarSolicitacao(s.id, {status: 'resolvida'}, quem, R.primeiroNome(quem.nome) + ' marcou como resolvida');
    }, 14000);
  }
  function responderDemonstracao(conversa, u) {
    if (!D.demonstracao()) return;
    var candidatos = conversa.tipo === 'direta'
      ? conversa.participantes.filter(function (id) { return id !== u.id; })
      : D.membros(conversa.setorId).map(function (m) { return m.id; }).filter(function (id) { return id !== u.id; });
    if (!candidatos.length) return;
    var quem = candidatos[Math.floor(Math.random() * candidatos.length)];
    setTimeout(function () {
      ui.digitando[conversa.id] = quem; agendarRender();
      setTimeout(function () {
        delete ui.digitando[conversa.id];
        D.receberComo(conversa.id, D.usuario(quem), RESPOSTAS[Math.floor(Math.random() * RESPOSTAS.length)]);
      }, 1400 + Math.random() * 1200);
    }, 700);
  }

  // ---------- cliques ----------
  function aoClicar(e) {
    var alvo = e.target.closest('[data-acao]');
    if (ui.menuStatus && !e.target.closest('.menu-status, .trocar-status')) { ui.menuStatus = false; render(); }
    if (ui.centralAberta && !e.target.closest('.central-avisos, .botao-sino')) { ui.centralAberta = false; if (!(alvo && alvo.getAttribute('data-acao') === 'abrir-solic')) render(); }
    // foto: escuta direto no campo, porque o redesenho ao voltar do seletor de arquivos
    // tiraria o campo da página antes do "change" chegar ao documento
    if (alvo && alvo.tagName === 'INPUT' && alvo.getAttribute('data-acao') === 'foto') { alvo.onchange = trocarFoto; return; }
    if (alvo && alvo.tagName === 'INPUT' && alvo.getAttribute('data-acao') === 'anexar') {
      alvo.onchange = function () { R.Anexos.adicionar(this.getAttribute('data-alvo-anexo'), this.files); this.value = ''; };
      return;
    }
    if (!alvo || alvo.tagName === 'INPUT') return;
    var acao = alvo.getAttribute('data-acao'), valor = alvo.getAttribute('data-valor'), id = alvo.getAttribute('data-id');
    var u = eu();
    switch (acao) {
      case 'ir':
        var destino = alvo.getAttribute('data-tela');
        if (destino !== ui.tela) { ui.status = 'abertas'; ui.busca = ''; }
        ui.tela = destino;
        R.fecharModal(true); render(); break;
      case 'tema':
        R.Temas.trocarComOnda(valor, alvo, function () {
          D.salvarPreferencias({tema: valor});
          var topoLogin = document.querySelector('.login-topo'); if (topoLogin) topoLogin.innerHTML = botaoTema();
        });
        break;
      case 'ver-senha':
        var campoSenha = alvo.parentNode.querySelector('input');
        var mostrar = campoSenha.type === 'password';
        campoSenha.type = mostrar ? 'text' : 'password';
        alvo.innerHTML = ic(mostrar ? 'olho-fechado' : 'olho', 'icone-sm');
        alvo.title = mostrar ? 'Esconder senha' : 'Mostrar senha';
        break;
      case 'demo-email':
        var formDemo = alvo.closest('form');
        formDemo.querySelector('[name=email]').value = alvo.getAttribute('data-email');
        formDemo.querySelector('[name=senha]').value = 'reqaw';
        formDemo.querySelector('.botao-login').focus();
        break;
      case 'feixe': D.salvarPreferencias({feixe: valor}); break;
      case 'entrar':
        D.entrarComPerfil(id); ui.tela = 'inicio';
        var quem = D.usuario(id);
        R.toast('Bem-vindo, ' + R.primeiroNome(quem.nome) + '!', 'Você entrou como ' + (D.setor(quem.setorId) || {}).nome, {avatar: R.avatar(quem, 'sm')});
        agendarDemonstracao();
        break;
      case 'sair': if (R.Aviso.fecharTodos) R.Aviso.fecharTodos(); D.sair(); ui.tela = 'inicio'; ui.solicId = null; ui.conversaId = null; break;
      case 'criar-perfil': abrirCriarPerfil(); break;
      case 'alternar-login':
        ui.modoLogin = ui.modoLogin === 'entrar' ? 'cadastrar' : 'entrar'; ui.erroLogin = '';
        var caixa = document.getElementById('login-caixa'); if (caixa) caixa.innerHTML = formularioLogin();
        break;
      case 'nova-solicitacao': R.fecharModal(true); abrirNovaSolicitacao(alvo.getAttribute('data-setor')); break;
      case 'abrir-solic': abrirSolicitacao(id); break;
      case 'filtro-status': ui.status = valor; render(); break;
      case 'assumir':
        var sa = D.solicitacao(id);
        D.atualizarSolicitacao(id, {responsavelId: u.id, status: sa.status === 'aberta' ? 'andamento' : sa.status}, u, R.primeiroNome(u.nome) + ' assumiu');
        break;
      case 'repassar': abrirRepassar(id); break;
      case 'repassar-pessoa':
        var sr = D.solicitacao(id), novo = D.usuario(valor);
        if (!sr || !novo) break;
        R.fecharModal(true);
        D.atualizarSolicitacao(id, {responsavelId: novo.id, status: sr.status === 'aberta' ? 'andamento' : sr.status}, u,
          novo.id === u.id ? R.primeiroNome(u.nome) + ' assumiu' : R.primeiroNome(u.nome) + ' repassou para ' + R.primeiroNome(novo.nome));
        R.toast('Repassada', novo.id === u.id ? 'Agora está com você.' : R.primeiroNome(novo.nome) + ' foi avisado.', {icone: 'trocar'});
        break;
      case 'encaminhar-setor':
        var se = D.solicitacao(id), de = setorDe(se && se.setorDestino), para = setorDe(valor);
        if (!se) break;
        R.fecharModal(true);
        D.atualizarSolicitacao(id, {setorDestino: valor, responsavelId: null, status: 'aberta'}, u,
          R.primeiroNome(u.nome) + ' encaminhou do ' + de.nome + ' para o ' + para.nome);
        ui.solicId = null;
        R.toast('Encaminhada ao ' + para.nome, 'Ela saiu das suas recebidas e o ' + para.nome + ' foi avisado.', {icone: 'enviar'});
        render();
        break;
      case 'resposta-rapida':
        var caixa = document.querySelector('textarea[data-rascunho="' + alvo.getAttribute('data-alvo') + '"]');
        if (!caixa) break;
        caixa.value = caixa.value ? caixa.value.replace(/\s*$/, ' ') + valor : valor;
        ui.rascunhos[alvo.getAttribute('data-alvo')] = caixa.value;
        caixa.dispatchEvent(new Event('input', {bubbles: true}));
        caixa.focus(); caixa.setSelectionRange(caixa.value.length, caixa.value.length);
        break;
      case 'modo-local': explicarModoLocal(); break;
      case 'mudar-status':
        var sm = D.solicitacao(id);
        if (!sm || sm.status === valor) break;
        var mudancas = {status: valor};
        if (!sm.responsavelId && sm.setorDestino === u.setorId && valor !== 'aberta') mudancas.responsavelId = u.id;
        D.atualizarSolicitacao(id, mudancas, u, R.primeiroNome(u.nome) + (valor === 'aberta' && sm.status === 'resolvida' ? ' reabriu a solicitação'
          : valor === 'aguardando' ? ' pediu uma informação' : valor === 'andamento' ? ' retomou' : ' marcou como ' + D.STATUS[valor].nome.toLowerCase()));
        if (valor === 'aguardando') { var campoResp = document.querySelector('.rodape-compositor textarea'); if (campoResp) campoResp.focus(); }
        break;
      case 'abrir-conversa': ui.tela = 'chat'; ui.conversaId = id; R.fecharModal(true); render(); break;
      case 'nova-conversa': abrirNovaConversa(); break;
      case 'conversar-com':
        var c = D.conversaDireta(u.id, id);
        ui.tela = 'chat'; ui.conversaId = c.id; R.fecharModal(true); render();
        var campo = document.querySelector('.compositor textarea'); if (campo) campo.focus();
        break;
      case 'ver-pessoa': abrirPessoa(id); break;
      case 'fechar-modal': R.fecharModal(); break;
      case 'escolher-setor':
        alvo.parentNode.querySelectorAll('button').forEach(function (b) { b.classList.toggle('ativo', b === alvo); });
        alvo.closest('.campo').querySelector('input[name=setorDestino]').value = valor;
        trocarArea('area-tipo', areaTipo(valor, null));
        trocarArea('area-campos', '');
        break;
      case 'escolher-tipo':
        alvo.parentNode.querySelectorAll('button').forEach(function (b) { b.classList.toggle('ativo', b === alvo); });
        alvo.closest('.campo').querySelector('input[name=tipoId]').value = valor;
        var setorEscolhido = alvo.closest('form').querySelector('input[name=setorDestino]').value;
        trocarArea('area-campos', areaCampos(setorEscolhido, valor));
        var primeiroCampo = document.querySelector('#area-campos input, #area-campos textarea');
        if (primeiroCampo) primeiroCampo.focus();
        break;
      case 'tipo-linha-mais':
        var formTipo = alvo.closest('form');
        R.TiposSolicitacao.adicionarLinha(alvo, formTipo.querySelector('input[name=setorDestino]').value, formTipo.querySelector('input[name=tipoId]').value);
        break;
      case 'remover-anexo': R.Anexos.remover(alvo.getAttribute('data-alvo-anexo'), +valor); break;
      case 'ver-imagem': R.Anexos.abrirDaGaleria(alvo.getAttribute('data-chave'), valor); break;
      case 'tipo-linha-menos': R.TiposSolicitacao.removerLinha(alvo); break;
      case 'copiar':
        copiarTexto(alvo.getAttribute('data-texto'));
        marcarCopiado(ui.solicId, [alvo.getAttribute('data-chave')]);
        R.toast('Copiado', alvo.getAttribute('data-texto'), {icone: 'check'});
        break;
      case 'copiar-todos':
        copiarTexto(alvo.getAttribute('data-texto'));
        marcarCopiado(ui.solicId, alvo.getAttribute('data-chaves').split('|'));
        var qtd = alvo.getAttribute('data-texto').split('\n').length;
        R.toast(qtd + (qtd === 1 ? ' código copiado' : ' códigos copiados'), 'Um por linha, pronto para colar.', {icone: 'check'});
        break;
      case 'central': abrirCentral(); break;
      case 'atalhos': abrirAtalhos(); break;
      case 'escolher-prioridade':
        alvo.parentNode.querySelectorAll('button').forEach(function (b) { b.classList.toggle('ativo', b === alvo); });
        alvo.closest('.campo').querySelector('input[name=prioridade]').value = valor;
        R.Urgencia.marcar(alvo.closest('form'), valor);
        break;
      case 'menu-status': ui.menuStatus = !ui.menuStatus; render(); break;
      case 'status-perfil':
        ui.menuStatus = false; statusAutomatico = false;
        D.salvarPerfil({id: u.id, status: valor});
        R.toast('Status: ' + D.STATUS_PERFIL[valor].nome, valor === 'ocupado' ? 'Os avisos continuam chegando, mas sem som.' : valor === 'ausente' ? 'Os outros setores veem que você saiu.' : 'Você recebe os avisos normalmente.', {icone: 'check'});
        break;
      case 'remover-foto': D.salvarPerfil({id: u.id, foto: ''}); break;
      case 'testar-aviso': testarAviso(valor || 'nova', alvo.getAttribute('data-prioridade')); break;
      case 'posicao-aviso': ui.editandoAviso = valor; render(); break;
      case 'canto-aviso': salvarLayoutAviso({x: +alvo.getAttribute('data-x'), y: +alvo.getAttribute('data-y')}); break;
      case 'padrao-aviso': salvarLayoutAviso(null); break;
      case 'rever-abertura':
        R.Abertura.exibir();
        break;
      case 'reiniciar-demo':
        confirmar('Reiniciar a demonstração?', 'Todas as solicitações, mensagens e perfis criados neste computador serão apagados e o exemplo inicial volta.', 'Reiniciar', function () {
          R.ProvedorLocal.reiniciar(); D.sair(); location.reload();
        });
        break;
    }
  }

  // ---------- formulários ----------
  function aoEnviar(e) {
    var form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    var tipo = form.getAttribute('data-form'), u = eu(), dados = lerFormulario(form);
    if (tipo === 'enviar') {
      var alvo = form.getAttribute('data-alvo'), campo = form.querySelector('textarea'), texto = campo.value;
      var anexos = R.Anexos.pendentes(alvo).slice();
      if (!texto.trim() && !anexos.length) return;
      R.Anexos.limpar(alvo);
      ui.rascunhos[alvo] = '';
      campo.value = '';
      var partes = alvo.split(':');
      if (partes[0] === 'solic') {
        var sr = D.solicitacao(partes[1]);
        D.responderSolicitacao(partes[1], u, texto, anexos);
        // quem pediu respondeu o que faltava: a solicitação volta a andar
        if (sr && sr.status === 'aguardando' && sr.setorOrigem === u.setorId) D.atualizarSolicitacao(sr.id, {status: 'andamento'}, u, R.primeiroNome(u.nome) + ' respondeu · voltou para em andamento');
      }
      else { D.enviarMensagem(partes[1], u, texto, anexos); responderDemonstracao(D.conversa(partes[1]), u); }
    } else if (tipo === 'nova-solicitacao') {
      var erro = form.querySelector('.erro-form');
      if (!dados.setorDestino) { erro.textContent = 'Escolha para qual setor vai a solicitação.'; return; }
      var tipoEscolhido = R.TiposSolicitacao.obter(dados.setorDestino, dados.tipoId);
      if (!tipoEscolhido) { erro.textContent = 'Escolha o que você precisa.'; return; }
      dados.tipo = tipoEscolhido.nome;
      dados.anexos = R.Anexos.pendentes('nova').slice();
      if (tipoEscolhido.livre) {
        if (!dados.titulo) { erro.textContent = 'Dê um título curto para a solicitação.'; return; }
      } else {
        var lido = R.TiposSolicitacao.ler(form, tipoEscolhido);
        if (lido.erro) { erro.textContent = lido.erro; return; }
        dados.titulo = R.TiposSolicitacao.titulo(tipoEscolhido, lido.valores);
        dados.dados = {tipoId: tipoEscolhido.id, valores: lido.valores};
        if (lido.valores.nota) dados.notaNumero = lido.valores.nota;
        if (lido.valores.empresa) dados.notaFornecedor = lido.valores.empresa;
      }
      if (form.classList.contains('enviando')) return;
      form.classList.add('enviando');
      erro.textContent = '';
      // primeiro o efeito da urgência, depois a solicitação sai de verdade
      R.Urgencia.enviar(dados.prioridade, form.querySelector('button[type=submit]'), form.closest('.modal')).then(function () {
        var s = D.criarSolicitacao(dados, u);
        R.Anexos.limpar('nova');
        etapaVista[s.id] = s.status;
        andarDemonstracao(s);
        R.fecharModal();
        ui.tela = 'enviadas'; ui.status = 'abertas'; ui.busca = ''; ui.solicId = s.id;
        render();
        var textos = {baixa: 'Sem pressa: o ', normal: 'O ', alta: 'Prioridade alta: o ', urgente: 'URGENTE: o '};
        R.toast('Solicitação ' + R.numero(s.numero) + ' enviada', (textos[s.prioridade] || 'O ') + (D.setor(s.setorDestino) || {}).nome + ' foi avisado agora.', {icone: s.prioridade === 'urgente' ? 'alerta' : 'enviar'});
      });
    } else if (tipo === 'perfil') {
      if (!dados.nome) return;
      delete dados.setorId;   // o setor não muda pelo perfil
      dados.id = u.id;
      D.salvarPerfil(dados).then(function () { R.toast('Perfil salvo', 'Suas informações foram atualizadas.'); });
    } else if (tipo === 'novo-perfil') {
      if (!dados.nome || !dados.setorId) return;
      D.salvarPerfil(dados).then(function (novo) {
        R.fecharModal();
        D.entrarComPerfil(novo.id); ui.tela = 'perfil';
        R.toast('Perfil criado', 'Agora coloque sua foto.', {icone: 'camera'});
      });
    } else if (tipo === 'login' || tipo === 'cadastro') {
      enviarLogin(form, tipo, dados);
    }
  }
  function traduzirErro(erro) {
    var m = String(erro && erro.message || erro);
    if (/invalid login/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/not confirmed/i.test(m)) return 'Confirme o seu e-mail antes de entrar.';
    if (/already registered/i.test(m)) return 'Este e-mail já tem conta.';
    if (/network|fetch/i.test(m)) return 'Sem conexão com o servidor.';
    return m;
  }

  function ajustarAltura(campo) { campo.style.height = 'auto'; campo.style.height = Math.min(campo.scrollHeight, 140) + 'px'; }

  // ==========================================================================
  // EVENTOS
  // ==========================================================================
  // "Ocupado": os avisos chegam, mas sem som
  function ocupado() { var u = eu(); return !!(u && u.status === "ocupado"); }

  // troca a foto do perfil (reduz para 320 px e salva)
  function trocarFoto(e) {
    var campo = e.target, u = eu(), arquivo = campo.files && campo.files[0];
    campo.onchange = null;
    if (!arquivo || !u) return;
    R.prepararFoto(arquivo).then(function (dataUrl) { return D.salvarFoto(u.id, dataUrl); })
      .then(function () { R.toast('Foto atualizada', 'Ficou ótima!', {avatar: R.avatar(eu(), 'sm')}); })
      .catch(function (erro) { R.toast('Não deu certo', erro.message, {icone: 'alerta'}); });
  }

  // ausente automático: 10 min sem mexer → "Ausente"; ao voltar → "Disponível"
  // (só volta sozinho se foi o sistema que mudou; status escolhido à mão é respeitado)
  var statusAutomatico = false, ultimoMovimento = Date.now();
  function vigiarPresenca() {
    ['mousemove', 'keydown', 'mousedown', 'wheel'].forEach(function (tipo) {
      document.addEventListener(tipo, function () {
        ultimoMovimento = Date.now();
        var u = eu();
        if (statusAutomatico && u && u.status === 'ausente') { statusAutomatico = false; D.salvarPerfil({id: u.id, status: 'disponivel'}); }
      }, {passive: true});
    });
    setInterval(function () {
      var u = eu();
      if (u && u.status === 'disponivel' && Date.now() - ultimoMovimento > 10 * 60 * 1000) {
        statusAutomatico = true; D.salvarPerfil({id: u.id, status: 'ausente'});
      }
    }, 30 * 1000);
  }

  function ligarEventos() {
    vigiarPresenca();
    R.Anexos.aoMudar = function (alvo) {
      if (alvo === 'nova') { var area = document.getElementById('area-anexos'); if (area) area.innerHTML = areaAnexosNova(); return; }
      agendarRender();
    };
    document.addEventListener('click', aoClicar);
    document.addEventListener('mousedown', arrastarMini);
    document.addEventListener('submit', aoEnviar);
    document.addEventListener('input', function (e) {
      var el = e.target;
      if (el.hasAttribute('data-rascunho')) ui.rascunhos[el.getAttribute('data-rascunho')] = el.value;
      if (el.hasAttribute('data-auto')) ajustarAltura(el);
      if (el.getAttribute('data-acao') === 'buscar') { ui.busca = el.value; render(); }
      // tamanho do aviso: mostra ao vivo, grava ao soltar (change)
      if (el.hasAttribute('data-tamanho-aviso')) {
        var escala = +el.value / 100, qual = ui.editandoAviso || 'solicitacao';
        document.getElementById('saida-tamanho').textContent = el.value + '%';
        var novo = salvarLayoutAviso({escala: escala}, true);
        var mini = document.querySelector('.mini-aviso.editando'); if (mini) mini.setAttribute('style', estiloMini(qual, novo[qual]));
      }
    });
    document.addEventListener('change', function (e) {
      var el = e.target, u = eu();
      if (el.hasAttribute('data-preferencia')) { var p = {}; p[el.getAttribute('data-preferencia')] = el.checked; D.salvarPreferencias(p); }
      if (el.hasAttribute('data-tamanho-aviso')) salvarLayoutAviso({escala: +el.value / 100});
    });
    document.addEventListener('keydown', function (e) {
      // Enter envia; Shift+Enter quebra linha
      if (e.key === 'Enter' && !e.shiftKey && e.target.matches('.compositor textarea')) {
        e.preventDefault();
        e.target.form.requestSubmit();
      }
      // busca da tela inicial leva para a lista de solicitações
      if (e.key === 'Enter' && e.target.getAttribute('data-acao') === 'buscar-inicio') {
        ui.busca = e.target.value; ui.status = 'todas'; ui.tela = 'recebidas'; render();
      }
      if (e.key === 'Escape') { if (ui.centralAberta) { ui.centralAberta = false; render(); } R.fecharModal(); }
      var digitando = e.target.matches && e.target.matches('input, textarea, select, [contenteditable]');
      // Ctrl+K: vai para a busca
      if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (ui.tela !== 'inicio' && ui.tela !== 'recebidas' && ui.tela !== 'enviadas') { ui.tela = 'recebidas'; ui.status = 'todas'; render(); }
        var campoBusca = document.querySelector('.cabecalho .busca input'); if (campoBusca) { campoBusca.focus(); campoBusca.select(); }
      }
      // ?: atalhos
      var interrogacao = e.key === '?' || (e.shiftKey && (e.code === 'Slash' || e.code === 'IntlRo'));
      if (interrogacao && !digitando && !document.getElementById('modal-aberto')) { e.preventDefault(); abrirAtalhos(); }
      // ↑ ↓: anda pela lista de solicitações
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !digitando && !document.getElementById('modal-aberto') && (ui.tela === 'recebidas' || ui.tela === 'enviadas')) {
        var uAtual = eu(), itens = uAtual ? filtrarLista(uAtual) : [];
        if (itens.length) {
          e.preventDefault();
          var pos = itens.map(function (x) { return x.id; }).indexOf(ui.solicId);
          pos = pos < 0 ? 0 : Math.max(0, Math.min(itens.length - 1, pos + (e.key === 'ArrowDown' ? 1 : -1)));
          ui.solicId = itens[pos].id; render();
          var ativo = document.querySelector('.item-solic.ativo'); if (ativo) ativo.scrollIntoView({block: 'nearest'});
        }
      }
      // Ctrl+Shift+N: simula uma solicitação chegando (teste do aviso)
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'n') { e.preventDefault(); simularChegada(); }
      // Ctrl+N: nova solicitação
      else if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'n' && eu()) { e.preventDefault(); abrirNovaSolicitacao(); }
    });
    window.addEventListener('focus', function () { agendarRender(); });

    D.on('mudou', agendarRender);
    D.on('preferencias', function (p) { R.Temas.aplicar(p); agendarRender(); });
    D.on('erro', function (ev) {
      var semEspaco = ev && ev.erro && /armazenamento/.test(ev.erro.message || '');
      R.toast('Não foi possível salvar', semEspaco ? 'Sem espaço neste aparelho: no modo de demonstração as imagens ocupam o armazenamento local.' : 'Verifique a conexão com o servidor.', {icone: 'alerta'});
    });
    // setor de destino que cada solicitação tinha (para perceber encaminhamentos)
    var destinoVisto = {};
    D.todasSolicitacoes().forEach(function (x) { destinoVisto[x.id] = x.setorDestino; });
    D.on('solicitacao:nova', function (ev) {
      var u = eu(), s = ev.solicitacao;
      etapaVista[s.id] = s.status;
      if (u && s.setorDestino === u.setorId && s.autorId !== u.id) avisarSolicitacao(s, 'nova');
      agendarRender();
    });
    D.on('solicitacao:atualizada', function (ev) {
      var ua = eu(), sa = ev.solicitacao;
      if (ua && destinoVisto[sa.id] && destinoVisto[sa.id] !== sa.setorDestino && sa.setorDestino === ua.setorId && sa.ultimoAutorId !== ua.id) avisarSolicitacao(sa, 'nova');
      destinoVisto[sa.id] = sa.setorDestino;
      aoMudarEtapa(sa);
      agendarRender();
    });
    D.on('solicitacao:mensagem', function (ev) {
      var u = eu(), s = ev.solicitacao, m = ev.mensagem;
      if (!u || m.autorId === u.id || m.tipo === 'evento') return agendarRender();
      var envolvido = s.setorDestino === u.setorId || s.setorOrigem === u.setorId;
      var olhando = (ui.tela === 'recebidas' || ui.tela === 'enviadas') && ui.solicId === s.id && document.hasFocus();
      if (envolvido && !olhando) {
        var autor = D.usuario(m.autorId);
        if (D.preferencias().som && !ocupado()) R.Sons.mensagem();
        R.toast('Resposta em ' + R.numero(s.numero), (autor ? R.primeiroNome(autor.nome) + ': ' : '') + m.texto,
          {avatar: R.avatar(autor, 'sm'), aoClicar: function () { abrirSolicitacao(s.id); }});
      }
      agendarRender();
    });
    D.on('mensagem:nova', function (ev) {
      var u = eu(), c = ev.conversa, m = ev.mensagem;
      if (!u || m.autorId === u.id) return agendarRender();
      var minha = c.tipo === 'setor' ? c.setorId === u.setorId : c.participantes.indexOf(u.id) >= 0;
      var olhando = ui.tela === 'chat' && ui.conversaId === c.id && document.hasFocus();
      if (minha && !olhando) {
        var autor = D.usuario(m.autorId);
        avisarMensagem(c, m);
      }
      agendarRender();
    });
  }

  // ---------- semáforo: cor nasce com a aproximação do mouse ----------
  function ligarSemaforo() {
    var semaforo = document.getElementById('semaforo');
    var pendente = false, ultimo = null;
    function atualizar() {
      pendente = false;
      if (!ultimo) return;
      var r = semaforo.getBoundingClientRect();
      var distancia = Math.hypot(ultimo.clientX - (r.left + r.width / 2), ultimo.clientY - (r.top + r.height / 2));
      var proximidade = Math.max(0, Math.min(1, 1 - (distancia - 24) / 150));
      semaforo.style.setProperty('--proximidade', (proximidade * proximidade).toFixed(3));
    }
    document.addEventListener('mousemove', function (e) {
      ultimo = e;
      if (!pendente) { pendente = true; requestAnimationFrame(atualizar); }
    });
    raiz.addEventListener('mouseleave', function () { ultimo = null; semaforo.style.setProperty('--proximidade', 0); });
    semaforo.addEventListener('click', function (e) {
      var botao = e.target.closest('[data-janela]');
      if (botao) nativo[botao.getAttribute('data-janela')]();
    });
    semaforo.addEventListener('dblclick', function (e) { e.stopPropagation(); });
    nativo.estadoJanela().then(function (estado) { raiz.classList.toggle('maximizada', estado.maximizada); });
    nativo.aoMudarJanela(function (estado) { raiz.classList.toggle('maximizada', estado.maximizada); });
    nativo.aoMudarFoco(function (focada) { raiz.classList.toggle('janela-inativa', !focada); if (focada) agendarRender(); });
    nativo.aoAbrirSolicitacao(abrirSolicitacao);
  }

  R.App = {simularChegada: simularChegada};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
