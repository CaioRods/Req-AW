/* ReqAW — aviso de solicitação com feixe de luz.
   Usado pela tela do app (quando ela está em foco) e pela janela transparente
   do PC (quando o app está minimizado ou na bandeja). Recebe dados já prontos,
   sem depender do estado, para funcionar igual nos dois lugares. */
(function () {
  var R = window.ReqAW = window.ReqAW || {};
  var atual = null;

  function esc(t) { return R.esc ? R.esc(t) : String(t == null ? '' : t); }

  // dados: {id, numero, titulo, resumo, tipo, prioridade, prioridadeNome, urgente,
  //         autorNome, autorFoto, autorIniciais, setorNome, setorCor}
  function montar(dados) {
    var avatar = dados.autorFoto
      ? '<span class="avatar md foto"><img src="' + esc(dados.autorFoto) + '" alt=""></span>'
      : '<span class="avatar md com-cor cor-' + esc(dados.setorCor) + '">' + esc(dados.autorIniciais) + '</span>';
    var el = document.createElement('div');
    el.className = 'notificacao-luz' + (dados.urgente ? ' urgente' : '');
    el.setAttribute('role', 'alert');
    el.innerHTML =
      '<div class="aviso-brilho"></div>' +
      '<div class="aviso-luz" aria-hidden="true"><span class="halo"></span><span class="nucleo"></span><span class="gota"></span><span class="respingo"></span></div>' +
      '<div class="aviso-cartao">' +
        '<div class="aviso-topo"><i class="ponto"></i>Nova solicitação · ' + esc(dados.numero) + '<span class="espaco"></span>agora' +
          '<button class="aviso-fechar" data-aviso="fechar" title="Fechar"><svg class="icone icone-sm"><use href="#i-fechar"/></svg></button></div>' +
        '<div class="aviso-autor">' + avatar +
          '<div><div class="nome">' + esc(dados.autorNome) + '</div><div class="setor">' + esc(dados.setorNome) + ' pediu ao seu setor</div></div></div>' +
        '<h4 class="aviso-titulo">' + esc(dados.titulo) + '</h4>' +
        (dados.resumo ? '<p class="aviso-resumo">' + esc(dados.resumo) + '</p>' : '') +
        '<div class="aviso-chips">' +
          (dados.tipo ? '<span class="chip">' + esc(dados.tipo) + '</span>' : '') +
          (dados.prioridadeNome ? '<span class="chip ' + (dados.urgente ? 'erro' : 'aviso') + '">' + esc(dados.prioridadeNome) + '</span>' : '') +
        '</div>' +
        '<div class="aviso-acoes">' +
          '<button class="botao primario" data-aviso="abrir">' + '<svg class="icone icone-sm"><use href="#i-abrir"/></svg>Abrir solicitação</button>' +
          '<button class="botao" data-aviso="depois">Depois</button>' +
        '</div>' +
        '<div class="aviso-tempo"><i></i></div>' +
      '</div>';
    return el;
  }

  function sair(el, depois) {
    if (!el || el.classList.contains('saindo')) return;
    el.classList.add('saindo');
    setTimeout(function () { el.remove(); if (depois) depois(); }, 540);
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
    fecharTodos: function () { if (atual) sair(atual); atual = null; }
  };
})();
