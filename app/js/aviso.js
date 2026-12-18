/* ReqAW — avisos animados.
   1) Solicitação: um cartão com visual próprio para cada momento
      - nova / reaberta  → a LUZ cai sobre o cartão, na cor do setor que pediu
      - em andamento     → a luz corre pela borda e a trilha de etapas anda
      - precisa de você  → alerta âmbar: o cartão balança e o "!" pulsa
      - resolvida        → a borda se fecha em verde e o check se desenha
      A urgência muda o aviso: baixa é discreta; alta ganha faixa âmbar;
      urgente ganha faixa vermelha listrada, treme e não some sozinho.
      Vários avisos EMPILHAM: os de trás aparecem como cartões por baixo.
   2) Mensagem de chat: uma BOLHA pequena — o avatar cai com um "blop", a bolha se
      abre a partir dele com a mensagem, e recolhe de volta ao sair.
   Posição e tamanho de cada tipo vêm da conta da pessoa (R.Aviso.configurar).
   Usado pela tela do app e pela janela transparente do PC; recebe dados prontos,
   sem depender do estado, para funcionar igual nos dois lugares. */
(function () {
  var R = window.ReqAW = window.ReqAW || {};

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
  // luz dos estados (não dependem do setor)
  var LUZ_ESTADO = {
    resolvida: ['82, 214, 120',  '#E8FFEE'],
    alerta:    ['255, 176, 58',  '#FFF4DE'],
    urgente:   ['255, 84, 84',   '#FFE6E6']
  };
  R.luzDoSetor = function (cor) { return LUZ_SETOR[cor] || LUZ_SETOR.primaria; };
  R.luzDoEstado = function (nome) { return LUZ_ESTADO[nome]; };
  function aplicarLuz(el, luz) {
    el.style.setProperty('--feixe-rgb', luz[0]);
    el.style.setProperty('--feixe-nucleo', luz[1]);
  }

  // cada momento da solicitação: textos, ícone e o visual (classe)
  var TIPOS = {
    nova:       {visual: 'chegada',   topo: 'Nova solicitação', linha: ' pediu ao seu setor',        botao: 'Abrir solicitação', icone: 'caixa'},
    aberta:     {visual: 'chegada',   topo: 'Reaberta',         linha: ' reabriu a solicitação',     botao: 'Abrir solicitação', icone: 'trocar'},
    andamento:  {visual: 'andamento', topo: 'Em andamento',     linha: ' assumiu sua solicitação',   botao: 'Ver solicitação',   icone: 'relogio'},
    aguardando: {visual: 'alerta',    topo: 'Precisa de você',  linha: ' pediu uma informação',      botao: 'Responder',         icone: 'alerta'},
    resolvida:  {visual: 'resolvida', topo: 'Resolvida',        linha: ' resolveu sua solicitação',  botao: 'Ver solicitação',   icone: 'check'}
  };
  // urgência: o que aparece na faixa e quanto tempo o aviso fica (0 = até fechar)
  var URGENCIA = {
    baixa:   {faixa: '',                                   duracao: 7},
    normal:  {faixa: '',                                   duracao: 10},
    alta:    {faixa: 'Prioridade alta · tem prazo curto',  duracao: 16},
    urgente: {faixa: 'Urgente · responda assim que puder', duracao: 0}
  };
  // ícones desenhados aqui mesmo (a janela do PC não tem o sprite completo do app)
  var ICONES = {
    caixa:   '<path d="M4 13.5 6.2 6a2 2 0 0 1 1.9-1.5h7.8A2 2 0 0 1 17.8 6l2.2 7.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4.5Z"/><path d="M4 13.5h4.5l1.5 2.5h4l1.5-2.5H20"/>',
    trocar:  '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5"/>',
    relogio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    alerta:  '<path d="M12 8.5v5M12 16.6v.01"/><path d="M10.3 4.2 2.9 17a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z"/>',
    check:   '<path d="m5.5 12.5 4 4 9-9"/>',
    seta:    '<path d="M12 19V5M6 11l6-6 6 6"/>',
    raio:    '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z"/>',
    fechar:  '<path d="M6 6l12 12M18 6 6 18"/>',
    abrir:   '<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>'
  };
  function icone(nome, classe) { return '<svg class="icone ' + (classe || 'icone-sm') + '" viewBox="0 0 24 24">' + ICONES[nome] + '</svg>'; }

  function esc(t) { return R.esc ? R.esc(t) : String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function avatarHTML(dados, tamanho) {
    return dados.autorFoto
      ? '<span class="avatar ' + tamanho + ' foto"><img src="' + esc(dados.autorFoto) + '" alt=""></span>'
      : '<span class="avatar ' + tamanho + ' com-cor cor-' + esc(dados.setorCor) + '">' + esc(dados.autorIniciais) + '</span>';
  }

  // trilha Nova → Em andamento → Resolvida (no andamento e na resolvida)
  function trilhaHTML(etapa) {
    var nomes = ['Nova', 'Em andamento', 'Resolvida'];
    return '<div class="aviso-trilha etapa-' + etapa + '"><i class="linha"><b></b></i>' + nomes.map(function (n, i) {
      return '<span class="passo' + (i < etapa ? ' feito' : i === etapa ? ' atual' : '') + '"><i></i>' + n + '</span>';
    }).join('') + '</div>';
  }

  // dados: {id, numero, titulo, resumo, tipo, tipoAviso, prioridade, prioridadeNome,
  //         autorNome, autorFoto, autorIniciais, setorNome, setorCor}
  function montar(dados) {
    var t = TIPOS[dados.tipoAviso] || TIPOS.nova;
    var prioridade = URGENCIA[dados.prioridade] ? dados.prioridade : 'normal';
    // a urgência "grita" (faixa, anel, não some) só quando alguém precisa agir:
    // ao chegar o pedido e no "precisa de você"; no andamento/resolvida fica só o selo
    var age = t.visual === 'chegada' || t.visual === 'alerta';
    var urg = URGENCIA[age ? prioridade : 'normal'];
    var chegada = t.visual === 'chegada';
    var el = document.createElement('div');
    el.className = 'notificacao-luz visual-' + t.visual + ' urg-' + (age ? prioridade : 'normal') + ' entrando';
    el.setAttribute('role', 'alert');
    // a luz principal: setor (chegada/andamento) ou o estado (alerta/resolvida)
    var luzSetor = R.luzDoSetor(dados.setorCor);
    aplicarLuz(el, t.visual === 'resolvida' ? LUZ_ESTADO.resolvida : t.visual === 'alerta' ? LUZ_ESTADO.alerta : luzSetor);
    el.style.setProperty('--setor-rgb', luzSetor[0]);
    var urgRgb = prioridade === 'urgente' ? LUZ_ESTADO.urgente[0] : prioridade === 'alta' ? LUZ_ESTADO.alerta[0] : luzSetor[0];
    el.style.setProperty('--urg-rgb', urgRgb);
    el.style.setProperty('--aviso-duracao', (urg.duracao || 9999) + 's');

    // camadas de luz de cada visual
    var camadas = '';
    if (chegada) camadas =
      '<div class="aviso-queda" aria-hidden="true"><span class="bola"></span></div>' +
      '<div class="aviso-aura" aria-hidden="true"><i></i></div>' +
      '<div class="aviso-borda" aria-hidden="true"><i></i></div>' +
      '<div class="aviso-impacto" aria-hidden="true"></div>';
    else if (t.visual === 'andamento') camadas =
      '<div class="aviso-aura corrida" aria-hidden="true"><i></i></div>' +
      '<div class="aviso-borda corrida" aria-hidden="true"><i></i></div>';
    else if (t.visual === 'alerta') camadas =
      '<div class="aviso-pulso" aria-hidden="true"></div><div class="aviso-borda cheia" aria-hidden="true"></div>';
    else camadas =
      '<div class="aviso-aura fechando" aria-hidden="true"><i></i></div>' +
      '<div class="aviso-borda fechando" aria-hidden="true"><i></i></div>';
    if (age && (prioridade === 'urgente' || prioridade === 'alta')) camadas += '<div class="aviso-anel-urgencia" aria-hidden="true"></div>';

    // selo grande do visual (alerta e resolvida)
    var selo = '';
    if (t.visual === 'alerta') selo = '<div class="aviso-selo alerta"><span class="onda"></span><span class="onda dois"></span>' + icone('alerta', 'icone') + '</div>';
    if (t.visual === 'resolvida') selo = '<div class="aviso-selo resolvida"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path d="m15 27 7.5 7.5L37.5 19"/></svg>' +
      '<span class="faiscas"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span></div>';

    var faixa = urg.faixa ? '<div class="aviso-faixa">' + icone(prioridade === 'urgente' ? 'raio' : 'seta') + '<span>' + urg.faixa + '</span></div>' : '';

    el.innerHTML =
      '<div class="aviso-cartao">' + camadas +
        '<div class="aviso-miolo">' + faixa +
          '<div class="aviso-topo"><span class="aviso-tipo-icone">' + icone(t.icone) + '</span>' + t.topo + ' · ' + esc(dados.numero) +
            '<span class="espaco"></span><span class="aviso-quantos"></span>agora' +
            '<button class="aviso-fechar" data-aviso="fechar" title="Fechar">' + icone('fechar') + '</button></div>' +
          '<div class="aviso-corpo">' + selo +
            '<div class="aviso-texto">' +
              '<div class="aviso-autor">' + avatarHTML(dados, 'md') +
                '<div><div class="nome">' + esc(dados.autorNome) + '</div><div class="setor"><i class="ponto-luz"></i>' + esc(dados.setorNome) + t.linha + '</div></div></div>' +
              '<h4 class="aviso-titulo">' + esc(dados.titulo) + '</h4>' +
              (dados.resumo ? '<p class="aviso-resumo">' + esc(dados.resumo) + '</p>' : '') +
            '</div>' +
          '</div>' +
          (t.visual === 'andamento' ? trilhaHTML(1) : t.visual === 'resolvida' ? trilhaHTML(3) : '') +
          '<div class="aviso-chips">' +
            (dados.tipo ? '<span class="chip">' + esc(dados.tipo) + '</span>' : '') +
            '<span class="chip urgencia ' + prioridade + '"><i class="ponto"></i>' + esc(dados.prioridadeNome || prioridade) + '</span>' +
          '</div>' +
          '<div class="aviso-acoes">' +
            '<button class="botao primario" data-aviso="abrir">' + icone('abrir') + t.botao + '</button>' +
            '<button class="botao" data-aviso="depois">Depois</button>' +
          '</div>' +
          (urg.duracao ? '<div class="aviso-tempo"><i></i></div>' : '') +
        '</div>' +
      '</div>';
    return el;
  }

  // ==========================================================================
  // POSIÇÃO E TAMANHO (por conta)
  // x e y vão de 0 a 1 dentro do espaço livre da tela; escala de 0,8 a 1,3
  // ==========================================================================
  var PADRAO = {
    solicitacao: {x: 1, y: 0, escala: 1},
    mensagem:    {x: 1, y: 1, escala: 1}
  };
  var layout = JSON.parse(JSON.stringify(PADRAO));
  var MARGEM = 18, QUEDA = 104;   // espaço para a bolinha de luz cair por cima

  function limitar(v, a, b) { return Math.max(a, Math.min(b, isNaN(v) ? a : v)); }
  function normalizar(c, padrao) {
    c = c || {};
    return {x: limitar(+c.x, 0, 1), y: limitar(+c.y, 0, 1), escala: limitar(+c.escala || padrao.escala, 0.8, 1.3)};
  }
  // coloca o elemento no lugar: âncora em cima ou embaixo conforme a metade da tela
  function posicionar(el, conf, reservaTopo) {
    if (!el) return;
    var W = window.innerWidth, H = window.innerHeight, e = conf.escala;
    var w = el.offsetWidth * e, h = Math.max(el.offsetHeight, 60) * e, topo = (reservaTopo || 0) * e;
    var folgaBaixo = 22 * e;   // os cartões de trás aparecem por baixo
    var livreX = Math.max(0, W - w - MARGEM * 2), livreY = Math.max(0, H - h - topo - folgaBaixo - MARGEM * 2);
    el.style.left = Math.round(MARGEM + conf.x * livreX) + 'px';
    el.style.right = 'auto';
    if (conf.y <= 0.5) {
      el.style.top = Math.round(MARGEM + topo + conf.y * livreY) + 'px'; el.style.bottom = 'auto';
      el.style.transformOrigin = 'left top';
    } else {
      el.style.bottom = Math.round(MARGEM + folgaBaixo + (1 - conf.y) * livreY) + 'px'; el.style.top = 'auto';
      el.style.transformOrigin = 'left bottom';
    }
    el.style.transform = e === 1 ? '' : 'scale(' + e + ')';
  }

  // ==========================================================================
  // PILHA DE AVISOS DE SOLICITAÇÃO
  // avisos[0] é o da frente; os outros ficam por baixo, aparecendo só a borda
  // ==========================================================================
  var pilha = null, avisos = [], observador = null;

  function obterPilha(raiz) {
    if (pilha && pilha.parentNode === raiz) return pilha;
    pilha = document.createElement('div');
    pilha.className = 'pilha-avisos';
    pilha.innerHTML = '<button class="aviso-mais" hidden></button>';
    raiz.appendChild(pilha);
    pilha.querySelector('.aviso-mais').addEventListener('click', function () { ciclar(); });
    return pilha;
  }

  // reorganiza: frente em cima, os outros descendo por baixo
  function arrumar() {
    if (!pilha) return;
    var frente = avisos[0];
    var altura = frente ? frente.querySelector('.aviso-cartao').offsetHeight : 0;
    pilha.style.height = altura + 'px';
    avisos.forEach(function (el, i) {
      el.style.setProperty('--pos', Math.min(i, 3));
      el.style.zIndex = 50 - i;
      el.classList.toggle('atras', i > 0);
      el.classList.toggle('escondido', i > 2);
      el.classList.toggle('pos-2', i >= 2);
      el.querySelector('.aviso-cartao').style.height = i > 0 ? altura + 'px' : '';
    });
    var resto = avisos.length - 1;
    var mais = pilha.querySelector('.aviso-mais');
    mais.hidden = resto < 1;
    mais.textContent = resto === 1 ? '+1 aviso atrás · ver' : '+' + resto + ' avisos atrás · ver';
    avisos.forEach(function (el, i) {
      var quantos = el.querySelector('.aviso-quantos');
      if (quantos) quantos.textContent = i === 0 && resto ? '1 de ' + avisos.length + ' · ' : '';
    });
    posicionar(pilha, layout.solicitacao, QUEDA);
    // o cartão da frente pode mudar de altura (fontes, imagens): acompanha
    if (window.ResizeObserver) {
      if (observador) observador.disconnect();
      if (frente) {
        observador = new ResizeObserver(function () {
          var h = frente.querySelector('.aviso-cartao').offsetHeight;
          if (Math.abs(h - pilha.offsetHeight) > 1) arrumar();
        });
        observador.observe(frente.querySelector('.aviso-cartao'));
      }
    }
  }

  // "ver o próximo": o da frente vai para o fim da fila (sem fechar)
  function ciclar() {
    if (avisos.length < 2) return;
    avisos.push(avisos.shift());
    arrumar();
  }

  function sair(el, depois) {
    if (!el || el.classList.contains('saindo')) return;
    el.classList.add('saindo');
    var i = avisos.indexOf(el);
    if (i >= 0) avisos.splice(i, 1);
    // o de trás já começa a subir enquanto este sai
    setTimeout(arrumar, 120);
    setTimeout(function () {
      el.remove();
      arrumar();
      if (depois) depois();
    }, 460);
  }

  // ---------- bolhas de mensagem ----------
  function pilhaChat(raiz) {
    var p = raiz.querySelector('.pilha-chat');
    if (!p) { p = document.createElement('div'); p.className = 'pilha-chat'; raiz.appendChild(p); }
    return p;
  }
  function sairBolha(el, depois) {
    if (!el || el.classList.contains('saindo')) return;
    el.classList.add('saindo');
    setTimeout(function () {
      var p = el.parentNode;
      el.remove();
      if (p) posicionar(p, layout.mensagem, 0);
      if (depois) depois();
    }, 620);
  }

  function tocarSom(dados) {
    if (!R.Sons) return;
    var t = TIPOS[dados.tipoAviso] || TIPOS.nova;
    if (t.visual === 'resolvida' && R.Sons.sucesso) return R.Sons.sucesso();
    if (t.visual === 'alerta' && R.Sons.alerta) return R.Sons.alerta();
    if (t.visual === 'andamento' && R.Sons.andamento) return R.Sons.andamento();
    if (t.visual === 'alerta' || dados.tipoAviso === 'aberta') return R.Sons.notificacao(dados.prioridade);
    R.Sons.notificacao(dados.prioridade);
  }

  window.addEventListener('resize', function () {
    if (pilha) posicionar(pilha, layout.solicitacao, QUEDA);
    var p = document.querySelector('.pilha-chat');
    if (p) posicionar(p, layout.mensagem, 0);
  });

  R.Aviso = {
    PADRAO: PADRAO,
    // conf: {solicitacao:{x,y,escala}, mensagem:{x,y,escala}}
    configurar: function (conf) {
      conf = conf || {};
      layout = {solicitacao: normalizar(conf.solicitacao || PADRAO.solicitacao, PADRAO.solicitacao),
                mensagem: normalizar(conf.mensagem || PADRAO.mensagem, PADRAO.mensagem)};
      if (pilha) posicionar(pilha, layout.solicitacao, QUEDA);
      var p = document.querySelector('.pilha-chat');
      if (p) posicionar(p, layout.mensagem, 0);
      return layout;
    },
    layout: function () { return layout; },

    // opcoes: {raiz, aoAbrir(id), aoFechar(), som:boolean}
    mostrar: function (dados, opcoes) {
      opcoes = opcoes || {};
      var p = obterPilha(opcoes.raiz || document.body);
      var el = montar(dados);
      el.addEventListener('click', function (e) {
        // clicar num cartão de trás traz ele para a frente
        if (el.classList.contains('atras')) { var i = avisos.indexOf(el); avisos.splice(i, 1); avisos.unshift(el); arrumar(); return; }
        var botao = e.target.closest('[data-aviso]');
        if (!botao) return;
        var acao = botao.getAttribute('data-aviso');
        sair(el, opcoes.aoFechar);
        if (acao === 'abrir' && opcoes.aoAbrir) opcoes.aoAbrir(dados.id);
      });
      // a barra de tempo termina → o aviso sai sozinho (mouse em cima ou estar atrás pausa)
      var tempo = el.querySelector('.aviso-tempo i');
      if (tempo) tempo.addEventListener('animationend', function () { sair(el, opcoes.aoFechar); });
      p.appendChild(el);
      avisos.unshift(el);
      arrumar();
      setTimeout(function () { el.classList.remove('entrando'); }, 2600);
      if (opcoes.som !== false) tocarSom(dados);
      return el;
    },
    fecharTodos: function () { avisos.slice().forEach(function (el) { sair(el); }); },
    quantos: function () { return avisos.length; },

    // dados: {conversaId, autorNome, autorFoto, autorIniciais, setorNome, setorCor, texto, canal}
    // opcoes: {raiz, aoAbrir(conversaId), aoFechar(), som:boolean}
    mensagem: function (dados, opcoes) {
      opcoes = opcoes || {};
      var p = pilhaChat(opcoes.raiz || document.body);
      // no máximo 3 bolhas; a mais antiga sai
      var bolhas = p.querySelectorAll('.bolha-chat:not(.saindo)');
      if (bolhas.length >= 3) sairBolha(bolhas[0]);
      var el = document.createElement('div');
      el.className = 'bolha-chat';
      aplicarLuz(el, R.luzDoSetor(dados.setorCor));
      el.innerHTML =
        '<div class="bolha-avatar">' + avatarHTML(dados, '') + '<span class="onda"></span><span class="onda dois"></span></div>' +
        '<div class="bolha-corpo">' +
          '<div class="bolha-nome">' + esc(dados.autorNome) + '<span>' + (dados.canal ? ' · #' + esc(dados.canal) : ' · ' + esc(dados.setorNome)) + '</span></div>' +
          '<div class="bolha-texto">' + esc(dados.texto) + '</div>' +
        '</div>' +
        '<button class="bolha-fechar" data-bolha="fechar" title="Fechar">' + icone('fechar') + '</button>' +
        '<i class="bolha-tempo"></i>';
      el.addEventListener('click', function (e) {
        var fechar = e.target.closest('[data-bolha="fechar"]');
        sairBolha(el, opcoes.aoFechar);
        if (!fechar && opcoes.aoAbrir) opcoes.aoAbrir(dados.conversaId);
      });
      el.querySelector('.bolha-tempo').addEventListener('animationend', function () { sairBolha(el, opcoes.aoFechar); });
      p.appendChild(el);
      posicionar(p, layout.mensagem, 0);
      if (opcoes.som !== false && R.Sons && R.Sons.blop) R.Sons.blop();
      return el;
    }
  };
})();
