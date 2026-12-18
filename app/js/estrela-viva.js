/* ==========================================================================
   ESTRELA VIVA — a estrela do menu lateral vira um bichinho de brincar.
   - Passar o mouse: ela se inclina. Clicar: dá um "boing". Dois cliques: gira.
   - Segurar: nascem duas perninhas, dois bracinhos e um rostinho; tudo balança
     com o movimento (balançar muito deixa ela tonta). Parada na mão, ela acena.
   - Jogar: vira estrela cadente, quica nas bordas da janela e voa de volta.
   - Bater forte na borda: racha um pouco. Na 3ª rachadura estoura em pedaços
     (dá para chutar os pedaços com o mouse). Depois de 8 s eles brilham e se
     juntam de novo no lugar, revivendo o logo.
   Tudo é desenhado num canvas por cima da tela, que não pega cliques; a estrela
   do menu (SVG) só fica escondida enquanto o canvas está cuidando dela.
   ========================================================================== */
(function () {
  'use strict';
  var R = window.ReqAW = window.ReqAW || {};

  // mesmo desenho do símbolo #i-logo (caixa de 24 unidades, centro em 12,12)
  var CAMINHO = new Path2D('M12 2c.6 5.4 4.6 9.4 10 10-5.4.6-9.4 4.6-10 10-.6-5.4-4.6-9.4-10-10 5.4-.6 9.4-4.6 10-10z');
  var GRAVIDADE = 1900;
  var FORCA_RACHAR = 1400;           // px/s contra a borda para rachar
  var RACHADURAS_PARA_ESTOURAR = 3;
  var ESPERA_REVIVER = 8;            // segundos até os pedaços brilharem e voltarem
  var ESCALA_SEGURANDO = 1.45;
  var INCLINACAO_HOVER = -0.244;     // o mesmo -14° do CSS
  var QUARTO = Math.PI / 2;          // a estrela é igual a cada 90°

  var raiz = document.documentElement;
  var tela = null, ctx = null, dpr = 1, larg = 0, alt = 0;
  var rodando = false, ultimoQuadro = 0;
  var contorno = null;
  var cores = {preenchimento: '#B8F36B', rgb: '184, 243, 107', escuroClaro: null, claro: false, lidoEm: -1e9};
  var ponteiro = {x: -999, y: -999, amostras: [], id: null, desceuEm: 0, moveu: 0};
  var e = novoEstado();

  function novoEstado() {
    return {
      modo: 'casa', tempo: 0,
      x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0,
      ang: 0, va: 0, escala: 1, ve: 0,
      membros: 0, rosto: 0,
      pernas: [{t: 0, w: 0}, {t: 0, w: 0}],
      bracos: [{t: -2, w: 0}, {t: 2, w: 0}],
      rachaduras: [], fragmentos: [], particulas: [], rastro: [],
      pegaX: 0, pegaY: 0, volta: null,
      piscar: 2.5, piscando: 0, susto: 0, tontura: 0, tonto: 0, hover: false,
      ultimoTilintar: 0
    };
  }

  // ---------- utilidades ----------
  function limitar(v, a, b) { return v < a ? a : v > b ? b : v; }
  function suavizar(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function rodar(x, y, a) { var c = Math.cos(a), s = Math.sin(a); return {x: x * c - y * s, y: x * s + y * c}; }
  function acaso(a, b) { return a + Math.random() * (b - a); }
  function som(tipo, forca) { if (R.Sons && R.Sons.estrela) R.Sons.estrela(tipo, forca); }
  function svgLogo() { return document.querySelector('#logo-app svg'); }
  function ativa() { return raiz.classList.contains('estrela-viva'); }

  // centro da estrela do menu e o tamanho de 1 unidade do desenho em px
  function casa() {
    var el = document.getElementById('logo-app'); if (!el) return null;
    var r = el.getBoundingClientRect(); if (!r.width) return null;
    var svg = svgLogo(), w = svg ? parseFloat(getComputedStyle(svg).width) : 36;
    return {x: r.left + r.width / 2, y: r.top + r.height / 2, tam: (w || 36) / 24};
  }
  function lerCores(agora) {
    if (agora - cores.lidoEm < 400) return;
    cores.lidoEm = agora;
    var estilo = getComputedStyle(raiz), svg = svgLogo();
    cores.rgb = (estilo.getPropertyValue('--primaria-rgb') || '').trim() || '184, 243, 107';
    cores.preenchimento = svg ? getComputedStyle(svg).fill : 'rgb(' + cores.rgb + ')';
    cores.claro = raiz.getAttribute('data-tema') === 'claro';
    cores.escuroClaro = (estilo.getPropertyValue('--primaria-700') || '').trim() || 'rgb(' + cores.rgb + ')';
  }

  // contorno da estrela (40 pontos em volta do centro), para rachar e quebrar
  function calcularContorno() {
    var c = document.createElement('canvas').getContext('2d'), pts = [], N = 40;
    for (var i = 0; i < N; i++) {
      var a = i / N * Math.PI * 2 - QUARTO, menor = 0, maior = 11.5;
      for (var k = 0; k < 18; k++) {
        var meio = (menor + maior) / 2;
        if (c.isPointInPath(CAMINHO, 12 + Math.cos(a) * meio, 12 + Math.sin(a) * meio)) menor = meio; else maior = meio;
      }
      pts.push({x: Math.cos(a) * menor, y: Math.sin(a) * menor, r: menor});
    }
    return pts;
  }
  function raioNaDirecao(a) {
    var N = contorno.length, i = Math.round((a + QUARTO) / (Math.PI * 2) * N);
    return contorno[((i % N) + N) % N].r;
  }

  // ---------- canvas ----------
  function prepararTela() {
    if (tela) return;
    tela = document.createElement('canvas');
    tela.className = 'tela-estrela';
    tela.setAttribute('aria-hidden', 'true');
    document.body.appendChild(tela);
    ctx = tela.getContext('2d');
    contorno = contorno || calcularContorno();
    medir();
  }
  function medir() {
    if (!tela) return;
    dpr = window.devicePixelRatio || 1; larg = window.innerWidth; alt = window.innerHeight;
    tela.width = Math.round(larg * dpr); tela.height = Math.round(alt * dpr);
  }
  function ativar() {
    prepararTela();
    raiz.classList.add('estrela-viva');
    if (!rodando) { rodando = true; ultimoQuadro = performance.now(); requestAnimationFrame(quadro); }
  }
  function desativar() {
    raiz.classList.remove('estrela-viva', 'estrela-quebrada');
    if (ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, tela.width, tela.height); }
  }
  function encerrar() {
    e = novoEstado(); rodando = false; desativar();
    raiz.classList.remove('arrastando-estrela');
  }
  function tremerApp(forca) {
    var app = document.querySelector('.app');
    if (!app || !app.animate || forca < 0.6) return;
    var f = Math.min(forca, 10);
    app.animate([
      {transform: 'translate(0, 0)'}, {transform: 'translate(' + f + 'px, ' + (-f * 0.6) + 'px)'},
      {transform: 'translate(' + (-f * 0.8) + 'px, ' + (f * 0.5) + 'px)'}, {transform: 'translate(' + (f * 0.4) + 'px, 0)'},
      {transform: 'translate(0, 0)'}
    ], {duration: 300, easing: 'ease-out'});
  }

  // ---------- partículas ----------
  function particula(x, y, vx, vy, vida, tam, tipo) {
    if (e.particulas.length > 260) return;
    e.particulas.push({x: x, y: y, vx: vx, vy: vy, vida: vida, max: vida, tam: tam, tipo: tipo || 'ponto'});
  }
  // nx, ny: se vier, as faíscas saem para longe dessa direção (da borda)
  function faiscas(x, y, n, forca, nx, ny) {
    for (var i = 0; i < n; i++) {
      var a = nx != null ? Math.atan2(-ny, -nx) + acaso(-1.3, 1.3) : acaso(0, Math.PI * 2);
      var v = acaso(0.3, 1) * forca;
      particula(x, y, Math.cos(a) * v, Math.sin(a) * v, acaso(0.3, 0.75), acaso(1, 2.6));
    }
  }
  function anel(x, y, raioMax, vida) { particula(x, y, 0, 0, vida, raioMax, 'anel'); }

  // ---------- gestos ----------
  function pertoDaEstrela(x, y) {
    if (!ativa() || e.modo === 'estourado' || e.modo === 'juntando') return false;
    var h = casa(), raio = 10 * (h ? h.tam : 1.5) * e.escala + 10;
    return Math.hypot(x - e.x, y - e.y) < raio;
  }

  document.addEventListener('pointerdown', function (ev) {
    if (ev.button !== 0) return;
    var noLogo = ev.target.closest && ev.target.closest('#logo-app');
    if (e.modo === 'estourado') { chutarPedacos(ev.clientX, ev.clientY, true, 0, 0); return; }
    if (e.modo === 'juntando') return;
    if (!noLogo && !pertoDaEstrela(ev.clientX, ev.clientY)) return;
    ev.preventDefault(); ev.stopPropagation();
    pegar(ev);
  }, true);

  function pegar(ev) {
    var h = casa(); if (!h) return;
    if (!ativa()) {
      // assume o lugar do SVG exatamente como ele está (inclinado pelo hover)
      e.x = h.x; e.y = h.y; e.vx = e.vy = e.va = e.ve = 0;
      e.ang = INCLINACAO_HOVER; e.escala = 1.12;
    }
    if (e.membros < 0.05) { e.pernas = [{t: 0, w: 0}, {t: 0, w: 0}]; e.bracos = [{t: -1.9, w: 0}, {t: 1.9, w: 0}]; e.ax = e.ay = 0; }
    e.modo = 'segurando'; e.tempo = 0; e.volta = null; e.susto = 0; e.hover = true;
    e.pegaX = e.x - ev.clientX; e.pegaY = e.y - ev.clientY;
    ponteiro.x = ev.clientX; ponteiro.y = ev.clientY; ponteiro.id = ev.pointerId;
    ponteiro.desceuEm = performance.now(); ponteiro.moveu = 0;
    ponteiro.amostras = [{x: ev.clientX, y: ev.clientY, t: ponteiro.desceuEm}];
    try { document.body.setPointerCapture(ev.pointerId); } catch (erro) {}
    raiz.classList.add('arrastando-estrela');
    som('pegar');
    ativar();
  }

  window.addEventListener('pointermove', function (ev) {
    var agora = performance.now(), dx = ev.clientX - ponteiro.x, dy = ev.clientY - ponteiro.y;
    ponteiro.x = ev.clientX; ponteiro.y = ev.clientY;
    if (e.modo === 'segurando') {
      ponteiro.moveu += Math.hypot(dx, dy);
      ponteiro.amostras.push({x: ev.clientX, y: ev.clientY, t: agora});
      while (ponteiro.amostras.length > 2 && agora - ponteiro.amostras[0].t > 100) ponteiro.amostras.shift();
    } else if (e.modo === 'estourado') {
      chutarPedacos(ev.clientX, ev.clientY, false, dx, dy);
    } else if (ativa() && e.modo === 'casa') {
      var h = casa(), perto = !!h && Math.hypot(ev.clientX - h.x, ev.clientY - h.y) < 26;
      if (perto !== e.hover) { e.hover = perto; ativar(); }
    }
  }, {passive: true});

  function soltar() {
    if (e.modo !== 'segurando') return;
    raiz.classList.remove('arrastando-estrela');
    try { document.body.releasePointerCapture(ponteiro.id); } catch (erro) {}
    var agora = performance.now(), a = ponteiro.amostras, vx = 0, vy = 0;
    if (a.length >= 2) {
      var p0 = a[0], p1 = a[a.length - 1], dt = (p1.t - p0.t) / 1000;
      if (agora - p1.t < 80 && dt > 0.008) { vx = (p1.x - p0.x) / dt; vy = (p1.y - p0.y) / dt; }
    }
    var vel = Math.hypot(vx, vy);
    if (vel > 4800) { vx *= 4800 / vel; vy *= 4800 / vel; vel = 4800; }
    e.hover = false;
    if (ponteiro.moveu < 6 && agora - ponteiro.desceuEm < 350) { cutucar(); return; }
    if (vel > 650) {
      e.modo = 'voando'; e.tempo = 0; e.vx = vx; e.vy = vy;
      e.va = limitar(vx * 0.006, -22, 22) + acaso(-3, 3);
      som('jogar', Math.min(1, vel / 3500));
    } else iniciarVolta();
  }
  window.addEventListener('pointerup', soltar);
  window.addEventListener('pointercancel', soltar);
  window.addEventListener('blur', soltar);

  function cutucar() {
    e.ve -= 9; e.va += (Math.random() < 0.5 ? -1 : 1) * 9;
    faiscas(e.x, e.y, 10, 170);
    som('cutucar');
    iniciarVolta();
  }
  document.addEventListener('dblclick', function (ev) {
    if (!(ev.target.closest && ev.target.closest('#logo-app'))) return;
    if (e.modo !== 'casa' && e.modo !== 'voltando') return;
    var h = casa(); if (!h) return;
    if (!ativa()) { e.x = h.x; e.y = h.y; e.ang = 0; e.escala = 1; }
    e.va += 34; faiscas(h.x, h.y, 18, 260); anel(h.x, h.y, 46, 0.5);
    som('girar'); ativar();
  });

  window.addEventListener('resize', function () { medir(); if (ativa()) ativar(); });
  // tema ou cor do setor mudou: relê as cores e redesenha
  new MutationObserver(function () { cores.lidoEm = -1e9; if (ativa()) ativar(); })
    .observe(raiz, {attributes: true, attributeFilter: ['data-tema', 'data-cor-setor']});

  // ---------- voltar para casa (arco de estrela cadente) ----------
  function iniciarVolta() {
    var h = casa(); if (!h) { encerrar(); return; }
    var dist = Math.hypot(h.x - e.x, h.y - e.y);
    if (dist < 10) { e.modo = 'casa'; e.tempo = 0; return; }
    e.volta = {
      x0: e.x, y0: e.y, dist: dist, lado: Math.random() < 0.5 ? -1 : 1,
      c1x: e.x + limitar(e.vx * 0.12, -260, 260), c1y: e.y + limitar(e.vy * 0.12, -260, 260),
      dur: limitar(0.4 + dist / 1500, 0.4, 1.15), ang0: e.ang, esc0: e.escala
    };
    e.modo = 'voltando'; e.tempo = 0;
    if (dist > 120) som('voltar', Math.min(1, dist / 900));
  }

  // ---------- rachar e estourar ----------
  function rachar(nx, ny) {
    var d = rodar(nx, ny, -e.ang), a = Math.atan2(d.y, d.x), r0 = raioNaDirecao(a);
    var x = Math.cos(a) * r0 * 0.97, y = Math.sin(a) * r0 * 0.97, dir = a + Math.PI;
    var linha = [{x: x, y: y}], passos = 4 + (Math.random() * 2 | 0), passo = Math.max(1.1, r0 * 0.17);
    for (var i = 0; i < passos; i++) {
      dir += acaso(-0.6, 0.6); x += Math.cos(dir) * passo * acaso(0.8, 1.2); y += Math.sin(dir) * passo * acaso(0.8, 1.2);
      linha.push({x: x, y: y});
    }
    var linhas = [linha];
    if (linha.length > 3) {
      var b = linha[2], dirB = dir + (Math.random() < 0.5 ? -1 : 1) * acaso(0.7, 1.1), galho = [{x: b.x, y: b.y}];
      for (var j = 0; j < 2; j++) { b = {x: b.x + Math.cos(dirB) * passo * 0.8, y: b.y + Math.sin(dirB) * passo * 0.8}; galho.push(b); dirB += acaso(-0.5, 0.5); }
      linhas.push(galho);
    }
    e.rachaduras.push({linhas: linhas, nasceu: 0});
  }

  function bater(nx, ny, impacto, raio) {
    e.susto = 0.7; e.ve -= Math.min(10, impacto * 0.004);
    faiscas(e.x + nx * raio, e.y + ny * raio, Math.round(Math.min(16, 4 + impacto / 280)), Math.min(520, impacto * 0.25), nx, ny);
    if (impacto > FORCA_RACHAR) {
      rachar(nx, ny);
      tremerApp(Math.min(7, impacto / 500));
      if (e.rachaduras.length >= RACHADURAS_PARA_ESTOURAR) { estourar(); return true; }
      som('trincar', Math.min(1, impacto / 3500));
    } else {
      tremerApp(impacto / 700);
      som('quicar', Math.min(1, impacto / 1400));
    }
    return false;
  }

  function estourar() {
    var h = casa(), tam = (h ? h.tam : 1.5) * e.escala, N = contorno.length;
    var cortes = [], inicio = Math.random() * 4 | 0, pos = inicio;
    while (pos < inicio + N) { cortes.push(pos); pos += 3 + (Math.random() * 3 | 0); }
    var poligonos = [];
    cortes.forEach(function (a0, k) {
      var a1 = k + 1 < cortes.length ? cortes[k + 1] : inicio + N, arco = [];
      for (var j = a0; j <= a1; j++) arco.push(contorno[j % N]);
      var f = acaso(0.35, 0.6), dentro = arco.map(function (p) { return {x: p.x * f, y: p.y * f}; });
      poligonos.push([{x: 0, y: 0}].concat(dentro));                // pedaço do miolo
      poligonos.push(dentro.concat(arco.slice().reverse()));       // pedaço da ponta
    });
    e.fragmentos = poligonos.map(function (poli) {
      var cx = 0, cy = 0;
      poli.forEach(function (p) { cx += p.x; cy += p.y; });
      cx /= poli.length; cy /= poli.length;
      var pts = poli.map(function (p) { return {x: p.x - cx, y: p.y - cy}; });
      var raio = Math.max.apply(null, pts.map(function (p) { return Math.hypot(p.x, p.y); }));
      var w = rodar(cx * tam, cy * tam, e.ang), n = Math.hypot(w.x, w.y) || 1, forca = acaso(380, 1100);
      return {
        pts: pts, cx: cx, cy: cy, raio: raio, tam: tam / e.escala, escala: e.escala,
        x: e.x + w.x, y: e.y + w.y, ang: e.ang, va: acaso(-14, 14), brilho: 0,
        vx: w.x / n * forca + e.vx * 0.25 + acaso(-120, 120), vy: w.y / n * forca + e.vy * 0.25 - 260
      };
    });
    faiscas(e.x, e.y, 46, 620); anel(e.x, e.y, 120, 0.6); anel(e.x, e.y, 70, 0.4);
    e.rachaduras = []; e.membros = 0; e.rosto = 0; e.rastro = [];
    e.modo = 'estourado'; e.tempo = 0;
    raiz.classList.add('estrela-quebrada');
    tremerApp(10);
    som('estourar');
  }

  function chutarPedacos(x, y, clique, dx, dy) {
    var acertou = false;
    e.fragmentos.forEach(function (f) {
      if (Math.hypot(f.x - x, f.y - y) > (clique ? 30 : 40)) return;
      acertou = true;
      if (clique) { f.vy -= acaso(500, 900); f.vx += (f.x - x) * 14; f.va += acaso(-30, 30); }
      else { f.vx += limitar(dx * 14, -400, 400); f.vy += limitar(dy * 14, -400, 400) - 60; f.va += acaso(-6, 6); }
    });
    if (acertou && clique) som('tilintar', 0.8);
  }

  function iniciarJuntar() {
    e.modo = 'juntando'; e.tempo = 0;
    var ordem = e.fragmentos.map(function (f, i) { return i; }).sort(function () { return Math.random() - 0.5; });
    ordem.forEach(function (i, k) { var f = e.fragmentos[i]; f.atraso = 0.95 + k * 0.045; f.saida = null; f.chegou = false; });
    som('brilhar');
  }

  function reviver(h) {
    e.fragmentos = []; e.rachaduras = [];
    e.modo = 'casa'; e.tempo = 0; e.x = h.x; e.y = h.y; e.ang = 0; e.va = 0; e.escala = 1; e.ve = -11;
    raiz.classList.remove('estrela-quebrada');
    faiscas(h.x, h.y, 30, 380); anel(h.x, h.y, 90, 0.7); anel(h.x, h.y, 50, 0.45);
    som('reviver');
  }

  // ---------- física, a cada quadro ----------
  function passo(dt, h, agora) {
    e.tempo += dt;
    var vx0 = e.vx, vy0 = e.vy, alvoEsc = 1, base, alvoAng;

    if (e.modo === 'segurando') {
      var tx = ponteiro.x + e.pegaX, ty = ponteiro.y + e.pegaY;
      e.pegaX *= Math.exp(-4 * dt); e.pegaY *= Math.exp(-4 * dt);   // vai centralizando na mão
      e.vx += ((tx - e.x) * 520 - e.vx * 26) * dt; e.vy += ((ty - e.y) * 520 - e.vy * 26) * dt;
      e.x += e.vx * dt; e.y += e.vy * dt;
      base = Math.round(e.ang / QUARTO) * QUARTO;
      alvoAng = base + limitar(e.vx * 0.0011, -0.8, 0.8);
      e.va += ((alvoAng - e.ang) * 160 - e.va * 14) * dt; e.ang += e.va * dt;
      alvoEsc = ESCALA_SEGURANDO;
      // balançar muito deixa tonta
      e.tontura = Math.max(0, e.tontura + Math.hypot(e.ax, e.ay) * dt * 0.00012 - dt * 0.8);
      if (e.tontura > 2.2 && e.tonto <= 0) { e.tonto = 2.6; e.tontura = 0; som('tonto'); }
    } else if (e.modo === 'voando') {
      e.x += e.vx * dt; e.y += e.vy * dt;
      var atrito = Math.exp(-0.55 * dt); e.vx *= atrito; e.vy *= atrito; e.vy += 120 * dt;
      e.ang += e.va * dt; e.va *= Math.exp(-0.8 * dt);
      alvoEsc = 1.15;
      var raio = 10 * h.tam * e.escala, imp;
      if (e.x < raio && e.vx < 0) { imp = -e.vx; e.x = raio; e.vx = imp * 0.55; e.va += e.vy * 0.004; if (bater(-1, 0, imp, raio)) return; }
      if (e.x > larg - raio && e.vx > 0) { imp = e.vx; e.x = larg - raio; e.vx = -imp * 0.55; e.va -= e.vy * 0.004; if (bater(1, 0, imp, raio)) return; }
      if (e.y < raio && e.vy < 0) { imp = -e.vy; e.y = raio; e.vy = imp * 0.55; e.va -= e.vx * 0.004; if (bater(0, -1, imp, raio)) return; }
      if (e.y > alt - raio && e.vy > 0) { imp = e.vy; e.y = alt - raio; e.vy = -imp * 0.55; e.va += e.vx * 0.004; if (bater(0, 1, imp, raio)) return; }
      if (e.tempo > 1.5 || Math.hypot(e.vx, e.vy) < 230) iniciarVolta();
    } else if (e.modo === 'voltando') {
      var v = e.volta, t = limitar(e.tempo / v.dur, 0, 1), s = suavizar(t), u = 1 - s;
      var c2x = h.x + v.lado * v.dist * 0.22, c2y = h.y - Math.min(v.dist * 0.35, 220);
      var nx = u * u * u * v.x0 + 3 * u * u * s * v.c1x + 3 * u * s * s * c2x + s * s * s * h.x;
      var ny = u * u * u * v.y0 + 3 * u * u * s * v.c1y + 3 * u * s * s * c2y + s * s * s * h.y;
      e.vx = (nx - e.x) / dt; e.vy = (ny - e.y) / dt; e.x = nx; e.y = ny;
      var angFinal = Math.round(v.ang0 / QUARTO) * QUARTO + (v.dist > 60 ? Math.PI * 2 * v.lado : 0);
      e.ang = v.ang0 + (angFinal - v.ang0) * s; e.va = 0;
      e.escala = v.esc0 + (1 - v.esc0) * s; e.ve = 0;
      if (t >= 1) {
        e.modo = 'casa'; e.tempo = 0; e.vx = e.vy = 0; e.ang = angFinal;
        if (v.dist > 60) { e.ve = -6; faiscas(h.x, h.y, 10, 160); som('pousar'); }
      }
    } else if (e.modo === 'casa') {
      e.x = h.x; e.y = h.y; e.vx = e.vy = 0;
      base = Math.round(e.ang / QUARTO) * QUARTO;
      alvoAng = base + (e.hover ? INCLINACAO_HOVER : 0);
      e.va += ((alvoAng - e.ang) * 140 - e.va * 9) * dt; e.ang += e.va * dt;
      alvoEsc = e.hover ? 1.12 : 1;
    } else if (e.modo === 'estourado') {
      fisicaPedacos(dt, agora);
      if (e.tempo > ESPERA_REVIVER) iniciarJuntar();
    } else if (e.modo === 'juntando') {
      juntarPedacos(dt, h);
      if (e.modo !== 'juntando') return;
    }

    // mola do tamanho (o "boing")
    if (e.modo !== 'voltando') {
      e.ve += ((alvoEsc - e.escala) * 320 - e.ve * 12) * dt;
      e.escala = Math.max(0.5, e.escala + e.ve * dt);
    }

    // aceleração sentida pelo corpo (move as perninhas e os bracinhos)
    var rax = limitar((e.vx - vx0) / dt, -30000, 30000), ray = limitar((e.vy - vy0) / dt, -30000, 30000);
    e.ax += (rax - e.ax) * 0.5; e.ay += (ray - e.ay) * 0.5;

    var querMembros = e.modo === 'segurando' ? 1 : 0;
    e.membros += (querMembros - e.membros) * Math.min(1, dt * (querMembros ? 7 : 5));
    var querRosto = (e.modo === 'segurando' || e.modo === 'voando' || (e.modo === 'voltando' && e.volta.dist > 60)) ? 1 : 0;
    e.rosto += (querRosto - e.rosto) * Math.min(1, dt * (querRosto ? 8 : 3));
    if (e.membros > 0.01) atualizarMembros(dt);

    e.susto -= dt; e.tonto -= dt;
    e.piscar -= dt; e.piscando -= dt;
    if (e.piscar <= 0) { e.piscando = 0.13; e.piscar = acaso(2, 5); }
    e.rachaduras.forEach(function (r) { r.nasceu = Math.min(1, r.nasceu + dt * 7); });

    // rastro de estrela cadente
    if (e.modo === 'voando' || e.modo === 'voltando') {
      e.rastro.push({x: e.x, y: e.y});
      if (e.rastro.length > 16) e.rastro.shift();
      for (var k = 0; k < 2; k++) particula(e.x + acaso(-4, 4), e.y + acaso(-4, 4), acaso(-40, 40) - e.vx * 0.05, acaso(-40, 40) - e.vy * 0.05, acaso(0.3, 0.6), acaso(1, 2.4));
    } else if (e.rastro.length) { e.rastro.shift(); if (e.rastro.length) e.rastro.shift(); }
  }

  function atualizarMembros(dt) {
    var L = 24, Lb = 15, g = GRAVIDADE * 0.9, velocidade = Math.hypot(e.vx, e.vy);
    // o tranco sentido pelos membros é limitado, para não darem a volta por cima
    var ax = limitar(e.ax, -7000, 7000), ay = limitar(e.ay, -7000, 7000);
    e.pernas.forEach(function (p) {
      // pêndulo pendurado num ponto que acelera
      var acc = -((g - ay) * Math.sin(p.t) + ax * Math.cos(p.t)) / L - p.w * 4.5;
      p.w = limitar(p.w + acc * dt, -30, 30); p.t += p.w * dt;
      if (Math.abs(p.t) > 2.3) { p.t = limitar(p.t, -2.3, 2.3); p.w *= -0.3; }
    });
    e.bracos.forEach(function (b, i) {
      var repouso = (i === 0 ? -1 : 1) * 1.9;
      // parada na mão: acena com o bracinho direito
      if (i === 1 && e.modo === 'segurando' && velocidade < 60 && e.tempo > 0.5) repouso = 2.5 + Math.sin(e.tempo * 9) * 0.45;
      var acc = -(b.t - repouso) * 60 - ((g * 0.3 - ay) * Math.sin(b.t) + ax * Math.cos(b.t)) / Lb * 0.6 - b.w * 5;
      b.w = limitar(b.w + acc * dt, -30, 30); b.t += b.w * dt;
      if (Math.abs(b.t) > 3.1) { b.t = limitar(b.t, -3.1, 3.1); b.w *= -0.3; }
    });
  }

  function fisicaPedacos(dt, agora) {
    e.fragmentos.forEach(function (f) {
      f.vy += GRAVIDADE * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.ang += f.va * dt;
      var rr = f.raio * f.tam * f.escala * 0.7;
      if (f.y > alt - rr) {
        f.y = alt - rr;
        if (f.vy > 0) {
          var imp = f.vy; f.vy = -imp * 0.32; f.vx *= 0.75; f.va *= 0.6;
          if (imp > 260 && agora - e.ultimoTilintar > 45) { e.ultimoTilintar = agora; som('tilintar', Math.min(1, imp / 1500)); }
        }
        if (Math.abs(f.vy) < 40) { f.vy = 0; f.vx *= Math.exp(-7 * dt); f.va *= Math.exp(-7 * dt); }
      }
      if (f.y < rr && f.vy < 0) { f.y = rr; f.vy = -f.vy * 0.4; }
      if (f.x < rr && f.vx < 0) { f.x = rr; f.vx = -f.vx * 0.4; }
      if (f.x > larg - rr && f.vx > 0) { f.x = larg - rr; f.vx = -f.vx * 0.4; }
    });
  }

  function juntarPedacos(dt, h) {
    var todos = true;
    e.fragmentos.forEach(function (f) {
      var ax = h.x + f.cx * h.tam, ay = h.y + f.cy * h.tam;
      if (e.tempo < f.atraso) {
        // brilhando e flutuando um pouco antes de partir
        f.brilho = Math.min(1, e.tempo / 0.8);
        f.y -= 26 * dt * f.brilho; f.ang += f.va * dt * 0.15; f.va *= Math.exp(-3 * dt);
        todos = false; return;
      }
      if (!f.saida) f.saida = {x: f.x, y: f.y, ang: f.ang, escala: f.escala};
      var p = limitar((e.tempo - f.atraso) / 0.75, 0, 1), s = suavizar(p), u = 1 - s;
      var cx = (f.saida.x + ax) / 2, cy = Math.min(f.saida.y, ay) - 160;
      var nx = u * u * f.saida.x + 2 * u * s * cx + s * s * ax, ny = u * u * f.saida.y + 2 * u * s * cy + s * s * ay;
      if (p < 1 && Math.random() < 0.6) particula(nx, ny, acaso(-30, 30), acaso(-30, 30), acaso(0.25, 0.5), acaso(0.8, 1.8));
      f.x = nx; f.y = ny;
      var voltaInteira = Math.round(f.saida.ang / (Math.PI * 2)) * Math.PI * 2;
      f.ang = f.saida.ang + (voltaInteira - f.saida.ang) * s;
      f.escala = f.saida.escala + (1 - f.saida.escala) * s;
      f.tam = h.tam;
      if (p < 1) todos = false;
    });
    if (todos) reviver(h);
  }

  function atualizarParticulas(dt) {
    e.particulas = e.particulas.filter(function (p) {
      p.vida -= dt;
      if (p.tipo === 'ponto') { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.vx *= Math.exp(-2 * dt); }
      return p.vida > 0;
    });
  }

  // ---------- desenho ----------
  function desenhar(h) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, tela.width, tela.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    desenharRastro(h);
    if (e.modo === 'estourado' || e.modo === 'juntando') desenharPedacos();
    else { desenharMembros(h); desenharCorpo(h); }
    desenharParticulas();
  }

  function desenharRastro(h) {
    var n = e.rastro.length; if (n < 2) return;
    var raio = 10 * h.tam * e.escala;
    ctx.save(); ctx.lineCap = 'round';
    if (!cores.claro) ctx.globalCompositeOperation = 'lighter';
    for (var i = 1; i < n; i++) {
      var q = i / n;
      ctx.strokeStyle = 'rgba(' + cores.rgb + ',' + (q * 0.55) + ')';
      ctx.lineWidth = raio * 0.9 * q;
      ctx.beginPath(); ctx.moveTo(e.rastro[i - 1].x, e.rastro[i - 1].y); ctx.lineTo(e.rastro[i].x, e.rastro[i].y); ctx.stroke();
    }
    ctx.restore();
  }

  function corMembros() { return cores.claro ? cores.escuroClaro : cores.preenchimento; }

  function desenharMembros(h) {
    if (e.membros < 0.01) return;
    var s = h.tam * e.escala, m = e.membros;
    ctx.save();
    ctx.strokeStyle = corMembros(); ctx.fillStyle = corMembros();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 3;
    // perninhas: coxa + canela com joelho que dobra conforme o balanço
    [-1, 1].forEach(function (lado, i) {
      var p = e.pernas[i], a = rodar(lado * 1.1 * s, 4.5 * s, e.ang);
      var x0 = e.x + a.x, y0 = e.y + a.y, L = 24 * m;
      var dx = Math.sin(p.t), dy = Math.cos(p.t), dobra = limitar(p.w * 0.25, -4, 4) * m;
      var jx = x0 + dx * L * 0.5 - dy * dobra, jy = y0 + dy * L * 0.5 + dx * dobra;
      var px = x0 + dx * L, py = y0 + dy * L;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(jx, jy, px, py); ctx.stroke();
      ctx.save(); ctx.translate(px, py); ctx.rotate(-p.t * 0.5);
      ctx.beginPath(); ctx.ellipse(lado * 1.5 * m, 0.4, 3.6 * m, 2.2 * m, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });
    // bracinhos: curtos, com mãozinha redonda
    ctx.lineWidth = 2.5;
    [-1, 1].forEach(function (lado, i) {
      var b = e.bracos[i], a = rodar(lado * 2.6 * s, -0.8 * s, e.ang);
      var x0 = e.x + a.x, y0 = e.y + a.y, L = 15 * m;
      var px = x0 + Math.sin(b.t) * L, py = y0 + Math.cos(b.t) * L;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(px, py); ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py, 2.6 * m, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }

  function desenharCorpo(h) {
    var s = h.tam * e.escala;
    ctx.save();
    ctx.translate(e.x, e.y); ctx.rotate(e.ang); ctx.scale(s, s);
    ctx.save(); ctx.translate(-12, -12);
    // brilho em duas camadas, como o drop-shadow do SVG
    ctx.fillStyle = cores.preenchimento;
    ctx.shadowColor = 'rgba(' + cores.rgb + ',' + (cores.claro ? 0.45 : 0.5) + ')'; ctx.shadowBlur = 18 * dpr; ctx.fill(CAMINHO);
    ctx.shadowColor = 'rgba(' + cores.rgb + ',' + (cores.claro ? 0.8 : 0.9) + ')'; ctx.shadowBlur = 6 * dpr; ctx.fill(CAMINHO);
    ctx.shadowBlur = 0;
    if (cores.claro) { ctx.lineWidth = 0.45; ctx.strokeStyle = cores.escuroClaro; ctx.stroke(CAMINHO); }
    if (e.rachaduras.length) {
      ctx.save(); ctx.clip(CAMINHO); ctx.translate(12, 12);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      e.rachaduras.forEach(function (r) {
        r.linhas.forEach(function (linha) {
          var n = Math.max(2, Math.ceil(linha.length * r.nasceu));
          ctx.beginPath();
          for (var i = 0; i < n; i++) i ? ctx.lineTo(linha[i].x, linha[i].y) : ctx.moveTo(linha[i].x, linha[i].y);
          ctx.strokeStyle = 'rgba(18, 22, 12, .82)'; ctx.lineWidth = 0.7; ctx.stroke();
          ctx.save(); ctx.translate(0.28, 0.28); ctx.strokeStyle = 'rgba(255, 255, 255, .5)'; ctx.lineWidth = 0.28; ctx.stroke(); ctx.restore();
        });
      });
      ctx.restore();
    }
    ctx.restore();
    if (e.rosto > 0.02) desenharRosto();
    ctx.restore();
  }

  // rostinho no sistema de unidades da estrela (centro 0,0)
  function desenharRosto() {
    var olhar = rodar(e.vx, e.vy, -e.ang), n = Math.hypot(olhar.x, olhar.y), velocidade = Math.hypot(e.vx, e.vy);
    var ox = n > 20 ? olhar.x / n * 0.45 : 0, oy = n > 20 ? olhar.y / n * 0.35 : 0;
    var tinta = 'rgba(20, 24, 14, .92)';
    ctx.save();
    ctx.globalAlpha = e.rosto;
    ctx.lineCap = 'round'; ctx.strokeStyle = tinta; ctx.fillStyle = tinta;
    [-1, 1].forEach(function (lado) {
      var x = lado * 2.3, y = -1.5;
      if (e.susto > 0) {                       // apertou os olhos: > <
        ctx.lineWidth = 0.42; ctx.beginPath();
        ctx.moveTo(x - lado * 0.8, y - 0.8); ctx.lineTo(x + lado * 0.5, y); ctx.lineTo(x - lado * 0.8, y + 0.8); ctx.stroke();
      } else if (e.tonto > 0) {                // tonta: olhos em espiral
        ctx.lineWidth = 0.3; ctx.beginPath();
        for (var k = 0; k <= 18; k++) {
          var a = k * 0.7 + e.tempo * 9 * lado, r = 0.1 + k * 0.055;
          k ? ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        ctx.stroke();
      } else {
        var aberto = e.piscando > 0 ? 0.12 : 1;
        ctx.beginPath(); ctx.ellipse(x + ox, y + oy, 0.85, 1.15 * aberto, 0, 0, Math.PI * 2); ctx.fill();
        if (aberto > 0.5) { ctx.fillStyle = 'rgba(255, 255, 255, .9)'; ctx.beginPath(); ctx.arc(x + ox + 0.3, y + oy - 0.4, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = tinta; }
      }
    });
    // bochechas
    ctx.fillStyle = 'rgba(255, 110, 140, .45)';
    ctx.beginPath(); ctx.ellipse(-3.3, 0.5, 0.8, 0.5, 0, 0, Math.PI * 2); ctx.ellipse(3.3, 0.5, 0.8, 0.5, 0, 0, Math.PI * 2); ctx.fill();
    // boca: "o" quando assusta ou voa rápido, sorriso no resto
    ctx.fillStyle = tinta; ctx.lineWidth = 0.38;
    if (e.susto > 0 || e.tonto > 0 || velocidade > 900) { ctx.beginPath(); ctx.ellipse(0, 1.3, 0.55, 0.7, 0, 0, Math.PI * 2); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(0, 0.5, 1, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke(); }
    ctx.restore();
  }

  function desenharPedacos() {
    e.fragmentos.forEach(function (f) {
      var s = f.tam * f.escala, b = f.brilho || 0;
      ctx.save();
      ctx.translate(f.x, f.y); ctx.rotate(f.ang); ctx.scale(s, s);
      ctx.beginPath();
      f.pts.forEach(function (p, i) { i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); });
      ctx.closePath();
      ctx.shadowColor = 'rgba(' + cores.rgb + ',' + (0.5 + 0.5 * b) + ')'; ctx.shadowBlur = (4 + 20 * b) * dpr;
      ctx.fillStyle = cores.preenchimento; ctx.fill();
      ctx.shadowBlur = 0;
      if (b > 0) { ctx.globalAlpha = b * 0.55; ctx.fillStyle = '#fff'; ctx.fill(); ctx.globalAlpha = 1; }
      ctx.lineWidth = 0.25; ctx.strokeStyle = cores.claro ? cores.escuroClaro : 'rgba(0, 0, 0, .35)'; ctx.stroke();
      ctx.restore();
    });
  }

  function desenharParticulas() {
    if (!e.particulas.length) return;
    ctx.save();
    if (!cores.claro) ctx.globalCompositeOperation = 'lighter';
    e.particulas.forEach(function (p) {
      var q = p.vida / p.max;
      if (p.tipo === 'anel') {
        var t = 1 - q, raio = p.tam * (1 - Math.pow(1 - t, 3));
        ctx.strokeStyle = 'rgba(' + cores.rgb + ',' + (q * 0.8) + ')'; ctx.lineWidth = 3 * q + 0.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, raio, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(' + cores.rgb + ',' + q + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.tam * (0.5 + 0.5 * q), 0, Math.PI * 2); ctx.fill();
        if (!cores.claro) { ctx.fillStyle = 'rgba(255, 255, 255,' + (q * 0.7) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.tam * 0.35 * q, 0, Math.PI * 2); ctx.fill(); }
      }
    });
    ctx.restore();
  }

  // ---------- laço ----------
  function quadro(agora) {
    if (!rodando) return;
    var dt = Math.min(0.033, (agora - ultimoQuadro) / 1000) || 0.016;
    ultimoQuadro = agora;
    var h = casa();
    if (!h) { encerrar(); return; }
    lerCores(agora);
    passo(dt, h, agora);
    atualizarParticulas(dt);
    desenhar(h);
    if (descansou()) return;
    requestAnimationFrame(quadro);
  }

  // parou tudo em casa: devolve para o SVG (ou deixa desenhada, se rachada) e para o laço
  function descansou() {
    if (e.modo !== 'casa' || e.hover) return false;
    var base = Math.round(e.ang / QUARTO) * QUARTO;
    var quieta = Math.abs(e.ve) < 0.02 && Math.abs(e.escala - 1) < 0.003 && Math.abs(e.va) < 0.02 && Math.abs(e.ang - base) < 0.003 &&
      e.membros < 0.01 && e.rosto < 0.01 && !e.particulas.length && !e.rastro.length;
    if (!quieta) return false;
    rodando = false;
    if (!e.rachaduras.length) { e.ang = 0; desativar(); }
    return true;
  }

  R.EstrelaViva = {estado: function () { return e; }};
})();
