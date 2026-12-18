/* ReqAW — script da janela de notificação do PC (notificacao.html).
   Recebe os dados do processo principal e mostra o aviso com o feixe de luz. */
(function () {
  var R = window.ReqAW, nativo = window.reqawNativo;
  var somLigado = true;
  // os sons consultam as preferências; aqui elas vêm junto com cada aviso
  R.Dados = {preferencias: function () { return {som: somLigado}; }};

  nativo.aoMostrarAviso(function (dados) {
    somLigado = dados.som !== false;
    document.documentElement.setAttribute('data-tema', dados.tema || 'escuro');
    document.documentElement.setAttribute('data-feixe', dados.feixe || 'limao');
    R.Aviso.mostrar(dados, {
      som: somLigado,
      aoAbrir: function (id) { nativo.abrirDoAviso(id); },
      // espera a luz recolher antes de esconder a janela
      aoFechar: function () { setTimeout(function () { if (!document.querySelector('.notificacao-luz')) nativo.fecharAviso(); }, 80); }
    });
  });
})();
