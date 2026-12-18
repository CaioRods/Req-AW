/* ReqAW — a urgência ao pedir.
   Cada urgência tem o seu jeito de sair do botão "Enviar":
     baixa   → um avião de papel sai devagar, flutuando, com uma onda suave
     normal  → o avião sai firme na cor do setor, com uma onda
     alta    → âmbar: duas ondas, faíscas e as bordas da tela acendem de leve
     urgente → vermelho: a tela pisca nas bordas, treme, três ondas de choque,
               o avião sai disparado e o carimbo "URGENTE" bate no formulário
   Também pinta o seletor de urgência e explica cada opção. */
(function () {
  var R = window.ReqAW = window.ReqAW || {};

  var COR = {
    baixa:   '150, 160, 172',
    normal:  null,                // cor do setor (--primaria-rgb)
    alta:    '255, 176, 58',
    urgente: '255, 84, 84'
  };
  var DURACAO = {baixa: 1150, normal: 900, alta: 1000, urgente: 1350};
  var DICAS = {
    baixa:   'Sem pressa: o setor resolve quando der. O aviso chega discreto.',
    normal:  'No ritmo normal do setor.',
    alta:    'Tem prazo curto: o aviso chega com faixa âmbar e fica mais tempo na tela.',
    urgente: 'Para agora: o aviso chega em vermelho, com alerta, e só some quando alguém fechar.'
  };
  var AVIAO = '<svg viewBox="0 0 24 24"><path d="M3 11.2 20.6 4.1c.6-.2 1.1.3.9.9L14.4 22.6c-.2.6-1 .6-1.3.1l-3.2-6.4-6.6-3.3c-.6-.3-.5-1.1.1-1.3Z"/><path d="m9.9 16.3 4.6-6.1"/></svg>';

  function cssCor(prioridade) {
    return COR[prioridade] || getComputedStyle(document.documentElement).getPropertyValue('--primaria-rgb').trim() || '184, 243, 107';
  }

  // efeito de envio: devolve uma promessa que resolve quando o formulário pode fechar
  function enviar(prioridade, botao, modal) {
    prioridade = DURACAO[prioridade] ? prioridade : 'normal';
    var caixa = botao ? botao.getBoundingClientRect() : {left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0};
    var bx = caixa.left + caixa.width / 2, by = caixa.top + caixa.height / 2;
    // destino: sai pelo canto superior direito
    var dx = innerWidth - bx + 120, dy = -(by + 120);
    var angulo = Math.atan2(dy, dx) * 180 / Math.PI + 45;   // o desenho aponta para 45° (nordeste)

    var el = document.createElement('div');
    el.className = 'efeito-envio urg-' + prioridade;
    el.style.setProperty('--efeito-rgb', cssCor(prioridade));
    el.style.setProperty('--bx', bx + 'px');
    el.style.setProperty('--by', by + 'px');
    el.style.setProperty('--dx', dx + 'px');
    el.style.setProperty('--dy', dy + 'px');
    el.style.setProperty('--ang', angulo + 'deg');
    var ondas = prioridade === 'urgente' ? 3 : prioridade === 'alta' ? 2 : 1;
    var faiscas = prioridade === 'urgente' ? 14 : prioridade === 'alta' ? 8 : 0;
    var html = '<div class="vinheta"></div>';
    for (var i = 0; i < ondas; i++) html += '<i class="onda" style="animation-delay:' + (i * 140) + 'ms"></i>';
    for (var j = 0; j < faiscas; j++) {
      var a = Math.random() * 360, d = 40 + Math.random() * (prioridade === 'urgente' ? 110 : 70);
      html += '<b class="faisca" style="--fa:' + a.toFixed(0) + 'deg;--fd:' + d.toFixed(0) + 'px;animation-delay:' + (Math.random() * 120).toFixed(0) + 'ms"></b>';
    }
    html += '<span class="aviao"><span class="rastro"></span>' + AVIAO + '</span>';
    el.innerHTML = html;
    document.body.appendChild(el);

    if (botao) { botao.classList.add('disparando'); botao.disabled = true; }
    if (modal) modal.classList.add('enviando-' + prioridade);
    // urgente: carimbo em cima do formulário + tela tremendo
    if (prioridade === 'urgente') {
      document.documentElement.classList.add('tremendo-urgente');
      setTimeout(function () { document.documentElement.classList.remove('tremendo-urgente'); }, 600);
      if (modal) {
        var carimbo = document.createElement('div');
        carimbo.className = 'carimbo-urgente';
        carimbo.innerHTML = '<span>Urgente</span>';
        modal.appendChild(carimbo);
      }
    }
    if (R.Sons && R.Sons.envio) R.Sons.envio(prioridade);

    var total = DURACAO[prioridade];
    setTimeout(function () { el.remove(); }, total + 500);
    return new Promise(function (resolver) { setTimeout(resolver, total - 150); });
  }

  // o seletor de urgência do formulário: cor, dica e um "toque" ao escolher
  function marcar(form, prioridade) {
    if (!form) return;
    ['baixa', 'normal', 'alta', 'urgente'].forEach(function (p) { form.classList.remove('urg-' + p); });
    form.classList.add('urg-' + prioridade);
    var dica = form.querySelector('.dica-urgencia');
    if (dica) {
      dica.textContent = DICAS[prioridade] || '';
      dica.classList.remove('trocou'); void dica.offsetWidth; dica.classList.add('trocou');
    }
    var botao = form.querySelector('[data-acao="escolher-prioridade"][data-valor="' + prioridade + '"]');
    if (botao) { botao.classList.remove('tocou'); void botao.offsetWidth; botao.classList.add('tocou'); }
  }

  R.Urgencia = {DICAS: DICAS, enviar: enviar, marcar: marcar};
})();
