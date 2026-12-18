/* ReqAW — abertura cinematográfica com som.
   Roda uma vez por sessão (F5 não repete). Clique, Esc, Enter ou espaço pulam.
   Devolve uma Promise que resolve quando a abertura começa a sair, para o app
   entrar por trás no momento certo. */
(function () {
  var R = window.ReqAW = window.ReqAW || {};
  var CHAVE = 'reqaw:abertura-exibida';
  var DURACAO = 4000;     // até começar a saída
  var IMPACTO = 1.8;      // segundos até a luz tocar o horizonte (sincroniza o som)

  // textura de grão de filme (gerada uma vez)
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

  // poeira flutuando, mais brilhante perto da luz
  function animarPoeira(tela, abertura) {
    var ctx = tela.getContext('2d'), particulas = [], largura, altura, ativo = true, inicio = performance.now();
    function medir() {
      var escala = window.devicePixelRatio || 1;
      largura = tela.clientWidth; altura = tela.clientHeight;
      tela.width = largura * escala; tela.height = altura * escala;
      ctx.setTransform(escala, 0, 0, escala, 0, 0);
    }
    medir();
    for (var i = 0; i < 90; i++) {
      particulas.push({x: Math.random(), y: Math.random(), r: Math.random() * 1.4 + .3, v: Math.random() * .012 + .004, fase: Math.random() * 6.28});
    }
    var cor = getComputedStyle(abertura).getPropertyValue('--feixe-rgb').trim() || '196, 246, 128';
    function quadro(agora) {
      if (!ativo) return;
      var t = (agora - inicio) / 1000;
      ctx.clearRect(0, 0, largura, altura);
      particulas.forEach(function (p) {
        p.y -= p.v / 60; if (p.y < -0.02) p.y = 1.02;
        var x = (p.x + Math.sin(t * .4 + p.fase) * .004) * largura, y = p.y * altura;
        var pertoDaLuz = Math.max(0, 1 - Math.abs(x - largura / 2) / 160);
        var luzLigada = Math.min(1, Math.max(0, t - .5));
        var alfa = .08 + pertoDaLuz * .6 * luzLigada;
        ctx.beginPath();
        ctx.fillStyle = 'rgba(' + cor + ',' + alfa.toFixed(3) + ')';
        ctx.arc(x, y, p.r + pertoDaLuz * luzLigada * .8, 0, 6.283);
        ctx.fill();
      });
      requestAnimationFrame(quadro);
    }
    requestAnimationFrame(quadro);
    window.addEventListener('resize', medir);
    return function parar() { ativo = false; window.removeEventListener('resize', medir); };
  }

  R.Abertura = {
    deveExibir: function () { try { return !sessionStorage.getItem(CHAVE); } catch (e) { return true; } },

    exibir: function () {
      try { sessionStorage.setItem(CHAVE, '1'); } catch (e) {}
      return new Promise(function (resolver) {
        var el = document.createElement('div');
        el.className = 'abertura';
        el.innerHTML =
          '<div class="abertura-cena">' +
            '<canvas class="abertura-poeira"></canvas>' +
            '<div class="abertura-clarao"></div>' +
            '<div class="abertura-feixe"><span class="halo"></span><span class="nucleo"></span><span class="gota"></span></div>' +
            '<div class="abertura-horizonte"></div>' +
            '<div class="abertura-onda"></div>' +
            '<div class="abertura-marca">' +
              '<svg class="abertura-estrela" viewBox="0 0 24 24"><path d="M12 2c.6 5.4 4.6 9.4 10 10-5.4.6-9.4 4.6-10 10-.6-5.4-4.6-9.4-10-10 5.4-.6 9.4-4.6 10-10z"/></svg>' +
              '<h1 class="abertura-nome"><span>R</span><span>e</span><span>q</span><span class="destaque">A</span><span class="destaque">W</span></h1>' +
              '<div class="abertura-reflexo"></div>' +
              '<p class="abertura-frase">Solicitações entre setores</p>' +
            '</div>' +
            '<div class="abertura-vinheta"></div>' +
            '<div class="abertura-grao"></div>' +
          '</div>' +
          '<button class="abertura-pular">Pular</button>';
        el.querySelector('.abertura-grao').style.backgroundImage = 'url(' + texturaGrao() + ')';
        document.body.appendChild(el);

        var pararPoeira = animarPoeira(el.querySelector('.abertura-poeira'), el);
        if (R.Sons) R.Sons.abertura(IMPACTO);

        var saiu = false, temporizador = setTimeout(sair, DURACAO);
        function sair() {
          if (saiu) return;
          saiu = true;
          clearTimeout(temporizador);
          document.removeEventListener('keydown', teclas, true);
          el.classList.add('saindo');
          resolver();
          setTimeout(function () { pararPoeira(); el.remove(); }, 720);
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
