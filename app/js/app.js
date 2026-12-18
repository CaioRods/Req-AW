/* ReqAW — telas e comportamento do app.
   Telas: entrar, início, solicitações, chat, setores e perfil.
   Toda a tela é redesenhada a partir do estado (ReqAW.Dados); foco, texto digitado
   e posição de rolagem são preservados entre um desenho e outro. */
(function () {
  var R = window.ReqAW, D = R.Dados, esc = R.esc, ic = R.icone;
  var nativo = window.reqawNativo || null;
  var raiz = document.documentElement;

  var ui = {
    tela: 'inicio',
    filtro: 'recebidas',      // recebidas | enviadas | todas
    status: 'todas',          // filtro de status na lista
    busca: '',
    solicId: null,
    conversaId: null,
    rascunhos: {},
    digitando: {},            // conversaId → usuarioId (demonstração)
    modoLogin: 'entrar',      // entrar | cadastrar (Supabase)
    erroLogin: ''
  };

  function eu() { return D.usuarioAtual(); }

  // ==========================================================================
  // INÍCIO DO APP
  // ==========================================================================
  function iniciar() {
    R.Temas.aplicar(D.preferencias());
    if (nativo) raiz.classList.add('nativo');
    var comAbertura = R.Abertura.deveExibir();
    if (comAbertura) document.body.classList.add('com-abertura');
    var abertura = comAbertura ? R.Abertura.exibir() : Promise.resolve();

    D.iniciar().then(function () {
      montarCasca();
      ligarEventos();
      render();
      abertura.then(function () {
        document.body.classList.remove('com-abertura');
        if (comAbertura) {
          document.body.classList.add('app-entrando');
          setTimeout(function () { document.body.classList.remove('app-entrando'); }, 1200);
        }
        agendarDemonstracao();
      });
    }).catch(function (erro) {
      console.error(erro);
      abertura.then(function () {
        document.body.classList.remove('com-abertura');
        document.getElementById('app').innerHTML =
          '<div class="vazio" style="height:100vh"><div class="luz-vazio"></div><h4>Não foi possível iniciar o ReqAW</h4><p>' + esc(erro.message || erro) + '</p></div>';
      });
    });
  }

  function montarCasca() {
    document.getElementById('app').innerHTML =
      '<div class="moldura">' +
        '<aside class="lateral">' +
          '<div class="lateral-topo">' +
            (nativo ?
              '<div class="semaforo" id="semaforo">' +
                '<button class="fechar" data-janela="fechar" title="Fechar (o ReqAW continua na bandeja)"><svg viewBox="0 0 12 12"><path d="M3.6 3.6l4.8 4.8M8.4 3.6L3.6 8.4"/></svg></button>' +
                '<button class="minimizar" data-janela="minimizar" title="Minimizar"><svg viewBox="0 0 12 12"><path d="M3 6h6"/></svg></button>' +
                '<button class="expandir" data-janela="maximizar" title="Expandir"><svg viewBox="0 0 12 12"><path class="abrir" d="M3.2 8.8V5.3l3.5 3.5zM8.8 3.2v3.5L5.3 3.2z"/><path class="restaurar" d="M5.8 6.2H2.6l3.2 3.2zM6.2 5.8V2.6l3.2 3.2z"/></svg></button>' +
              '</div>' : '') +
            '<div class="logo">' + ic('logo', 'icone-lg') + '</div>' +
          '</div>' +
          '<div class="lateral-nav" id="lateral-nav"></div>' +
        '</aside>' +
        '<main class="conteudo" id="conteudo"></main>' +
      '</div>';
    if (nativo) ligarSemaforo();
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

  function render() {
    var u = eu();
    // guarda foco, seleção e rolagens
    var ativo = document.activeElement, idFoco = ativo && ativo.id, selecao = null;
    if (idFoco && ativo.setSelectionRange) { try { selecao = [ativo.selectionStart, ativo.selectionEnd]; } catch (e) {} }
    var rolagens = {};
    document.querySelectorAll('[data-rolagem]').forEach(function (el) {
      rolagens[el.getAttribute('data-rolagem')] = {topo: el.scrollTop, noFim: el.scrollHeight - el.scrollTop - el.clientHeight < 40};
    });

    renderLateral(u);
    var conteudo = document.getElementById('conteudo');
    if (!u) conteudo.innerHTML = telaEntrar();
    else {
      var telas = {inicio: telaInicio, solicitacoes: telaSolicitacoes, chat: telaChat, setores: telaSetores, perfil: telaPerfil};
      conteudo.innerHTML = (telas[ui.tela] || telaInicio)(u);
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
      if (ui.tela === 'solicitacoes' && ui.solicId) D.marcarLida(ui.solicId, u);
      if (ui.tela === 'chat' && ui.conversaId && document.hasFocus()) D.marcarConversaLida(ui.conversaId, u);
    }, 0);
    if (nativo && nativo.informarPendentes) nativo.informarPendentes(u ? D.pendentesParaMim(u) : 0);
  }

  function renderLateral(u) {
    var nav = document.getElementById('lateral-nav');
    if (!u) { nav.innerHTML = ''; return; }
    var pendentes = D.pendentesParaMim(u), naoLidas = D.mensagensNaoLidas(u);
    function item(tela, icone, titulo, contador) {
      return '<button class="' + (ui.tela === tela ? 'ativo' : '') + '" data-acao="ir" data-tela="' + tela + '" title="' + titulo + '">' + ic(icone) +
        (contador ? '<span class="contador">' + (contador > 99 ? '99+' : contador) + '</span>' : '') + '</button>';
    }
    nav.innerHTML =
      '<nav class="pilula-nav" aria-label="Navegação">' +
        item('inicio', 'inicio', 'Início') +
        item('solicitacoes', 'caixa', 'Solicitações', pendentes) +
        item('chat', 'chat', 'Conversas', naoLidas) +
        item('setores', 'setores', 'Setores') +
      '</nav>' +
      '<div class="espaco"></div>' +
      '<nav class="pilula-nav" aria-label="Ações">' +
        '<button data-acao="nova-solicitacao" title="Nova solicitação">' + ic('mais') + '</button>' +
        '<button data-acao="sair" title="Trocar de usuário">' + ic('sair') + '</button>' +
      '</nav>' +
      '<button class="botao-avatar" data-acao="ir" data-tela="perfil" title="Seu perfil">' + R.avatar(u, '', true) + '</button>';
  }

  // ---------- partes comuns ----------
  function barraTopo(titulo, u) {
    var tema = raiz.getAttribute('data-tema');
    var pendentes = u ? D.pendentesParaMim(u) : 0;
    return '<div class="barra-topo">' +
      '<h1 class="titulo">' + titulo + '</h1><span class="espaco"></span>' +
      '<div class="segmentado" role="group" aria-label="Tema">' +
        '<button data-acao="tema" data-valor="claro" class="' + (tema === 'claro' ? 'ativo' : '') + '" title="Tema claro">' + ic('sol', 'icone-sm') + '</button>' +
        '<button data-acao="tema" data-valor="escuro" class="' + (tema === 'escuro' ? 'ativo' : '') + '" title="Tema escuro">' + ic('lua', 'icone-sm') + '</button>' +
      '</div>' +
      (u ? '<button class="botao" data-acao="ir" data-tela="solicitacoes" data-filtro="recebidas" title="Solicitações para o seu setor">' + ic('sino') +
        (pendentes ? '<span class="contador">' + pendentes + '</span>' : '') + '</button>' + R.chipSetor(u.setorId) +
        '<button class="botao-avatar" data-acao="ir" data-tela="perfil" title="Seu perfil">' + R.avatar(u, 'sm') + '</button>' : '') +
    '</div>';
  }
  // abre a área de luz: feixe + topo + cabeçalho; a tela fecha com fimPalco()
  function palco(titulo, u, cabecalho, posicaoLuz) {
    return '<div class="area-luz" id="area-luz"' + (posicaoLuz ? ' style="--feixe-x:' + posicaoLuz + '"' : '') + '>' +
      '<header class="palco"><div class="feixe" aria-hidden="true"><span class="respingo"></span></div>' +
      barraTopo(titulo, u) + cabecalho + '</header>';
  }
  function fimPalco() { return '</div>'; }

  function saudacaoDoDia() {
    var h = new Date().getHours();
    return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  }
  function vazio(titulo, texto) {
    return '<div class="vazio"><div class="luz-vazio"></div><h4>' + titulo + '</h4><p>' + (texto || '') + '</p></div>';
  }
  function sparkline(valores, cor) {
    var max = Math.max.apply(null, valores.concat([1])), passo = 76 / (valores.length - 1);
    var pontos = valores.map(function (v, i) { return [2 + i * passo, 28 - (v / max) * 24]; });
    var d = 'M' + pontos[0][0] + ' ' + pontos[0][1];
    for (var i = 1; i < pontos.length; i++) {
      var meio = (pontos[i - 1][0] + pontos[i][0]) / 2;
      d += ' C' + meio + ' ' + pontos[i - 1][1] + ' ' + meio + ' ' + pontos[i][1] + ' ' + pontos[i][0] + ' ' + pontos[i][1];
    }
    return '<svg width="80" height="32" viewBox="0 0 80 32"><path d="' + d + '" fill="none" stroke="' + cor + '" stroke-width="2" stroke-linecap="round"/></svg>';
  }
  function contarPorDia(lista, dias) {
    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    var valores = [];
    for (var i = dias - 1; i >= 0; i--) {
      var inicio = hoje.getTime() - i * 86400000, fim = inicio + 86400000;
      valores.push(lista.filter(function (s) { return s.criadaEm >= inicio && s.criadaEm < fim; }).length);
    }
    return valores;
  }

  function itemSolic(s, u, ativo) {
    var recebida = s.setorDestino === u.setorId;
    var outro = D.setor(recebida ? s.setorOrigem : s.setorDestino) || {nome: '?', cor: 'info'};
    var autor = D.usuario(s.autorId);
    var naoLida = D.naoLida(s, u);
    return '<button class="item-solic cor-' + outro.cor + (ativo ? ' ativo' : '') + (naoLida ? ' nao-lida' : '') + '" data-acao="abrir-solic" data-id="' + s.id + '">' +
      '<div class="linha1"><span class="numero">' + R.numero(s.numero) + '</span><span>' + (recebida ? 'de ' : 'para ') + esc(outro.nome) + '</span>' +
        '<span class="espaco"></span><span>' + R.quando(s.atualizadaEm) + '</span></div>' +
      '<div class="titulo-solic">' + esc(s.titulo) + '</div>' +
      '<div class="linha3">' + R.chipStatus(s.status) + R.chipPrioridade(s.prioridade) + '<span class="espaco"></span>' + R.avatar(autor, 'xs') + '</div>' +
    '</button>';
  }

  // ==========================================================================
  // TELA: ENTRAR
  // ==========================================================================
  function telaEntrar() {
    var cabecalho = '<div class="saudacao-linha"><div class="saudacao"><h2>Quem está <em>entrando?</em></h2>' +
      '<p>' + (D.modo() === 'local' ? 'Escolha seu perfil. Com o servidor ligado, aqui fica o login com e-mail e senha.' : 'Entre com seu e-mail da empresa.') + '</p></div>' +
      (D.modo() === 'local' ? '<button class="botao primario" data-acao="criar-perfil">' + ic('mais') + 'Criar perfil</button>' : '') + '</div>';
    var corpo;
    if (D.modo() === 'local') {
      corpo = '<div class="painel-rolagem"><div class="grade-entrar">' + D.setores().map(function (s) {
        var membros = D.membros(s.id);
        return '<article class="cartao grupo-setor cor-' + s.cor + '">' +
          '<div class="cartao-topo">' + R.chipSetor(s.id) + '<span class="espaco"></span><span class="rotulo">' + membros.length + ' pessoa' + (membros.length === 1 ? '' : 's') + '</span></div>' +
          (membros.length ? membros.map(function (m) {
            return '<button class="perfil-entrar" data-acao="entrar" data-id="' + m.id + '">' + R.avatar(m, 'md', true) +
              '<div class="info"><div class="nome">' + esc(m.nome) + '</div><div class="sub">' + esc(m.cargo || s.nome) + '</div></div>' +
              '<span class="seta">' + ic('seta-dir') + '</span></button>';
          }).join('') : '<p class="sub" style="color:var(--texto-fraco);margin:8px 0">Ninguém ainda.</p>') +
        '</article>';
      }).join('') + '</div></div>';
    } else {
      corpo = '<div class="painel-rolagem"><div class="login-caixa">' + formularioLogin() + '</div></div>';
    }
    return palco('<span class="marca">Req<em>AW</em></span>', null, cabecalho, '50%') +
      '<section class="painel-iluminado">' + corpo + '</section>' + fimPalco();
  }

  function formularioLogin() {
    var cadastrar = ui.modoLogin === 'cadastrar';
    return '<form class="cartao" data-form="' + (cadastrar ? 'cadastro' : 'login') + '">' +
      '<div class="cartao-topo"><h3 class="cartao-titulo">' + (cadastrar ? 'Criar conta' : 'Entrar') + '</h3></div>' +
      '<div class="formulario">' +
        (cadastrar ? '<label class="campo inteiro"><span>Nome completo</span><input class="entrada" name="nome" required></label>' +
          '<label class="campo inteiro"><span>Setor</span><select class="entrada" name="setorId" required>' + opcoesSetor('') + '</select></label>' : '') +
        '<label class="campo inteiro"><span>E-mail</span><input class="entrada" name="email" type="email" autocomplete="username" required></label>' +
        '<label class="campo inteiro"><span>Senha</span><input class="entrada" name="senha" type="password" autocomplete="' + (cadastrar ? 'new-password' : 'current-password') + '" minlength="6" required></label>' +
      '</div>' +
      (ui.erroLogin ? '<p style="color:var(--erro);margin:12px 0 0">' + esc(ui.erroLogin) + '</p>' : '') +
      '<div class="modal-rodape"><button type="button" class="botao" data-acao="alternar-login">' + (cadastrar ? 'Já tenho conta' : 'Criar conta') + '</button>' +
        '<button class="botao primario" type="submit">' + (cadastrar ? 'Criar conta' : 'Entrar') + '</button></div>' +
    '</form>';
  }

  // ==========================================================================
  // TELA: INÍCIO
  // ==========================================================================
  function telaInicio(u) {
    var setor = D.setor(u.setorId) || {nome: '', cor: 'info'};
    var recebidas = D.solicitacoes(u, 'recebidas'), enviadas = D.solicitacoes(u, 'enviadas'), todas = D.solicitacoes(u, 'todas');
    var abertasRecebidas = recebidas.filter(function (s) { return s.status !== 'resolvida'; });
    var novas = recebidas.filter(function (s) { return s.status === 'aberta'; }).length;
    var pendentesEnviadas = enviadas.filter(function (s) { return s.status !== 'resolvida'; });
    var trintaDias = Date.now() - 30 * 86400000;
    var doMes = todas.filter(function (s) { return s.criadaEm > trintaDias || s.atualizadaEm > trintaDias; });
    var resolvidas = doMes.filter(function (s) { return s.status === 'resolvida'; });
    var taxa = doMes.length ? Math.round(resolvidas.length / doMes.length * 100) : 0;
    var urgentes = abertasRecebidas.filter(function (s) { return s.prioridade === 'urgente'; }).length;

    var cabecalho = '<div class="saudacao-linha"><div class="saudacao">' +
        '<h2>' + saudacaoDoDia() + ', <em>' + esc(R.primeiroNome(u.nome)) + '!</em></h2>' +
        '<p>Hoje? <b>' + R.dataLonga(Date.now()) + '</b> · ' + esc(setor.nome) + '</p></div>' +
      '<label class="busca"><input id="busca-inicio" type="search" placeholder="Buscar solicitação, nota…" data-acao="buscar-inicio">' + ic('busca') + '</label>' +
      '<button class="botao primario" data-acao="nova-solicitacao">' + ic('mais') + 'Nova solicitação</button></div>';

    // contagem por setor de destino (solicitações abertas)
    var porSetor = D.setores().map(function (s) {
      return {setor: s, total: D.todasSolicitacoes().filter(function (x) { return x.setorDestino === s.id && x.status !== 'resolvida'; }).length};
    });
    var maior = Math.max.apply(null, porSetor.map(function (p) { return p.total; }).concat([1]));

    var equipe = D.membros(u.setorId);
    var conversas = D.conversas(u).filter(function (c) { return c.mensagens.length; }).slice(0, 3);

    return palco('Início', u, cabecalho) +
      '<section class="painel-iluminado"><div class="painel-rolagem" data-rolagem="inicio"><div class="grade">' +

        // KPIs
        '<article class="cartao">' +
          '<div class="cartao-topo"><span class="rotulo">Para o seu setor</span></div>' +
          '<div class="kpi-linha"><div class="valor-grande">' + abertasRecebidas.length + '</div>' + sparkline(contarPorDia(recebidas, 7), 'var(--serie-1)') + '</div>' +
          '<div class="kpi-rodape">' + (novas ? '<span class="chip info">' + novas + ' nova' + (novas > 1 ? 's' : '') + '</span>' : '<span class="chip sucesso">Em dia</span>') +
            '<button class="botao" style="height:30px" data-acao="ir" data-tela="solicitacoes" data-filtro="recebidas">Ver fila ' + ic('seta-dir', 'icone-sm') + '</button></div>' +
        '</article>' +

        '<article class="cartao">' +
          '<div class="cartao-topo"><span class="rotulo">Enviadas pendentes</span></div>' +
          '<div class="kpi-linha"><div class="valor-grande">' + pendentesEnviadas.length + '</div>' + sparkline(contarPorDia(enviadas, 7), 'var(--serie-2)') + '</div>' +
          '<div class="kpi-rodape"><span>aguardando outros setores</span>' +
            '<button class="botao" style="height:30px" data-acao="ir" data-tela="solicitacoes" data-filtro="enviadas">Ver ' + ic('seta-dir', 'icone-sm') + '</button></div>' +
        '</article>' +

        '<article class="cartao">' +
          '<div class="cartao-topo"><span class="rotulo">Urgentes na fila</span></div>' +
          '<div class="kpi-linha"><div class="valor-grande">' + urgentes + '</div>' + sparkline(contarPorDia(abertasRecebidas.filter(function (s) { return s.prioridade === 'urgente' || s.prioridade === 'alta'; }), 7), 'var(--erro)') + '</div>' +
          '<div class="kpi-rodape">' + (urgentes ? '<span class="variacao desce">atenção ' + ic('alerta', 'icone-sm') + '</span>' : '<span class="variacao sobe">tudo calmo ' + ic('check', 'icone-sm') + '</span>') + '<span>prioridade máxima</span></div>' +
        '</article>' +

        // coluna lateral: equipe + conversas
        '<aside class="cartao col-lado">' +
          '<div class="cartao-topo"><span class="rotulo">Sua equipe</span><span class="espaco"></span>' + R.chipSetor(u.setorId) + '</div>' +
          '<div class="lista">' + equipe.map(function (m) {
            return '<button class="pessoa" data-acao="ver-pessoa" data-id="' + m.id + '">' + R.avatar(m, 'sm', true) +
              '<div class="info"><div class="nome">' + esc(m.nome) + (m.id === u.id ? ' <span style="color:var(--texto-fraco)">(você)</span>' : '') + '</div>' +
              '<div class="sub">' + esc((D.STATUS_PERFIL[m.status] || {}).nome || '') + (m.ramal ? ' · ramal ' + esc(m.ramal) : '') + '</div></div></button>';
          }).join('') + '</div>' +
          '<div class="cartao-topo" style="margin-top:24px"><span class="rotulo">Conversas recentes</span><span class="espaco"></span>' +
            '<button class="mais-opcoes" data-acao="ir" data-tela="chat" title="Abrir conversas">' + ic('seta-dir', 'icone-sm') + '</button></div>' +
          (conversas.length ? conversas.map(function (c) { return itemConversa(c, u, false); }).join('') : '<p style="color:var(--texto-fraco)">Nenhuma conversa ainda.</p>') +
          '<div class="bloco-chamada" style="margin-top:20px">' +
            '<span class="icone-redondo" style="background:rgba(255,255,255,.08);color:var(--primaria)">' + ic('chat') + '</span>' +
            '<h4 style="margin-top:14px">Canal do ' + esc(setor.nome) + '</h4>' +
            '<p>Avisos rápidos para todo o setor, sem abrir solicitação.</p>' +
            '<button class="botao claro-sobre-escuro" data-acao="abrir-conversa" data-id="setor-' + u.setorId + '">Abrir canal</button>' +
          '</div>' +
        '</aside>' +

        // fila do setor
        '<article class="cartao col-2">' +
          '<div class="cartao-topo"><h3 class="cartao-titulo">Fila do ' + esc(setor.nome) + '</h3><span class="espaco"></span>' +
            '<span class="rotulo">' + abertasRecebidas.length + ' em aberto</span></div>' +
          (abertasRecebidas.length ? abertasRecebidas.slice(0, 5).map(function (s) { return itemSolic(s, u, false); }).join('')
            : vazio('Nenhuma solicitação na fila', 'Quando outro setor pedir algo para o ' + esc(setor.nome) + ', a luz avisa aqui.')) +
        '</article>' +

        // taxa de resolução
        '<article class="cartao">' +
          '<div class="cartao-topo"><span class="rotulo">Resolvidas · 30 dias</span></div>' +
          '<div class="medidor"><svg viewBox="0 0 200 200"><defs><linearGradient id="grad-medidor" x1="0" y1="1" x2="1" y2="0">' +
            '<stop offset="0" stop-color="var(--terciaria-400)"/><stop offset=".6" stop-color="var(--primaria-500)"/><stop offset="1" stop-color="var(--info-300)"/></linearGradient></defs>' +
            '<circle cx="100" cy="100" r="80" fill="none" stroke="var(--superficie-3)" stroke-width="14" stroke-linecap="round" stroke-dasharray="377 503" transform="rotate(135 100 100)"/>' +
            '<circle cx="100" cy="100" r="80" fill="none" stroke="url(#grad-medidor)" stroke-width="14" stroke-linecap="round" stroke-dasharray="' + Math.max(1, 377 * taxa / 100).toFixed(0) + ' 503" transform="rotate(135 100 100)"/></svg>' +
            '<div class="valor"><div class="valor-grande">' + taxa + '%</div><div style="color:var(--texto-suave);font-size:12px;margin-top:6px">' + resolvidas.length + ' de ' + doMes.length + '</div></div></div>' +
        '</article>' +

        // por setor
        '<article class="cartao">' +
          '<div class="cartao-topo"><span class="rotulo">Em aberto por setor</span></div>' +
          '<div class="barras">' + porSetor.map(function (p) {
            return '<div class="barra' + (p.setor.id === u.setorId ? ' ativa' : '') + '" title="' + esc(p.setor.nome) + ': ' + p.total + '"><i style="height:' + Math.max(8, p.total / maior * 100) + '%"></i><span>' + esc(p.setor.nome.slice(0, 4)) + '</span></div>';
          }).join('') + '</div>' +
        '</article>' +

        // últimas enviadas
        '<article class="cartao">' +
          '<div class="cartao-topo"><h3 class="cartao-titulo">Suas enviadas</h3></div>' +
          (enviadas.length ? enviadas.slice(0, 3).map(function (s) { return itemSolic(s, u, false); }).join('') : vazio('Nada enviado', 'Peça algo a outro setor pelo botão Nova solicitação.')) +
        '</article>' +

        // chamada
        '<article class="bloco-chamada">' +
          '<span class="icone-redondo" style="background:rgba(255,255,255,.08);color:var(--primaria)">' + ic('luz') + '</span>' +
          '<h4 style="margin-top:14px">Precisa de outro setor?</h4>' +
          '<p>Cadastro, Compras, Financeiro… a solicitação chega na hora, com aviso no PC.</p>' +
          '<button class="botao claro-sobre-escuro" data-acao="nova-solicitacao">Nova solicitação</button>' +
        '</article>' +

      '</div></div></section>' + fimPalco();
  }

  // ==========================================================================
  // TELA: SOLICITAÇÕES
  // ==========================================================================
  function filtrarLista(u) {
    var termo = ui.busca.trim().toLowerCase();
    return D.solicitacoes(u, ui.filtro).filter(function (s) {
      if (ui.status !== 'todas' && s.status !== ui.status) return false;
      if (!termo) return true;
      return [s.titulo, s.descricao, s.tipo, R.numero(s.numero), String(s.numero), s.nota.numero, s.nota.fornecedor]
        .join(' ').toLowerCase().indexOf(termo) >= 0;
    });
  }

  function telaSolicitacoes(u) {
    var recebidas = D.solicitacoes(u, 'recebidas'), enviadas = D.solicitacoes(u, 'enviadas');
    var lista = filtrarLista(u);
    var s = ui.solicId ? D.solicitacao(ui.solicId) : null;

    var cabecalho = '<div class="cabecalho-tela"><div class="saudacao"><h2>Solicitações</h2>' +
        '<p><b>' + recebidas.filter(function (x) { return x.status !== 'resolvida'; }).length + '</b> abertas para o seu setor · <b>' +
        enviadas.filter(function (x) { return x.status !== 'resolvida'; }).length + '</b> enviadas aguardando</p></div>' +
      '<label class="busca"><input id="busca-solic" type="search" placeholder="Buscar por título, nota, fornecedor…" value="' + esc(ui.busca) + '" data-acao="buscar">' + ic('busca') + '</label>' +
      '<button class="botao primario" data-acao="nova-solicitacao">' + ic('mais') + 'Nova solicitação</button></div>';

    function aba(valor, rotulo, total) {
      return '<button data-acao="filtro" data-valor="' + valor + '" class="' + (ui.filtro === valor ? 'ativo' : '') + '" style="flex:1">' + rotulo +
        (total != null ? ' <span style="opacity:.6">' + total + '</span>' : '') + '</button>';
    }
    function chipFiltro(valor, rotulo) {
      return '<button class="chip' + (ui.status === valor ? ' ativo' : '') + '" data-acao="filtro-status" data-valor="' + valor + '">' + rotulo + '</button>';
    }

    return palco('Solicitações', u, cabecalho) +
      '<section class="painel-iluminado"><div class="duas-colunas">' +
        '<div class="cartao coluna">' +
          '<div class="segmentado" style="display:flex">' + aba('recebidas', 'Recebidas', recebidas.length) + aba('enviadas', 'Enviadas', enviadas.length) + aba('todas', 'Todas') + '</div>' +
          '<div class="filtros">' + chipFiltro('todas', 'Todas') + chipFiltro('aberta', 'Novas') + chipFiltro('andamento', 'Em andamento') +
            chipFiltro('aguardando', 'Aguardando') + chipFiltro('resolvida', 'Resolvidas') + '</div>' +
          '<div class="coluna-rolagem" data-rolagem="lista-solic">' +
            (lista.length ? lista.map(function (x) { return itemSolic(x, u, x.id === ui.solicId); }).join('')
              : vazio('Nada por aqui', ui.busca ? 'Nenhuma solicitação encontrada para "' + esc(ui.busca) + '".' : 'Nenhuma solicitação neste filtro.')) +
          '</div>' +
        '</div>' +
        '<div class="cartao coluna">' + (s ? detalheSolic(s, u) : vazio('Escolha uma solicitação', 'Os detalhes, o histórico e a conversa com o outro setor aparecem aqui.')) + '</div>' +
      '</div></section>' + fimPalco();
  }

  function detalheSolic(s, u) {
    var autor = D.usuario(s.autorId), responsavel = D.usuario(s.responsavelId);
    var souDestino = s.setorDestino === u.setorId, souOrigem = s.setorOrigem === u.setorId;
    var acoes = '';
    if (souDestino) {
      if (!s.responsavelId && s.status !== 'resolvida') acoes += '<button class="botao primario" data-acao="assumir" data-id="' + s.id + '">' + ic('mao') + 'Assumir</button>';
      acoes += '<span class="espaco"></span><div class="segmentado" role="group" aria-label="Status">' +
        ['aberta', 'andamento', 'aguardando', 'resolvida'].map(function (st) {
          return '<button data-acao="mudar-status" data-id="' + s.id + '" data-valor="' + st + '" class="' + (s.status === st ? 'ativo' : '') + '">' + D.STATUS[st].nome + '</button>';
        }).join('') + '</div>';
    } else if (souOrigem && s.status === 'resolvida') {
      acoes += '<span class="espaco"></span><button class="botao" data-acao="mudar-status" data-id="' + s.id + '" data-valor="aberta">' + ic('trocar') + 'Reabrir</button>';
    }
    return '<div style="flex:none;max-height:52%;overflow:auto;margin:0 -8px;padding:0 8px" data-rolagem="detalhe-' + s.id + '">' +
        '<div class="detalhe-cabecalho"><span class="numero">' + R.numero(s.numero) + '</span>' + R.chipStatus(s.status) + R.chipPrioridade(s.prioridade) +
          '<span class="espaco" style="flex:1"></span>' + (s.tipo ? '<span class="chip">' + esc(s.tipo) + '</span>' : '') + '</div>' +
        '<h2 class="detalhe-titulo selecionavel">' + esc(s.titulo) + '</h2>' +
        '<div class="rota">' + R.avatar(autor, 'xs') + '<b style="color:var(--texto);font-weight:500">' + esc(autor ? autor.nome : '—') + '</b>' +
          R.chipSetor(s.setorOrigem) + ic('seta-dir', 'icone-sm') + R.chipSetor(s.setorDestino) + '<span>· ' + R.quando(s.criadaEm) + '</span></div>' +
        '<div class="ficha">' +
          '<div><span>Responsável</span><b>' + (responsavel ? esc(responsavel.nome) : 'Ninguém ainda') + '</b></div>' +
          '<div><span>Nota</span><b>' + esc(s.nota.numero || '—') + '</b></div>' +
          '<div><span>Fornecedor</span><b title="' + esc(s.nota.fornecedor) + '">' + esc(s.nota.fornecedor || '—') + '</b></div>' +
          '<div><span>Aberta em</span><b>' + new Date(s.criadaEm).toLocaleDateString('pt-BR') + ' ' + R.hora(s.criadaEm) + '</b></div>' +
        '</div>' +
        (s.descricao ? '<p class="descricao-solic">' + esc(s.descricao) + '</p>' : '') +
        (acoes ? '<div class="acoes-solic">' + acoes + '</div>' : '') +
      '</div>' +
      '<div class="conversa" style="margin-top:12px;border-top:1px solid var(--borda);padding-top:4px">' +
        '<div class="mensagens" data-rolagem="msgs-' + s.id + '" data-grudar-fim>' + mensagensHTML(s.mensagens, u, false, null) + '</div>' +
        compositor('solic:' + s.id, (souDestino || souOrigem) ? 'Responder para ' + (D.setor(souDestino ? s.setorOrigem : s.setorDestino) || {}).nome + '…' : null) +
      '</div>';
  }

  // ---------- mensagens (solicitação e chat) ----------
  function mensagensHTML(lista, u, mostrarAutor, digitandoId) {
    if (!lista.length && !digitandoId) return '<div class="vazio" style="padding:24px"><p>Nenhuma mensagem ainda. Escreva a primeira.</p></div>';
    var html = '', diaAnterior = null, anterior = null;
    lista.forEach(function (m) {
      var dia = new Date(m.em).toDateString();
      if (dia !== diaAnterior) { html += '<div class="separador-dia">' + R.dia(m.em) + '</div>'; diaAnterior = dia; anterior = null; }
      if (m.tipo === 'evento') { html += '<div class="evento-sistema">' + esc(m.texto) + ' · ' + R.hora(m.em) + '</div>'; anterior = null; return; }
      var autor = D.usuario(m.autorId), minha = m.autorId === u.id;
      var seguida = anterior && anterior.autorId === m.autorId && m.em - anterior.em < 5 * 60000;
      var setor = autor && D.setor(autor.setorId);
      html += '<div class="mensagem' + (minha ? ' minha' : '') + (seguida ? ' seguida' : '') + '">' +
        (minha ? '' : R.avatar(autor, 'xs')) +
        '<div class="bolha' + (setor ? ' cor-' + setor.cor : '') + '">' +
          (!minha && !seguida && mostrarAutor ? '<div class="autor">' + esc(autor ? autor.nome : '—') + '</div>' : '') +
          '<span class="mensagem-texto">' + esc(m.texto) + '</span><span class="hora">' + R.hora(m.em) + '</span>' +
        '</div></div>';
      anterior = m;
    });
    if (digitandoId) {
      html += '<div class="mensagem">' + R.avatar(D.usuario(digitandoId), 'xs') + '<div class="bolha digitando"><i></i><i></i><i></i></div></div>';
    }
    return html;
  }
  function compositor(alvo, dica) {
    if (!dica) return '';
    var id = 'compositor-' + alvo.replace(/[^a-z0-9-]/gi, '-');
    return '<form class="compositor" data-form="enviar" data-alvo="' + alvo + '">' +
      '<textarea id="' + id + '" rows="1" data-auto data-rascunho="' + alvo + '" placeholder="' + esc(dica) + '">' + esc(ui.rascunhos[alvo] || '') + '</textarea>' +
      '<button class="botao icone-so primario" type="submit" title="Enviar (Enter)">' + ic('enviar') + '</button></form>';
  }

  // ==========================================================================
  // TELA: CHAT
  // ==========================================================================
  function nomeConversa(c, u) {
    if (c.tipo === 'setor') { var s = D.setor(c.setorId); return s ? s.nome : 'Canal'; }
    var outro = D.usuario(c.participantes.filter(function (id) { return id !== u.id; })[0]);
    return outro ? outro.nome : 'Conversa';
  }
  function iconeConversa(c, u) {
    if (c.tipo === 'setor') { var s = D.setor(c.setorId) || {cor: 'info', nome: '#'}; return '<span class="icone-canal cor-' + s.cor + '">' + esc(s.nome.slice(0, 2)) + '</span>'; }
    return R.avatar(D.usuario(c.participantes.filter(function (id) { return id !== u.id; })[0]), '', true);
  }
  function itemConversa(c, u, ativo) {
    var ultima = c.mensagens[c.mensagens.length - 1], naoLidas = D.naoLidasConversa(c, u);
    var previa = '';
    if (ultima) {
      var autor = D.usuario(ultima.autorId);
      previa = (ultima.autorId === u.id ? 'Você: ' : (c.tipo === 'setor' && autor ? R.primeiroNome(autor.nome) + ': ' : '')) + ultima.texto;
    }
    return '<button class="item-conversa' + (ativo ? ' ativo' : '') + (naoLidas ? ' nao-lida' : '') + '" data-acao="abrir-conversa" data-id="' + c.id + '">' +
      iconeConversa(c, u) +
      '<div class="info"><div class="nome">' + (c.tipo === 'setor' ? '<span style="color:var(--texto-fraco)">#</span>' : '') + esc(nomeConversa(c, u)) + '</div>' +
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

    var cabecalho = '<div class="cabecalho-tela"><div class="saudacao"><h2>Conversas</h2><p>Canais por setor e mensagens diretas.</p></div>' +
      '<button class="botao primario" data-acao="nova-conversa">' + ic('mais') + 'Nova conversa</button></div>';

    var cabecaConversa = '';
    if (c) {
      if (c.tipo === 'setor') {
        var s = D.setor(c.setorId), membros = D.membros(c.setorId);
        cabecaConversa = iconeConversa(c, u) + '<div style="flex:1;min-width:0"><div class="cartao-titulo"># ' + esc(s.nome) + '</div>' +
          '<div style="font-size:12px;color:var(--texto-fraco)">Canal do setor · ' + membros.length + ' pessoas</div></div>' +
          '<div class="pilha-avatares">' + membros.slice(0, 4).map(function (m) { return R.avatar(m, 'sm'); }).join('') + '</div>';
      } else {
        var outro = D.usuario(c.participantes.filter(function (id) { return id !== u.id; })[0]);
        cabecaConversa = R.avatar(outro, '', true) + '<div style="flex:1;min-width:0"><div class="cartao-titulo">' + esc(outro ? outro.nome : '') + '</div>' +
          '<div style="font-size:12px;color:var(--texto-fraco)">' + esc(outro ? (outro.cargo || '') + ' · ' + ((D.STATUS_PERFIL[outro.status] || {}).nome || '') : '') + '</div></div>' +
          (outro ? '<button class="botao" data-acao="ver-pessoa" data-id="' + outro.id + '">' + ic('usuario', 'icone-sm') + 'Perfil</button>' : '');
      }
    }

    return palco('Conversas', u, cabecalho, '24%') +
      '<section class="painel-iluminado"><div class="duas-colunas">' +
        '<div class="cartao coluna"><div class="coluna-rolagem" data-rolagem="lista-conversas">' +
          '<div class="rotulo grupo-titulo" style="margin-top:0">Setores</div>' + canais.map(function (x) { return itemConversa(x, u, x.id === ui.conversaId); }).join('') +
          '<div class="rotulo grupo-titulo">Diretas</div>' + (diretas.length ? diretas.map(function (x) { return itemConversa(x, u, x.id === ui.conversaId); }).join('')
            : '<p style="color:var(--texto-fraco);font-size:13px;margin:4px">Nenhuma ainda. Use "Nova conversa".</p>') +
        '</div></div>' +
        '<div class="cartao coluna">' + (c ?
          '<div class="cartao-topo" style="gap:12px;padding-bottom:12px;border-bottom:1px solid var(--borda);margin-bottom:0">' + cabecaConversa + '</div>' +
          '<div class="conversa"><div class="mensagens" data-rolagem="chat-' + c.id + '" data-grudar-fim>' + mensagensHTML(c.mensagens, u, c.tipo === 'setor', ui.digitando[c.id]) + '</div>' +
            compositor('chat:' + c.id, 'Mensagem para ' + nomeConversa(c, u) + '…') + '</div>'
          : vazio('Escolha uma conversa', '')) + '</div>' +
      '</div></section>' + fimPalco();
  }

  // ==========================================================================
  // TELA: SETORES
  // ==========================================================================
  function telaSetores(u) {
    var cabecalho = '<div class="cabecalho-tela"><div class="saudacao"><h2>Setores</h2><p>Quem cuida do quê, e com quem falar.</p></div></div>';
    return palco('Setores', u, cabecalho) +
      '<section class="painel-iluminado"><div class="painel-rolagem" data-rolagem="setores"><div class="grade-setores">' +
      D.setores().map(function (s) {
        var membros = D.membros(s.id), meu = s.id === u.setorId;
        var abertas = D.todasSolicitacoes().filter(function (x) { return x.setorDestino === s.id && x.status !== 'resolvida'; }).length;
        return '<article class="cartao cartao-setor cor-' + s.cor + '">' +
          '<div class="cabeca"><span class="icone-canal cor-' + s.cor + '">' + esc(s.nome.slice(0, 2)) + '</span><h3>' + esc(s.nome) + '</h3>' +
            '<span class="espaco" style="flex:1"></span>' + (meu ? '<span class="chip primaria">Seu setor</span>' : '') + '</div>' +
          '<p>' + esc(s.descricao) + '</p>' +
          '<div class="numeros-setor"><div><b>' + abertas + '</b><span>em aberto</span></div><div><b>' + membros.length + '</b><span>pessoas</span></div></div>' +
          '<div class="lista">' + membros.map(function (m) {
            return '<button class="pessoa" data-acao="ver-pessoa" data-id="' + m.id + '">' + R.avatar(m, 'sm', true) +
              '<div class="info"><div class="nome">' + esc(m.nome) + '</div><div class="sub">' + esc(m.cargo || '') + '</div></div></button>';
          }).join('') + '</div>' +
          '<div class="acoes-solic">' +
            '<button class="botao" data-acao="abrir-conversa" data-id="setor-' + s.id + '">' + ic('chat', 'icone-sm') + 'Canal</button>' +
            (meu ? '' : '<span class="espaco"></span><button class="botao primario" data-acao="nova-solicitacao" data-setor="' + s.id + '">' + ic('mais', 'icone-sm') + 'Solicitar</button>') +
          '</div>' +
        '</article>';
      }).join('') + '</div></div></section>' + fimPalco();
  }

  // ==========================================================================
  // TELA: PERFIL
  // ==========================================================================
  function opcoesSetor(selecionado) {
    return '<option value="">Escolha…</option>' + D.setores().map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === selecionado ? ' selected' : '') + '>' + esc(s.nome) + '</option>';
    }).join('');
  }
  function camposPerfil(p) {
    p = p || {};
    return '<div class="formulario">' +
      '<label class="campo inteiro"><span>Nome completo</span><input class="entrada" name="nome" value="' + esc(p.nome) + '" required maxlength="80"></label>' +
      '<label class="campo"><span>Setor</span><select class="entrada" name="setorId" required>' + opcoesSetor(p.setorId) + '</select></label>' +
      '<label class="campo"><span>Cargo / função</span><input class="entrada" name="cargo" value="' + esc(p.cargo) + '" maxlength="60"></label>' +
      '<label class="campo"><span>Ramal</span><input class="entrada" name="ramal" value="' + esc(p.ramal) + '" maxlength="10"></label>' +
      '<label class="campo"><span>Telefone / WhatsApp</span><input class="entrada" name="telefone" value="' + esc(p.telefone) + '" maxlength="20"></label>' +
      '<label class="campo inteiro"><span>E-mail</span><input class="entrada" name="email" type="email" value="' + esc(p.email) + '" maxlength="120"></label>' +
      '<label class="campo inteiro"><span>Sobre você</span><textarea class="entrada" name="sobre" maxlength="300" placeholder="O que você faz, quando falar com você…">' + esc(p.sobre) + '</textarea></label>' +
    '</div>';
  }
  function lerFormulario(form) {
    var dados = {};
    Array.prototype.forEach.call(form.elements, function (el) { if (el.name) dados[el.name] = el.value.trim(); });
    return dados;
  }

  function telaPerfil(u) {
    var p = D.preferencias();
    var cabecalho = '<div class="cabecalho-tela"><div class="saudacao"><h2>Seu perfil</h2><p>Como os outros setores veem você.</p></div></div>';
    function interruptor(chave, titulo, texto) {
      return '<label class="preferencia"><div class="info"><b>' + titulo + '</b><span>' + texto + '</span></div>' +
        '<span class="interruptor"><input type="checkbox" data-preferencia="' + chave + '"' + (p[chave] ? ' checked' : '') + '><i></i></span></label>';
    }
    return palco('Perfil', u, cabecalho, '22%') +
      '<section class="painel-iluminado"><div class="painel-rolagem" data-rolagem="perfil"><div class="grade-perfil">' +
        '<div style="display:flex;flex-direction:column;gap:12px">' +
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
            '<div class="cartao-topo"><span class="rotulo">Notificações</span></div>' +
            interruptor('som', 'Som', 'Toca um som quando chega solicitação ou mensagem.') +
            interruptor('avisoPC', 'Aviso na área de trabalho', 'Mostra a luz no canto da tela com o ReqAW minimizado.') +
            '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">' +
              '<button class="botao" data-acao="testar-aviso">' + ic('luz', 'icone-sm') + 'Testar notificação</button>' +
              (D.modo() === 'local' ? '<button class="botao" data-acao="rever-abertura">' + ic('play', 'icone-sm') + 'Rever abertura</button>' : '') +
            '</div>' +
          '</article>' +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:12px">' +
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
            '<div class="preferencia" style="margin-top:8px"><div class="info"><b>Cor da luz</b><span>O feixe que anuncia as solicitações.</span></div>' +
              '<div class="segmentado"><button data-acao="feixe" data-valor="limao" class="' + (p.feixe !== 'ambar' ? 'ativo' : '') + '">Limão</button>' +
              '<button data-acao="feixe" data-valor="ambar" class="' + (p.feixe === 'ambar' ? 'ativo' : '') + '">Âmbar</button></div></div>' +
            (D.demonstracao() ? '<div class="preferencia"><div class="info"><b>Dados de demonstração</b><span>Apaga tudo o que foi feito e volta ao exemplo inicial.</span></div>' +
              '<button class="botao" data-acao="reiniciar-demo">' + ic('trocar', 'icone-sm') + 'Reiniciar</button></div>' : '') +
          '</article>' +
        '</div>' +
      '</div></div></section>' + fimPalco();
  }

  // ==========================================================================
  // MODAIS
  // ==========================================================================
  function cabecalhoModal(icone, titulo) {
    return '<div class="modal-cabecalho"><span class="icone-redondo" style="color:var(--primaria-forte)">' + ic(icone) + '</span><h3>' + titulo + '</h3>' +
      '<button class="mais-opcoes" data-acao="fechar-modal" title="Fechar (Esc)">' + ic('fechar') + '</button></div>';
  }

  function abrirNovaSolicitacao(setorPadrao) {
    var u = eu(); if (!u) return;
    var setores = D.setores().filter(function (s) { return s.id !== u.setorId; });
    R.abrirModal(
      cabecalhoModal('luz', 'Nova solicitação') +
      '<form data-form="nova-solicitacao"><div class="formulario">' +
        '<div class="campo inteiro"><span>Para qual setor?</span><div class="escolha-setores">' + setores.map(function (s) {
          return '<button type="button" class="cor-' + s.cor + (s.id === setorPadrao ? ' ativo' : '') + '" data-acao="escolher-setor" data-valor="' + s.id + '"><i class="ponto-setor"></i>' + esc(s.nome) + '</button>';
        }).join('') + '</div><input type="hidden" name="setorDestino" value="' + esc(setorPadrao || '') + '"></div>' +
        '<label class="campo"><span>Tipo</span><select class="entrada" name="tipo">' + D.TIPOS.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('') + '</select></label>' +
        '<div class="campo"><span>Prioridade</span><div class="segmentado" style="display:flex">' + ['baixa', 'normal', 'alta', 'urgente'].map(function (p) {
          return '<button type="button" style="flex:1" data-acao="escolher-prioridade" data-valor="' + p + '" class="' + (p === 'normal' ? 'ativo' : '') + '">' + D.PRIORIDADES[p].nome + '</button>';
        }).join('') + '</div><input type="hidden" name="prioridade" value="normal"></div>' +
        '<label class="campo inteiro"><span>Título</span><input class="entrada" name="titulo" required maxlength="120" placeholder="Ex.: NCM errado no produto 10452" autofocus></label>' +
        '<label class="campo inteiro"><span>Detalhes</span><textarea class="entrada" name="descricao" maxlength="2000" placeholder="O que está acontecendo e o que você precisa…"></textarea></label>' +
        '<label class="campo"><span>Nº da nota <i style="font-style:normal;color:var(--texto-fraco)">(opcional)</i></span><input class="entrada" name="notaNumero" maxlength="20"></label>' +
        '<label class="campo"><span>Fornecedor <i style="font-style:normal;color:var(--texto-fraco)">(opcional)</i></span><input class="entrada" name="notaFornecedor" maxlength="120"></label>' +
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
      '<form data-form="novo-perfil">' + camposPerfil({}) +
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
    ui.tela = 'solicitacoes';
    ui.solicId = id;
    ui.filtro = s.setorDestino === u.setorId ? 'recebidas' : (s.setorOrigem === u.setorId ? 'enviadas' : 'todas');
    ui.status = 'todas';
    R.fecharModal(true);
    render();
  }

  // ---------- aviso com a luz ----------
  function avisarSolicitacao(s) {
    var autor = D.usuario(s.autorId), setor = D.setor(s.setorOrigem) || {nome: '', cor: 'info'}, p = D.preferencias();
    var destacada = s.prioridade === 'alta' || s.prioridade === 'urgente';
    var dados = {
      id: s.id, numero: R.numero(s.numero), titulo: s.titulo, resumo: s.descricao, tipo: s.tipo,
      prioridade: s.prioridade, prioridadeNome: destacada ? D.PRIORIDADES[s.prioridade].nome : '', urgente: s.prioridade === 'urgente',
      autorNome: autor ? autor.nome : 'Alguém', autorFoto: autor && autor.foto && autor.foto.length < 300000 ? autor.foto : '',
      autorIniciais: R.iniciais(autor && autor.nome), setorNome: setor.nome, setorCor: setor.cor,
      som: p.som, tema: raiz.getAttribute('data-tema'), feixe: p.feixe
    };
    var focado = document.hasFocus() && document.visibilityState === 'visible';
    if (nativo && !focado) {
      if (p.avisoPC) nativo.notificarPC(dados);
      return;
    }
    R.Aviso.mostrar(dados, {som: p.som, aoAbrir: abrirSolicitacao});
    // o feixe da própria tela também pulsa
    var area = document.getElementById('area-luz');
    if (area) { area.classList.remove('clarao'); void area.offsetWidth; area.classList.add('clarao'); }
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
    if (!alvo || alvo.tagName === 'INPUT') return;
    var acao = alvo.getAttribute('data-acao'), valor = alvo.getAttribute('data-valor'), id = alvo.getAttribute('data-id');
    var u = eu();
    switch (acao) {
      case 'ir':
        ui.tela = alvo.getAttribute('data-tela');
        if (alvo.getAttribute('data-filtro')) { ui.filtro = alvo.getAttribute('data-filtro'); ui.status = 'todas'; }
        R.fecharModal(true); render(); break;
      case 'tema': D.salvarPreferencias({tema: valor}); break;
      case 'feixe': D.salvarPreferencias({feixe: valor}); break;
      case 'entrar':
        D.entrarComPerfil(id); ui.tela = 'inicio';
        var quem = D.usuario(id);
        R.toast('Bem-vindo, ' + R.primeiroNome(quem.nome) + '!', 'Você entrou como ' + (D.setor(quem.setorId) || {}).nome, {avatar: R.avatar(quem, 'sm')});
        agendarDemonstracao();
        break;
      case 'sair': D.sair(); ui.tela = 'inicio'; ui.solicId = null; ui.conversaId = null; break;
      case 'criar-perfil': abrirCriarPerfil(); break;
      case 'alternar-login': ui.modoLogin = ui.modoLogin === 'entrar' ? 'cadastrar' : 'entrar'; ui.erroLogin = ''; render(); break;
      case 'nova-solicitacao': R.fecharModal(true); abrirNovaSolicitacao(alvo.getAttribute('data-setor')); break;
      case 'abrir-solic': abrirSolicitacao(id); break;
      case 'filtro': ui.filtro = valor; render(); break;
      case 'filtro-status': ui.status = valor; render(); break;
      case 'assumir':
        var sa = D.solicitacao(id);
        D.atualizarSolicitacao(id, {responsavelId: u.id, status: sa.status === 'aberta' ? 'andamento' : sa.status}, u, u.nome + ' assumiu a solicitação');
        break;
      case 'mudar-status':
        var sm = D.solicitacao(id);
        if (sm.status === valor) break;
        var mudancas = {status: valor};
        if (!sm.responsavelId && sm.setorDestino === u.setorId && valor !== 'aberta') mudancas.responsavelId = u.id;
        D.atualizarSolicitacao(id, mudancas, u, u.nome + (valor === 'aberta' && sm.status === 'resolvida' ? ' reabriu a solicitação' : ' marcou como ' + D.STATUS[valor].nome));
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
        break;
      case 'escolher-prioridade':
        alvo.parentNode.querySelectorAll('button').forEach(function (b) { b.classList.toggle('ativo', b === alvo); });
        alvo.closest('.campo').querySelector('input[name=prioridade]').value = valor;
        break;
      case 'status-perfil': D.salvarPerfil({id: u.id, status: valor}); break;
      case 'remover-foto': D.salvarPerfil({id: u.id, foto: ''}); break;
      case 'testar-aviso': simularChegada(); break;
      case 'rever-abertura':
        try { sessionStorage.removeItem('reqaw:abertura-exibida'); } catch (erro) {}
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
      if (!texto.trim()) return;
      ui.rascunhos[alvo] = '';
      campo.value = '';
      var partes = alvo.split(':');
      if (partes[0] === 'solic') D.responderSolicitacao(partes[1], u, texto);
      else { D.enviarMensagem(partes[1], u, texto); responderDemonstracao(D.conversa(partes[1]), u); }
    } else if (tipo === 'nova-solicitacao') {
      var erro = form.querySelector('.erro-form');
      if (!dados.setorDestino) { erro.textContent = 'Escolha para qual setor vai a solicitação.'; return; }
      if (!dados.titulo) { erro.textContent = 'Dê um título curto para a solicitação.'; return; }
      var s = D.criarSolicitacao(dados, u);
      R.fecharModal();
      ui.tela = 'solicitacoes'; ui.filtro = 'enviadas'; ui.status = 'todas'; ui.solicId = s.id;
      render();
      R.toast('Solicitação ' + R.numero(s.numero) + ' enviada', 'O ' + (D.setor(s.setorDestino) || {}).nome + ' foi avisado agora.', {icone: 'enviar'});
    } else if (tipo === 'perfil') {
      if (!dados.nome || !dados.setorId) return;
      dados.id = u.id;
      D.salvarPerfil(dados).then(function () { R.toast('Perfil salvo', 'Suas informações foram atualizadas.'); });
    } else if (tipo === 'novo-perfil') {
      if (!dados.nome || !dados.setorId) return;
      D.salvarPerfil(dados).then(function (novo) {
        R.fecharModal();
        D.entrarComPerfil(novo.id); ui.tela = 'perfil';
        R.toast('Perfil criado', 'Agora coloque sua foto.', {icone: 'camera'});
      });
    } else if (tipo === 'login') {
      ui.erroLogin = '';
      D.entrarComEmail(dados.email, dados.senha).catch(function (erro) { ui.erroLogin = traduzirErro(erro); render(); });
    } else if (tipo === 'cadastro') {
      D.cadastrar(dados.email, dados.senha, {nome: dados.nome, setorId: dados.setorId}).then(function () {
        ui.modoLogin = 'entrar'; ui.erroLogin = 'Conta criada. Confirme o e-mail (se pedido) e entre.'; render();
      }).catch(function (erro) { ui.erroLogin = traduzirErro(erro); render(); });
    }
  }
  function traduzirErro(erro) {
    var m = String(erro && erro.message || erro);
    if (/invalid login/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/already registered/i.test(m)) return 'Este e-mail já tem conta.';
    if (/network|fetch/i.test(m)) return 'Sem conexão com o servidor.';
    return m;
  }

  function ajustarAltura(campo) { campo.style.height = 'auto'; campo.style.height = Math.min(campo.scrollHeight, 140) + 'px'; }

  // ==========================================================================
  // EVENTOS
  // ==========================================================================
  function ligarEventos() {
    document.addEventListener('click', aoClicar);
    document.addEventListener('submit', aoEnviar);
    document.addEventListener('input', function (e) {
      var el = e.target;
      if (el.hasAttribute('data-rascunho')) ui.rascunhos[el.getAttribute('data-rascunho')] = el.value;
      if (el.hasAttribute('data-auto')) ajustarAltura(el);
      if (el.getAttribute('data-acao') === 'buscar') { ui.busca = el.value; render(); }
    });
    document.addEventListener('change', function (e) {
      var el = e.target, u = eu();
      if (el.hasAttribute('data-preferencia')) { var p = {}; p[el.getAttribute('data-preferencia')] = el.checked; D.salvarPreferencias(p); }
      if (el.getAttribute('data-acao') === 'foto' && el.files[0]) {
        R.prepararFoto(el.files[0]).then(function (dataUrl) { return D.salvarFoto(u.id, dataUrl); })
          .then(function () { R.toast('Foto atualizada', 'Ficou ótima!', {avatar: R.avatar(eu(), 'sm')}); })
          .catch(function (erro) { R.toast('Não deu certo', erro.message, {icone: 'alerta'}); });
      }
    });
    document.addEventListener('keydown', function (e) {
      // Enter envia; Shift+Enter quebra linha
      if (e.key === 'Enter' && !e.shiftKey && e.target.matches('.compositor textarea')) {
        e.preventDefault();
        e.target.form.requestSubmit();
      }
      // busca da tela inicial leva para a lista de solicitações
      if (e.key === 'Enter' && e.target.getAttribute('data-acao') === 'buscar-inicio') {
        ui.busca = e.target.value; ui.filtro = 'todas'; ui.status = 'todas'; ui.tela = 'solicitacoes'; render();
      }
      if (e.key === 'Escape') R.fecharModal();
      // Ctrl+Shift+N: simula uma solicitação chegando (teste do aviso)
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'n') { e.preventDefault(); simularChegada(); }
    });
    window.addEventListener('focus', function () { agendarRender(); });

    D.on('mudou', agendarRender);
    D.on('preferencias', function (p) { R.Temas.aplicar(p); agendarRender(); });
    D.on('erro', function () { R.toast('Não foi possível salvar', 'Verifique a conexão com o servidor.', {icone: 'alerta'}); });
    D.on('solicitacao:nova', function (ev) {
      var u = eu(), s = ev.solicitacao;
      if (u && s.setorDestino === u.setorId && s.autorId !== u.id) avisarSolicitacao(s);
      agendarRender();
    });
    D.on('solicitacao:mensagem', function (ev) {
      var u = eu(), s = ev.solicitacao, m = ev.mensagem;
      if (!u || m.autorId === u.id || m.tipo === 'evento') return agendarRender();
      var envolvido = s.setorDestino === u.setorId || s.setorOrigem === u.setorId;
      var olhando = ui.tela === 'solicitacoes' && ui.solicId === s.id && document.hasFocus();
      if (envolvido && !olhando) {
        var autor = D.usuario(m.autorId);
        if (D.preferencias().som) R.Sons.mensagem();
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
        if (D.preferencias().som) R.Sons.mensagem();
        R.toast(c.tipo === 'setor' ? '# ' + (D.setor(c.setorId) || {}).nome : (autor ? autor.nome : 'Mensagem'),
          (c.tipo === 'setor' && autor ? R.primeiroNome(autor.nome) + ': ' : '') + m.texto,
          {avatar: R.avatar(autor, 'sm'), aoClicar: function () { ui.tela = 'chat'; ui.conversaId = c.id; render(); }});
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
