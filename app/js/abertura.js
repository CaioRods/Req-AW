/* ReqAW — abertura cinematográfica com som.
   Roteiro (segundos):
     0,0  fundo acende; as seis luzes dos setores aparecem longe, girando
     0,3  as luzes começam a convergir em espiral, cada vez mais rápidas, com rastro
     1,5  IMPACTO: as luzes se encontram no centro → clarão, ondas nas cores dos
          setores e nasce a estrela (na cor do setor da conta, ou limão)
     1,8  o nome ReqAW sobe letra a letra; 2,3 a frase; 2,5 um reflexo passa
     3,4  a estrela voa até o logo do menu (ou até o centro da tela de login)
   Roda uma vez por sessão (F5 não repete). Clique, Esc, Enter ou espaço pulam.
   Devolve uma Promise que resolve quando a abertura começa a sair. */
(function () {
  var R = window.ReqAW = window.ReqAW || {};
  var CHAVE = 'reqaw:abertura-exibida';
  var DURACAO = 3400;     // até começar a saída
  var IMPACTO = 1.5;      // segundos até as luzes se encontrarem (sincroniza o som)
  var ESTRELA = 'M12 2c.6 5.4 4.6 9.4 10 10-5.4.6-9.4 4.6-10 10-.6-5.4-4.6-9.4-10-10 5.4-.6 9.4-4.6 10-10z';
  var CORES = ['info', 'acento', 'primaria', 'aviso', 'ciano', 'falha'];

  function texturaGrao() {
    var tela = document.createElement('canvas'), lado = 160;
    tela.width = tela.height = lado;
    var ctx = tela.getContext('2d'), img = ctx.createImageData(lado, lado);
    for (var i = 0; i < img.data.length; i += 4) {
      var v = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return tela.toDataURL();
  }
  function limitar(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function entradaCubica(x) { return x * x * x; }
  function saidaCubica(x) { return 1 - Math.pow(1 - x, 3); }
  // no tema claro as luzes ficam um pouco mais escuras para aparecerem no fundo pérola
  function ajustarRgb(rgb, claro) {
    if (!claro) return rgb;
    return rgb.split(',').map(function (n) { return Math.round(parseInt(n, 10) * 0.78); }).join(', ');
  }

  // para onde a estrela voa na saída: a estrela da tela de login ou o logo do menu
  function prepararVoo(el) {
    var estrela = el.querySelector('.abertura-estrela');
    var a = estrela.getBoundingClientRect(), alvoX, alvoY, escala;
    var logo = document.getElementById('logo-app'), cena = document.getElementById('cena-login');
    if (cena) {
      var c = cena.getBoundingClientRect();
      alvoX = c.left + c.width / 2; alvoY = c.top + c.height * 0.44; escala = 46 / a.width;
    } else if (logo) {
      var b = logo.getBoundingClientRect();
      if (!b.width) return;
      alvoX = b.left + b.width / 2; alvoY = b.top + b.height / 2; escala = 18 / a.width;
    } else return;
    estrela.style.setProperty('--voo-x', (alvoX - (a.left + a.width / 2)) + 'px');
    estrela.style.setProperty('--voo-y', (alvoY - (a.top + a.height / 2)) + 'px');
    estrela.style.setProperty('--voo-escala', escala.toFixed(3));
  }

  // cena em canvas: luzes convergindo, clarão e ondas
  function rodarCena(tela, obterCor) {
    var ctx = tela.getContext('2d'), largura, altura, inicio = performance.now(), ativo = true;
    var claro = document.documentElement.getAttribute('data-tema') === 'claro';
    function medir() {
      var e = window.devicePixelRatio || 1;
      largura = tela.clientWidth; altura = tela.clientHeight;
      tela.width = largura * e; tela.height = altura * e;
      ctx.setTransform(e, 0, 0, e, 0, 0);
    }
    medir();
    window.addEventListener('resize', medir);

    var luzes = CORES.map(function (cor, i) {
      var luz = R.luzDoSetor(cor);
      return {rgb: ajustarRgb(luz[0], claro), miolo: claro ? 'rgb(' + ajustarRgb(luz[0], true) + ')' : luz[1],
              angulo: i * Math.PI / 3 + 0.4, rastro: []};
    });
    // poeira de luz ao fundo, girando devagar
    var poeira = [];
    for (var i = 0; i < 70; i++) poeira.push({a: Math.random() * 6.283, r: 0.15 + Math.random() * 0.75, v: 0.02 + Math.random() * 0.05, t: Math.random() * 6});
    var corEstrela = null;

    function brilho(x, y, raio, rgb, alfa) {
      var g = ctx.createRadialGradient(x, y, 0, x, y, raio);
      g.addColorStop(0, 'rgba(' + rgb + ',' + alfa + ')');
      g.addColorStop(1, 'rgba(' + rgb + ',0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, raio, 0, 6.283); ctx.fill();
    }

    function quadro(agora) {
      if (!ativo || !tela.isConnected) { parar(); return; }
      var t = (agora - inicio) / 1000, cx = largura / 2, cy = altura * 0.42, base = Math.min(largura, altura);
      ctx.clearRect(0, 0, largura, altura);

      // poeira
      poeira.forEach(function (p) {
        var r = p.r * base * 0.7 * (1 - limitar(t / 6) * 0.3), a = p.a + t * p.v;
        var alfa = (0.25 + Math.sin(t * 2 + p.t) * 0.15) * limitar(t / 0.6);
        ctx.fillStyle = claro ? 'rgba(40,42,44,' + (alfa * 0.5).toFixed(3) + ')' : 'rgba(255,255,255,' + alfa.toFixed(3) + ')';
        ctx.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.7, 1.4, 1.4);
      });

      if (t < IMPACTO) {
        // luzes convergindo em espiral; o rastro é a própria curva nos instantes anteriores
        var p = limitar((t - 0.25) / (IMPACTO - 0.25));
        var aparece = limitar(t / 0.4);
        function ondeEsta(l, tt) {
          var pp = limitar((tt - 0.25) / (IMPACTO - 0.25));
          var r = base * 0.46 * (1 - entradaCubica(pp)), a = l.angulo + tt * 0.6 + entradaCubica(pp) * 4.2;
          return {x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.62};
        }
        luzes.forEach(function (l) {
          var atual = ondeEsta(l, t), x = atual.x, y = atual.y, passos = 26;
          var anterior = ondeEsta(l, Math.max(0, t - passos * 0.012));
          for (var k = passos - 1; k >= 0; k--) {
            var ponto = ondeEsta(l, Math.max(0, t - k * 0.012)), f = 1 - k / passos;
            ctx.strokeStyle = 'rgba(' + l.rgb + ',' + (f * 0.8 * aparece).toFixed(3) + ')';
            ctx.lineWidth = f * (2 + p * 2.5); ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(anterior.x, anterior.y); ctx.lineTo(ponto.x, ponto.y); ctx.stroke();
            anterior = ponto;
          }
          brilho(x, y, 26 + p * 14, l.rgb, 0.55 * aparece);
          ctx.fillStyle = l.miolo; ctx.globalAlpha = aparece;
          ctx.beginPath(); ctx.arc(x, y, 3.4 + p * 1.6, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1;
        });
        // o centro vai esquentando antes do encontro
        brilho(cx, cy, 40 + p * 80, claro ? '120,120,110' : '255,255,255', p * p * 0.35);
      } else {
        if (!corEstrela) corEstrela = ajustarRgb(obterCor(), claro);
        var d = t - IMPACTO;
        // clarão
        if (d < 0.6) brilho(cx, cy, base * (0.2 + d * 0.9), '255,255,250', (1 - d / 0.6) * (claro ? 0.9 : 0.75));
        // ondas, uma por setor, em sequência
        luzes.forEach(function (l, i) {
          var k = (d - i * 0.06) / 1.3; if (k <= 0 || k >= 1) return;
          var r = 24 + saidaCubica(k) * base * 0.55;
          ctx.strokeStyle = 'rgba(' + l.rgb + ',' + (0.6 * (1 - k)).toFixed(3) + ')'; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.62, 0, 0, 6.283); ctx.stroke();
        });
        // brilho que respira atrás da estrela, na cor dela
        brilho(cx, cy, 150 + Math.sin(d * 2.2) * 10, corEstrela, (claro ? 0.28 : 0.38) * limitar(d / 0.3));
      }
      requestAnimationFrame(quadro);
    }
    requestAnimationFrame(quadro);
    function parar() { ativo = false; window.removeEventListener('resize', medir); }
    return parar;
  }

  R.Abertura = {
    deveExibir: function () { try { return !sessionStorage.getItem(CHAVE); } catch (e) { return true; } },

    // opcoes.obterCor(): rgb da estrela (cor do setor da conta) — consultada no impacto
    exibir: function (opcoes) {
      opcoes = opcoes || {};
      try { sessionStorage.setItem(CHAVE, '1'); } catch (e) {}
      function corDaEstrela() {
        var rgb = null;
        try { rgb = opcoes.obterCor ? opcoes.obterCor() : null; } catch (e) {}
        return rgb || R.luzDoSetor('primaria')[0];
      }
      return new Promise(function (resolver) {
        var el = document.createElement('div');
        el.className = 'abertura';
        el.innerHTML =
          '<div class="abertura-fundo"></div>' +
          '<canvas class="abertura-cena" aria-hidden="true"></canvas>' +
          '<div class="abertura-marca">' +
            '<div class="abertura-estrela"><span class="bloom"></span>' +
              '<svg viewBox="0 0 24 24"><path d="' + ESTRELA + '"/></svg></div>' +
            '<h1 class="abertura-nome"><span>R</span><span>e</span><span>q</span><span class="destaque">A</span><span class="destaque">W</span></h1>' +
            '<p class="abertura-frase">Solicitações entre setores</p>' +
          '</div>' +
          '<div class="abertura-vinheta"></div>' +
          '<div class="abertura-grao"></div>' +
          '<button class="abertura-pular">Pular</button>';
        el.querySelector('.abertura-grao').style.backgroundImage = 'url(' + texturaGrao() + ')';
        document.body.appendChild(el);
        var pararCena = rodarCena(el.querySelector('.abertura-cena'), corDaEstrela);
        if (R.Sons) R.Sons.abertura(IMPACTO);
        // a cor da estrela e do "AW" é decidida no impacto (a conta já carregou)
        function acender() {
          if (el.classList.contains('impacto')) return;
          el.style.setProperty('--cor-estrela', corDaEstrela());
          el.classList.add('impacto');
        }
        var tempoCor = setTimeout(acender, IMPACTO * 1000 - 40);

        var saiu = false, temporizador = setTimeout(sair, DURACAO);
        function sair() {
          if (saiu) return;
          saiu = true;
          clearTimeout(temporizador); clearTimeout(tempoCor); acender();
          document.removeEventListener('keydown', teclas, true);
          prepararVoo(el);
          el.classList.add('saindo');
          resolver();
          setTimeout(function () { pararCena(); el.remove(); }, 1000);
        }
        function teclas(e) {
          if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sair(); }
        }
        el.addEventListener('click', sair);
        document.addEventListener('keydown', teclas, true);
      });
    }
  };
})();
