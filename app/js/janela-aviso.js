/* ReqAW — script da janela transparente do PC (notificacao.html).
   Mostra o aviso com a luz (solicitações) e as bolhas de mensagem (chat).
   As áreas vazias da janela deixam o clique passar; só o cartão/bolha recebem mouse. */
(function () {
  var R = window.ReqAW, nativo = window.reqawNativo;
  var somLigado = true;
  // os sons consultam as preferências; aqui elas vêm junto com cada aviso
  R.Dados = {preferencias: function () { return {som: somLigado}; }};

  function prepararTema(dados) {
    somLigado = dados.som !== false;
    document.documentElement.setAttribute('data-tema', dados.tema || 'escuro');
    // lugar e tamanho escolhidos pela pessoa (salvos na conta)
    R.Aviso.configurar(dados.layout);
  }
  // esconde a janela quando não sobrou nenhum aviso nem bolha
  function talvezEsconder() {
    setTimeout(function () {
      if (!document.querySelector('.notificacao-luz:not(.saindo), .bolha-chat:not(.saindo)')) { mouseSobre(false); nativo.fecharAviso(); }
    }, 80);
  }

  nativo.aoMostrarAviso(function (dados) {
    prepararTema(dados);
    R.Aviso.mostrar(dados, {
      som: somLigado,
      aoAbrir: function (id) { nativo.abrirDoAviso(id); },
      aoFechar: talvezEsconder
    });
  });
  nativo.aoMostrarChat(function (dados) {
    prepararTema(dados);
    R.Aviso.mensagem(dados, {
      som: somLigado,
      aoAbrir: function (id) { nativo.abrirConversaDoAviso(id); },
      aoFechar: talvezEsconder
    });
  });

  // o mouse só é "capturado" em cima de um aviso
  var sobre = false;
  function mouseSobre(valor) { if (valor !== sobre) { sobre = valor; nativo.mouseSobreAviso(valor); } }
  document.addEventListener('mousemove', function (e) {
    mouseSobre(!!(e.target.closest && e.target.closest('.aviso-cartao, .bolha-chat, .aviso-mais')));
  });
  document.addEventListener('mouseleave', function () { mouseSobre(false); });
})();
