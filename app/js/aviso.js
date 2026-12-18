/* ReqAW — avisos animados.
   1) Solicitação (nova ou que mudou de etapa): a LUZ desce sobre o cartão, na cor
      do setor que avisou — cada setor tem a sua luz.
   2) Mensagem de chat: uma BOLHA pequena — o avatar cai com um "blop", a bolha se
      abre a partir dele com a mensagem, e recolhe de volta ao sair.
   Usado pela tela do app e pela janela transparente do PC; recebe dados prontos,
   sem depender do estado, para funcionar igual nos dois lugares. */
(function () {
  var R = window.ReqAW = window.ReqAW || {};
  var atual = null;

  // luz de cada setor: [cor rgb, miolo quase branco]
  var LUZ_SETOR = {
    info:      ['104, 150, 245', '#E6EEFF'],
    acento:    ['244, 104, 158', '#FFE6F0'],
    primaria:  ['196, 246, 128', '#FBFFE9'],
    aviso:     ['255, 184, 77',  '#FFF3D6'],
    ciano:     ['64, 224, 204',  '#E2FFFB'],
    falha:     ['255, 122, 84',  '#FFE8DF'],
    terciaria: ['178, 206, 116', '#F4FBE4']
  };
  R.luzDoSetor = function (cor) { return LUZ_SETOR[cor] || LUZ_SETOR.primaria; };
  function aplicarLuz(el, cor) {
    var luz = R.luzDoSetor(cor);
    el.style.setProperty('--feixe-rgb', luz[0]);
    el.style.setProperty('--feixe-nucleo', luz[1]);
  }

  // o que dizer em cada tipo de aviso de solicitação
  var TEXTOS = {
    nova:       {topo: 'Nova solicitação', linha: ' pediu ao seu setor', botao: 'Abrir solicitação'},
    andamento:  {topo: 'Em andamento',     linha: ' assumiu sua solicitação', botao: 'Ver solicitação'},
    aguardando: {topo: 'Precisa de você',  linha: ' pediu uma informação', botao: 'Responder'},
    resolvida:  {topo: 'Resolvida',        linha: ' resolveu sua solicitação', botao: 'Ver solicitação'},
    aberta:     {topo: 'Reaberta',         linha: ' reabriu a solicitação', botao: 'Abrir solicitação'}
  };

  function esc(t) { return R.esc ? R.esc(t) : String(t == null ? '' : t); }
  function avatarHTML(dados, tamanho) {
    return dados.autorFoto
      ? '<span class="avatar ' + tamanho + ' foto"><img src="' + esc(dados.autorFoto) + '" alt=""></span>'
      : '<span class="avatar ' + tamanho + ' com-cor cor-' + esc(dados.setorCor) + '">' + esc(dados.autorIniciais) + '</span>';
  }

  // dados: {id, numero, titulo, resumo, tipo, tipoAviso, prioridadeNome, urgente,
  //         autorNome, autorFoto, autorIniciais, setorNome, setorCor}
  function montar(dados) {
    var t = TEXTOS[dados.tipoAviso] || TEXTOS.nova;
    var el = document.createElement('div');
    el.className = 'notificacao-luz' + (dados.urgente ? ' urgente' : '') + (dados.tipoAviso === 'resolvida' ? ' resolvida' : '');
    el.setAttribute('role', 'alert');
    aplicarLuz(el, dados.setorCor);
    el.innerHTML =
      '<div class="aviso-cartao">' +
        '<div class="aviso-contorno" aria-hidden="true"><i></i></div>' +
        '<div class="aviso-miolo">' +
        '<div class="aviso-luz" aria-hidden="true"><span class="halo"></span><span class="cauda"></span><span class="gota"></span><span class="respingo"></span></div>' +
        '<div class="aviso-topo"><i class="ponto"></i>' + t.topo + ' · ' + esc(dados.numero) + '<span class="espaco"></span>agora' +
          '<button class="aviso-fechar" data-aviso="fechar" title="Fechar"><svg class="icone icone-sm"><use href="#i-fechar"/></svg></button></div>' +
        '<div class="aviso-autor">' + avatarHTML(dados, 'md') +
          '<div><div class="nome">' + esc(dados.autorNome) + '</div><div class="setor"><i class="ponto-luz"></i>' + esc(dados.setorNome) + t.linha + '</div></div></div>' +
        '<h4 class="aviso-titulo">' + esc(dados.titulo) + '</h4>' +
        (dados.resumo ? '<p class="aviso-resumo">' + esc(dados.resumo) + '</p>' : '') +
        '<div class="aviso-chips">' +
          (dados.tipo ? '<span class="chip">' + esc(dados.tipo) + '</span>' : '') +
          (dados.prioridadeNome ? '<span class="chip ' + (dados.urgente ? 'erro' : 'aviso') + '">' + esc(dados.prioridadeNome) + '</span>' : '') +
        '</div>' +
        '<div class="aviso-acoes">' +
          '<button class="botao primario" data-aviso="abrir"><svg class="icone icone-sm"><use href="#i-abrir"/></svg>' + t.botao + '</button>' +
          '<button class="botao" data-aviso="depois">Depois</button>' +
        '</div>' +
        '<div class="aviso-tempo"><i></i></div>' +
      '</div>' +
        '<div class="aviso-brilho-borda" aria-hidden="true"><i></i></div>' +
      '</div>';
    return el;
  }

  function sair(el, depois) {
    if (!el || el.classList.contains('saindo')) return;
    el.classList.add('saindo');
    setTimeout(function () { el.remove(); if (depois) depois(); }, 540);
  }

  // ---------- bolhas de mensagem ----------
  function pilhaChat(raiz) {
    var pilha = raiz.querySelector('.pilha-chat');
    if (!pilha) { pilha = document.createElement('div'); pilha.className = 'pilha-chat'; raiz.appendChild(pilha); }
    return pilha;
  }
  function sairBolha(el, depois) {
    if (!el || el.classList.contains('saindo')) return;
    el.classList.add('saindo');
    setTimeout(function () { el.remove(); if (depois) depois(); }, 620);
  }

  R.Aviso = {
    // opcoes: {raiz, aoAbrir(id), aoFechar(), som:boolean}
    mostrar: function (dados, opcoes) {
      opcoes = opcoes || {};
      var raiz = opcoes.raiz || document.body;
      var anterior = atual;
      if (anterior) sair(anterior);
      var el = montar(dados);
      atual = el;
      el.addEventListener('click', function (e) {
        var botao = e.target.closest('[data-aviso]');
        if (!botao) return;
        var acao = botao.getAttribute('data-aviso');
        sair(el, opcoes.aoFechar);
        if (acao === 'abrir' && opcoes.aoAbrir) opcoes.aoAbrir(dados.id);
      });
      // a barra de tempo termina → o aviso sai sozinho (mouse em cima pausa)
      el.querySelector('.aviso-tempo i').addEventListener('animationend', function () { sair(el, opcoes.aoFechar); });
      // espera o anterior começar a sair para a luz nova descer limpa
      setTimeout(function () {
        raiz.appendChild(el);
        if (opcoes.som !== false && R.Sons) R.Sons.notificacao(dados.urgente);
      }, anterior ? 260 : 0);
      return el;
    },
    fecharTodos: function () { if (atual) sair(atual); atual = null; },

    // dados: {conversaId, autorNome, autorFoto, autorIniciais, setorNome, setorCor, texto, canal}
    // opcoes: {raiz, aoAbrir(conversaId), aoFechar(), som:boolean}
    mensagem: function (dados, opcoes) {
      opcoes = opcoes || {};
      var pilha = pilhaChat(opcoes.raiz || document.body);
      // no máximo 3 bolhas; a mais antiga sai
      var bolhas = pilha.querySelectorAll('.bolha-chat:not(.saindo)');
      if (bolhas.length >= 3) sairBolha(bolhas[0]);
      var el = document.createElement('div');
      el.className = 'bolha-chat';
      aplicarLuz(el, dados.setorCor);
      el.innerHTML =
        '<div class="bolha-avatar">' + avatarHTML(dados, '') + '<span class="onda"></span><span class="onda dois"></span></div>' +
        '<div class="bolha-corpo">' +
          '<div class="bolha-nome">' + esc(dados.autorNome) + '<span>' + (dados.canal ? ' · #' + esc(dados.canal) : ' · ' + esc(dados.setorNome)) + '</span></div>' +
          '<div class="bolha-texto">' + esc(dados.texto) + '</div>' +
        '</div>' +
        '<button class="bolha-fechar" data-bolha="fechar" title="Fechar"><svg class="icone icone-sm"><use href="#i-fechar"/></svg></button>' +
        '<i class="bolha-tempo"></i>';
      el.addEventListener('click', function (e) {
        var fechar = e.target.closest('[data-bolha="fechar"]');
        sairBolha(el, opcoes.aoFechar);
        if (!fechar && opcoes.aoAbrir) opcoes.aoAbrir(dados.conversaId);
      });
      el.querySelector('.bolha-tempo').addEventListener('animationend', function () { sairBolha(el, opcoes.aoFechar); });
      pilha.appendChild(el);
      if (opcoes.som !== false && R.Sons && R.Sons.blop) R.Sons.blop();
      return el;
    }
  };
})();
