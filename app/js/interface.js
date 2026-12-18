/* ReqAW — utilidades de interface: textos, ícones, avatares, datas, temas, sons,
   avisos pequenos (toasts) e janelas modais. */
(function () {
  var R = window.ReqAW = window.ReqAW || {};

  // ---------- texto seguro ----------
  R.esc = function (texto) {
    return String(texto == null ? '' : texto).replace(/[&<>"']/g, function (c) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
    });
  };
  R.icone = function (nome, classe) { return '<svg class="icone ' + (classe || '') + '"><use href="#i-' + nome + '"/></svg>'; };
  R.iniciais = function (nome) {
    var partes = String(nome || '?').trim().split(/\s+/);
    return ((partes[0] || '?')[0] + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
  };
  R.primeiroNome = function (nome) { return String(nome || '').trim().split(/\s+/)[0]; };

  // ---------- avatar (foto ou iniciais na cor do setor) ----------
  R.avatar = function (usuario, tamanho, comStatus) {
    var classe = 'avatar ' + (tamanho || '');
    var conteudo;
    if (!usuario) conteudo = '<span class="' + classe + '">?</span>';
    else if (usuario.foto) conteudo = '<span class="' + classe + ' foto"><img src="' + R.esc(usuario.foto) + '" alt=""></span>';
    else {
      var setor = R.Dados.setor(usuario.setorId);
      conteudo = '<span class="' + classe + ' com-cor cor-' + (setor ? setor.cor : 'info') + '">' + R.esc(R.iniciais(usuario.nome)) + '</span>';
    }
    if (comStatus && usuario) return '<span class="com-status ' + R.esc(usuario.status || '') + '">' + conteudo + '</span>';
    return conteudo;
  };
  R.chipSetor = function (setorId) {
    var s = R.Dados.setor(setorId);
    if (!s) return '';
    return '<span class="chip setor cor-' + s.cor + '"><i class="ponto-setor"></i>' + R.esc(s.nome) + '</span>';
  };
  R.chipStatus = function (status) {
    var s = R.Dados.STATUS[status] || {nome: status, classe: ''};
    return '<span class="chip ' + s.classe + '"><i class="ponto"></i>' + s.nome + '</span>';
  };
  R.chipPrioridade = function (prioridade) {
    if (!prioridade || prioridade === 'normal') return '';
    var p = R.Dados.PRIORIDADES[prioridade];
    return '<span class="chip ' + p.classe + '">' + p.nome + '</span>';
  };
  R.numero = function (n) { return n ? '#' + String(n).padStart(4, '0') : '#····'; };

  // ---------- datas ----------
  var MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  R.hora = function (ms) { var d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  R.mesmoDia = function (a, b) { var x = new Date(a), y = new Date(b); return x.toDateString() === y.toDateString(); };
  R.quando = function (ms) {
    var diferenca = Date.now() - ms, minutos = Math.round(diferenca / 60000);
    if (minutos < 1) return 'agora';
    if (minutos < 60) return 'há ' + minutos + ' min';
    if (R.mesmoDia(ms, Date.now())) return R.hora(ms);
    var ontem = Date.now() - 86400000;
    if (R.mesmoDia(ms, ontem)) return 'ontem';
    var d = new Date(ms);
    return d.getDate() + ' ' + MESES[d.getMonth()];
  };
  R.dia = function (ms) {
    if (R.mesmoDia(ms, Date.now())) return 'Hoje';
    if (R.mesmoDia(ms, Date.now() - 86400000)) return 'Ontem';
    return new Date(ms).toLocaleDateString('pt-BR', {day: 'numeric', month: 'long'});
  };
  R.dataLonga = function (ms) { return new Date(ms).toLocaleDateString('pt-BR', {day: 'numeric', month: 'long', year: 'numeric'}); };

  // ==========================================================================
  // TEMAS — Escuro e Claro são os padrões. Para criar um tema novo:
  //   1) em tokens.css, copie o bloco [data-tema="escuro"] para [data-tema="seu-tema"]
  //      e troque os valores (todos os papéis precisam existir);
  //   2) acrescente o tema nesta lista, com as cores da miniatura.
  // ==========================================================================
  R.Temas = {
    lista: [
      {id: 'escuro', nome: 'Escuro', base: 'escuro', miniatura: ['#0C0A08', '#14110E', '#B8F36B']},
      {id: 'claro', nome: 'Claro', base: 'claro', miniatura: ['#DCDDD8', '#FFFFFF', '#8FD146']},
      {id: 'automatico', nome: 'Automático', base: null, miniatura: ['#0C0A08', '#FFFFFF', '#B8F36B']}
    ],
    // tema efetivo: "automatico" segue o Windows (claro/escuro do sistema)
    resolver: function (id) {
      if (id === 'automatico') return window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'escuro';
      return id || 'escuro';
    },
    aplicar: function (preferencias) {
      var raiz = document.documentElement;
      raiz.setAttribute('data-tema', R.Temas.resolver(preferencias.tema));
      raiz.setAttribute('data-feixe', preferencias.feixe || 'limao');
    },
    // troca de tema com uma onda: um círculo na cor de fundo do tema novo nasce no
    // botão clicado e cresce até cobrir a tela; no fim o tema é trocado por baixo e
    // a onda se desfaz. A frente da onda tem um anel de luz na cor principal.
    trocarComOnda: function (novoTema, origem, aplicar) {
      var raiz = document.documentElement;
      var destino = R.Temas.resolver(novoTema);
      var semMovimento = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (destino === raiz.getAttribute('data-tema') || semMovimento || document.querySelector('.onda-tema')) { aplicar(); return; }
      var r = origem && origem.getBoundingClientRect ? origem.getBoundingClientRect() : {left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0};
      var x = r.left + r.width / 2, y = r.top + r.height / 2;
      var raio = Math.ceil(Math.sqrt(Math.pow(Math.max(x, innerWidth - x), 2) + Math.pow(Math.max(y, innerHeight - y), 2))) + 40;
      var onda = document.createElement('div');
      onda.className = 'onda-tema ' + destino;
      onda.style.setProperty('--onda-x', x + 'px');
      onda.style.setProperty('--onda-y', y + 'px');
      onda.style.setProperty('--onda-raio', raio + 'px');
      onda.innerHTML = '<span class="preenche"></span><span class="anel"></span>';
      document.body.appendChild(onda);
      setTimeout(function () {
        aplicar();
        onda.classList.add('saindo');
        setTimeout(function () { onda.remove(); }, 500);
      }, 720);
    }
  };
  if (window.matchMedia) {
    matchMedia('(prefers-color-scheme: light)').addEventListener('change', function () {
      if (R.Dados && R.Dados.preferencias().tema === 'automatico') R.Temas.aplicar(R.Dados.preferencias());
    });
  }

  // ==========================================================================
  // SONS — sintetizados na hora (Web Audio), sem arquivos de áudio.
  // Regra: o som acompanha o "impacto" visual (luz tocando o cartão/horizonte).
  // ==========================================================================
  var contexto = null;
  function audio() {
    if (!R.Dados || !R.Dados.preferencias().som) return null;
    try {
      contexto = contexto || new (window.AudioContext || window.webkitAudioContext)();
      if (contexto.state === 'suspended') contexto.resume();
      return contexto;
    } catch (e) { return null; }
  }
  function nota(ctx, frequencia, inicio, duracao, volume, tipo) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tipo || 'sine';
    o.frequency.setValueAtTime(frequencia, inicio);
    g.gain.setValueAtTime(0.0001, inicio);
    g.gain.exponentialRampToValueAtTime(volume, inicio + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, inicio + duracao);
    o.connect(g); g.connect(ctx.destination);
    o.start(inicio); o.stop(inicio + duracao + 0.05);
  }
  function ruido(ctx, duracao) {
    var buffer = ctx.createBuffer(1, ctx.sampleRate * duracao, ctx.sampleRate), dados = buffer.getChannelData(0);
    for (var i = 0; i < dados.length; i++) dados[i] = Math.random() * 2 - 1;
    var fonte = ctx.createBufferSource(); fonte.buffer = buffer;
    return fonte;
  }
  R.Sons = {
    // abertura: subida (luz descendo) → impacto grave no toque → brilho cristalino
    abertura: function (atrasoImpacto) {
      var ctx = audio(); if (!ctx) return;
      var t0 = ctx.currentTime + 0.05, impacto = t0 + (atrasoImpacto || 1.8);
      // subida: ruído filtrado abrindo + seno subindo
      var sopro = ruido(ctx, impacto - t0 + 0.2), filtro = ctx.createBiquadFilter(), gSopro = ctx.createGain();
      filtro.type = 'bandpass'; filtro.Q.value = 6;
      filtro.frequency.setValueAtTime(300, t0); filtro.frequency.exponentialRampToValueAtTime(4200, impacto);
      gSopro.gain.setValueAtTime(0.0001, t0); gSopro.gain.exponentialRampToValueAtTime(0.10, impacto - 0.05); gSopro.gain.exponentialRampToValueAtTime(0.0001, impacto + 0.15);
      sopro.connect(filtro); filtro.connect(gSopro); gSopro.connect(ctx.destination);
      sopro.start(t0); sopro.stop(impacto + 0.2);
      var subida = ctx.createOscillator(), gSubida = ctx.createGain();
      subida.type = 'sine';
      subida.frequency.setValueAtTime(180, t0); subida.frequency.exponentialRampToValueAtTime(880, impacto);
      gSubida.gain.setValueAtTime(0.0001, t0); gSubida.gain.exponentialRampToValueAtTime(0.05, impacto - 0.1); gSubida.gain.exponentialRampToValueAtTime(0.0001, impacto + 0.05);
      subida.connect(gSubida); gSubida.connect(ctx.destination);
      subida.start(t0); subida.stop(impacto + 0.1);
      // impacto: grave que cai + estalo abafado
      var grave = ctx.createOscillator(), gGrave = ctx.createGain();
      grave.frequency.setValueAtTime(110, impacto); grave.frequency.exponentialRampToValueAtTime(38, impacto + 0.9);
      gGrave.gain.setValueAtTime(0.0001, impacto); gGrave.gain.exponentialRampToValueAtTime(0.45, impacto + 0.012); gGrave.gain.exponentialRampToValueAtTime(0.0001, impacto + 1.4);
      grave.connect(gGrave); gGrave.connect(ctx.destination);
      grave.start(impacto); grave.stop(impacto + 1.5);
      var estalo = ruido(ctx, 0.4), passaBaixa = ctx.createBiquadFilter(), gEstalo = ctx.createGain();
      passaBaixa.type = 'lowpass'; passaBaixa.frequency.value = 900;
      gEstalo.gain.setValueAtTime(0.25, impacto); gEstalo.gain.exponentialRampToValueAtTime(0.0001, impacto + 0.35);
      estalo.connect(passaBaixa); passaBaixa.connect(gEstalo); gEstalo.connect(ctx.destination);
      estalo.start(impacto); estalo.stop(impacto + 0.4);
      // brilho: acorde aberto em cascata (mi, si, mi, sol#)
      [659.25, 987.77, 1318.51, 1661.22].forEach(function (f, i) { nota(ctx, f, impacto + 0.06 + i * 0.07, 2.4 - i * 0.3, 0.05 - i * 0.008); });
    },
    // solicitação chegando: pequena subida + duas notas claras no toque da luz
    // nivel: baixa | normal | alta | urgente (true = urgente, para quem chamava assim)
    notificacao: function (nivel) {
      var ctx = audio(); if (!ctx) return;
      var urgente = nivel === true || nivel === 'urgente';
      if (nivel === 'baixa') { var tb = ctx.currentTime + 0.75; nota(ctx, 783.99, tb, 0.9, 0.04); nota(ctx, 1046.5, tb + 0.12, 1, 0.03); return; }
      if (nivel === 'alta') { var ta = ctx.currentTime + 0.75; [987.77, 1318.51, 1567.98].forEach(function (f, i) { nota(ctx, f, ta + i * 0.1, 1, 0.08); }); nota(ctx, 82, ta, 0.5, 0.16); return; }
      var t = ctx.currentTime + 0.05, toque = t + 0.7;
      var sobe = ctx.createOscillator(), g = ctx.createGain();
      sobe.frequency.setValueAtTime(420, t); sobe.frequency.exponentialRampToValueAtTime(1250, toque);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, toque - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, toque + 0.02);
      sobe.connect(g); g.connect(ctx.destination); sobe.start(t); sobe.stop(toque + 0.05);
      var notas = urgente ? [880, 1174.66, 880, 1174.66] : [987.77, 1318.51];
      notas.forEach(function (f, i) { nota(ctx, f, toque + i * 0.11, 1.2, 0.09); });
      nota(ctx, 82, toque, 0.5, 0.18);
    },
    // mensagem de chat: "blop" de gota — sobe rápido e volta, sincronizado com o quique do avatar
    blop: function () {
      var ctx = audio(); if (!ctx) return;
      var t = ctx.currentTime + 0.08;
      function gota(inicio, de, para, duracao, volume) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(de, inicio); o.frequency.exponentialRampToValueAtTime(para, inicio + duracao);
        g.gain.setValueAtTime(0.0001, inicio); g.gain.exponentialRampToValueAtTime(volume, inicio + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, inicio + duracao + 0.06);
        o.connect(g); g.connect(ctx.destination); o.start(inicio); o.stop(inicio + duracao + 0.1);
      }
      gota(t, 240, 760, 0.075, 0.24);
      gota(t + 0.08, 980, 460, 0.09, 0.08);
    },
    // estrela do menu (brincadeira): cada gesto tem um som curtinho
    estrela: function (tipo, forca) {
      var ctx = audio(); if (!ctx) return;
      var t = ctx.currentTime + 0.01, f = forca == null ? 0.5 : forca;
      function deslizar(de, para, duracao, volume, forma, atraso) {
        var o = ctx.createOscillator(), g = ctx.createGain(), t0 = t + (atraso || 0);
        o.type = forma || 'sine';
        o.frequency.setValueAtTime(de, t0); o.frequency.exponentialRampToValueAtTime(para, t0 + duracao);
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(volume, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + duracao + 0.05);
        o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + duracao + 0.1);
      }
      function chiado(duracao, volume, filtro, de, para, atraso) {
        var r = ruido(ctx, duracao + 0.05), fl = ctx.createBiquadFilter(), g = ctx.createGain(), t0 = t + (atraso || 0);
        fl.type = filtro; fl.Q.value = 1.2;
        fl.frequency.setValueAtTime(de, t0); fl.frequency.exponentialRampToValueAtTime(para, t0 + duracao);
        g.gain.setValueAtTime(volume, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + duracao);
        r.connect(fl); fl.connect(g); g.connect(ctx.destination); r.start(t0); r.stop(t0 + duracao + 0.05);
      }
      if (tipo === 'pegar') deslizar(420, 880, 0.09, 0.07);
      else if (tipo === 'cutucar') { deslizar(260, 620, 0.07, 0.12, 'triangle'); deslizar(620, 300, 0.16, 0.06, 'sine', 0.07); }
      else if (tipo === 'girar') [1046.5, 1318.5, 1568, 2093].forEach(function (fr, i) { nota(ctx, fr, t + i * 0.05, 0.3, 0.035); });
      else if (tipo === 'jogar') chiado(0.4, 0.05 + 0.08 * f, 'bandpass', 700, 3200);
      else if (tipo === 'voltar') { chiado(0.5, 0.04 + 0.04 * f, 'bandpass', 3000, 900); [1568, 2093].forEach(function (fr, i) { nota(ctx, fr, t + 0.25 + i * 0.07, 0.4, 0.025); }); }
      else if (tipo === 'pousar') { deslizar(500, 240, 0.08, 0.06, 'triangle'); nota(ctx, 1318.5, t + 0.02, 0.35, 0.025); }
      else if (tipo === 'quicar') { deslizar(180, 70, 0.14, 0.12 + 0.18 * f); chiado(0.06, 0.08 * f + 0.01, 'lowpass', 1400, 400); }
      else if (tipo === 'trincar') { deslizar(150, 55, 0.18, 0.28); chiado(0.16, 0.22 + 0.15 * f, 'highpass', 2600, 5200); [2637, 3520, 2960].forEach(function (fr, i) { nota(ctx, fr, t + 0.02 + i * 0.03, 0.18, 0.03); }); }
      else if (tipo === 'estourar') { deslizar(120, 36, 0.6, 0.4); chiado(0.6, 0.35, 'lowpass', 6000, 300); for (var i = 0; i < 10; i++) nota(ctx, 2200 + Math.random() * 2800, t + 0.05 + Math.random() * 0.5, 0.12, 0.02); }
      else if (tipo === 'tilintar') nota(ctx, 2400 + Math.random() * 2400, t, 0.1, 0.012 + 0.02 * f);
      else if (tipo === 'brilhar') { [1318.5, 1568, 1975.5, 2637, 3136].forEach(function (fr, i) { nota(ctx, fr, t + i * 0.13, 0.9, 0.022); }); chiado(1.4, 0.02, 'bandpass', 2000, 7000); }
      else if (tipo === 'reviver') { nota(ctx, 82, t, 0.5, 0.16); [523.25, 659.25, 783.99, 1046.5, 1568].forEach(function (fr, i) { nota(ctx, fr, t + 0.03 + i * 0.06, 1.1, 0.05); }); }
      else if (tipo === 'tonto') { deslizar(700, 350, 0.25, 0.05); deslizar(560, 300, 0.25, 0.04, 'sine', 0.2); }
    },
    // solicitação resolvida: arpejo maior subindo (dó, mi, sol, dó)
    sucesso: function () {
      var ctx = audio(); if (!ctx) return;
      var t = ctx.currentTime + 0.25;
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { nota(ctx, f, t + i * 0.09, 1.1 - i * 0.15, 0.07); });
    },
    // precisa de você: "dim-dom" descendo, duas vezes
    alerta: function () {
      var ctx = audio(); if (!ctx) return;
      var t = ctx.currentTime + 0.1;
      [[880, 0], [659.25, 0.16], [880, 0.5], [659.25, 0.66]].forEach(function (n) { nota(ctx, n[0], t + n[1], 0.45, 0.08, 'triangle'); });
    },
    // em andamento: toque curto e macio
    andamento: function () {
      var ctx = audio(); if (!ctx) return;
      var t = ctx.currentTime + 0.1;
      nota(ctx, 659.25, t, 0.5, 0.05); nota(ctx, 987.77, t + 0.1, 0.7, 0.05);
    },
    // envio de solicitação: um som por urgência
    envio: function (nivel) {
      var ctx = audio(); if (!ctx) return;
      var t = ctx.currentTime + 0.02;
      // sopro que acompanha o avião
      var sopro = ruido(ctx, 0.7), filtro = ctx.createBiquadFilter(), g = ctx.createGain();
      filtro.type = 'bandpass'; filtro.Q.value = 3;
      var rapido = nivel === 'urgente' ? 0.35 : nivel === 'alta' ? 0.45 : nivel === 'baixa' ? 0.7 : 0.55;
      filtro.frequency.setValueAtTime(500, t); filtro.frequency.exponentialRampToValueAtTime(nivel === 'baixa' ? 1500 : 3800, t + rapido);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(nivel === 'baixa' ? 0.03 : 0.07, t + rapido * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + rapido + 0.1);
      sopro.connect(filtro); filtro.connect(g); g.connect(ctx.destination); sopro.start(t); sopro.stop(t + 0.7);
      if (nivel === 'baixa') { nota(ctx, 659.25, t + 0.35, 0.8, 0.035); return; }
      if (nivel === 'normal' || !nivel) { nota(ctx, 987.77, t + 0.32, 0.7, 0.05); nota(ctx, 1318.51, t + 0.42, 0.8, 0.045); return; }
      if (nivel === 'alta') { [880, 1174.66, 1567.98].forEach(function (f, i) { nota(ctx, f, t + 0.25 + i * 0.08, 0.7, 0.06); }); return; }
      // urgente: sirene curta de dois tons + batida grave
      var sirene = ctx.createOscillator(), gs = ctx.createGain();
      sirene.type = 'triangle';
      sirene.frequency.setValueAtTime(700, t);
      [0.18, 0.36, 0.54, 0.72].forEach(function (d, i) { sirene.frequency.setValueAtTime(i % 2 ? 700 : 1050, t + d); });
      gs.gain.setValueAtTime(0.0001, t); gs.gain.exponentialRampToValueAtTime(0.06, t + 0.03); gs.gain.setValueAtTime(0.06, t + 0.8); gs.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
      sirene.connect(gs); gs.connect(ctx.destination); sirene.start(t); sirene.stop(t + 1);
      nota(ctx, 70, t, 0.6, 0.25);
    },
    // mensagem de chat: um "plim" curto
    mensagem: function () {
      var ctx = audio(); if (!ctx) return;
      var t = ctx.currentTime + 0.02;
      nota(ctx, 1318.51, t, 0.35, 0.05); nota(ctx, 1760, t + 0.06, 0.4, 0.04);
    }
  };

  // ---------- avisos pequenos ----------
  R.toast = function (titulo, texto, opcoes) {
    opcoes = opcoes || {};
    var caixa = document.getElementById('toasts');
    var el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = (opcoes.avatar || '<span class="icone-redondo">' + R.icone(opcoes.icone || 'check') + '</span>') +
      '<div class="info"><b>' + R.esc(titulo) + '</b>' + (texto ? '<span>' + R.esc(texto) + '</span>' : '') + '</div>';
    function fechar() { el.classList.add('saindo'); setTimeout(function () { el.remove(); }, 260); }
    el.addEventListener('click', function () { if (opcoes.aoClicar) opcoes.aoClicar(); fechar(); });
    caixa.appendChild(el);
    setTimeout(fechar, opcoes.duracao || 4200);
  };

  // ---------- janelas modais ----------
  R.abrirModal = function (html, opcoes) {
    opcoes = opcoes || {};
    R.fecharModal(true);
    var fundo = document.createElement('div');
    fundo.className = 'modal-fundo';
    fundo.id = 'modal-aberto';
    fundo.innerHTML = '<div class="modal ' + (opcoes.classe || '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    fundo.addEventListener('mousedown', function (e) { if (e.target === fundo) R.fecharModal(); });
    document.body.appendChild(fundo);
    var primeiro = fundo.querySelector('[autofocus], input, textarea, select');
    if (primeiro) setTimeout(function () { primeiro.focus(); }, 60);
    if (opcoes.aoMontar) opcoes.aoMontar(fundo.querySelector('.modal'));
    return fundo;
  };
  R.fecharModal = function (imediato) {
    var fundo = document.getElementById('modal-aberto');
    if (!fundo) return;
    fundo.id = '';
    if (imediato) return fundo.remove();
    fundo.classList.add('saindo');
    setTimeout(function () { fundo.remove(); }, 200);
  };

  // ---------- foto: corta no centro em quadrado e reduz para 320 px ----------
  R.prepararFoto = function (arquivo) {
    return new Promise(function (resolver, rejeitar) {
      if (!arquivo || !/^image\//.test(arquivo.type)) return rejeitar(new Error('Escolha uma imagem.'));
      var leitor = new FileReader();
      leitor.onload = function () {
        var img = new Image();
        img.onload = function () {
          var lado = Math.min(img.width, img.height), destino = 320;
          var tela = document.createElement('canvas');
          tela.width = tela.height = destino;
          tela.getContext('2d').drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, destino, destino);
          resolver(tela.toDataURL('image/jpeg', 0.86));
        };
        img.onerror = function () { rejeitar(new Error('Não foi possível ler a imagem.')); };
        img.src = leitor.result;
      };
      leitor.readAsDataURL(arquivo);
    });
  };
})();
