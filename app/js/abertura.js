/* ReqAW — abertura cinematográfica com som (sem feixe de luz).
   A estrela é desenhada em traço de luz, se preenche no impacto, o nome sobe e,
   na saída, a estrela voa até o logo do menu enquanto o app aparece por trás.
   Roda uma vez por sessão (F5 não repete). Clique, Esc, Enter ou espaço pulam.
   Devolve uma Promise que resolve quando a abertura começa a sair. */
(function () {
  var R = window.ReqAW = window.ReqAW || {};
  var CHAVE = 'reqaw:abertura-exibida';
  var DURACAO = 3300;     // até começar a saída
  var IMPACTO = 1.3;      // segundos até a estrela se preencher (sincroniza o som)
  var ESTRELA = 'M12 2c.6 5.4 4.6 9.4 10 10-5.4.6-9.4 4.6-10 10-.6-5.4-4.6-9.4-10-10 5.4-.6 9.4-4.6 10-10z';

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

  // calcula o voo da estrela até o logo do menu (se ele já estiver na página)
  function prepararVoo(el) {
    var estrela = el.querySelector('.abertura-estrela'), logo = document.getElementById('logo-app');
    if (!logo) return;
    var a = estrela.getBoundingClientRect(), b = logo.getBoundingClientRect();
    if (!b.width) return;
    estrela.style.setProperty('--voo-x', (b.left + b.width / 2 - (a.left + a.width / 2)) + 'px');
    estrela.style.setProperty('--voo-y', (b.top + b.height / 2 - (a.top + a.height / 2)) + 'px');
    estrela.style.setProperty('--voo-escala', (18 / a.width).toFixed(3));
  }

  R.Abertura = {
    deveExibir: function () { try { return !sessionStorage.getItem(CHAVE); } catch (e) { return true; } },

    exibir: function () {
      try { sessionStorage.setItem(CHAVE, '1'); } catch (e) {}
      return new Promise(function (resolver) {
        var el = document.createElement('div');
        el.className = 'abertura';
        el.innerHTML =
          '<div class="abertura-fundo"></div>' +
          '<div class="abertura-brilho"></div>' +
          '<div class="abertura-marca">' +
            '<div class="abertura-estrela"><span class="bloom"></span><span class="anel"></span><span class="anel dois"></span>' +
              '<svg viewBox="0 0 24 24"><path class="preenchimento" d="' + ESTRELA + '"/><path class="contorno" pathLength="80" d="' + ESTRELA + '"/></svg></div>' +
            '<h1 class="abertura-nome"><span>R</span><span>e</span><span>q</span><span class="destaque">A</span><span class="destaque">W</span></h1>' +
            '<p class="abertura-frase">Solicitações entre setores</p>' +
          '</div>' +
          '<div class="abertura-vinheta"></div>' +
          '<div class="abertura-grao"></div>' +
          '<button class="abertura-pular">Pular</button>';
        el.querySelector('.abertura-grao').style.backgroundImage = 'url(' + texturaGrao() + ')';
        document.body.appendChild(el);
        if (R.Sons) R.Sons.abertura(IMPACTO);

        var saiu = false, temporizador = setTimeout(sair, DURACAO);
        function sair() {
          if (saiu) return;
          saiu = true;
          clearTimeout(temporizador);
          document.removeEventListener('keydown', teclas, true);
          prepararVoo(el);
          el.classList.add('saindo');
          resolver();
          setTimeout(function () { el.remove(); }, 1000);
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
