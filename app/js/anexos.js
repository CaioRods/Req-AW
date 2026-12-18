/* ReqAW — imagens anexadas (chat, conversa da solicitação e nova solicitação).
   - prepara a imagem: reduz para no máximo 1600 px e salva em JPEG (leve)
   - guarda as pendentes por "alvo" (ex.: "conversa:id", "solic:id", "nova") até enviar
   - entra por botão, Ctrl+V (colar print) ou arrastando o arquivo
   - mostra miniaturas na mensagem e abre em tela cheia ao clicar */
(function () {
  var R = window.ReqAW = window.ReqAW || {};
  var LADO_MAXIMO = 1600, QUALIDADE = 0.82, POR_ENVIO = 6, TAMANHO_MAXIMO = 20 * 1024 * 1024;
  var pendentes = {};   // alvo → [{url, largura, altura, nome}]
  var registro = {};    // chave da galeria → lista (para abrir no visualizador)
  function esc(t) { return R.esc ? R.esc(t) : String(t == null ? '' : t); }

  // lê o arquivo e devolve {url (dataURL JPEG reduzido), largura, altura, nome}
  function prepararImagem(arquivo) {
    return new Promise(function (resolver, rejeitar) {
      if (!arquivo || !/^image\//.test(arquivo.type)) return rejeitar(new Error('Só dá para anexar imagens.'));
      if (arquivo.size > TAMANHO_MAXIMO) return rejeitar(new Error('Imagem grande demais (máximo 20 MB).'));
      var leitor = new FileReader();
      leitor.onload = function () {
        var img = new Image();
        img.onload = function () {
          var escala = Math.min(1, LADO_MAXIMO / Math.max(img.width, img.height));
          var l = Math.round(img.width * escala), a = Math.round(img.height * escala);
          var tela = document.createElement('canvas');
          tela.width = l; tela.height = a;
          var ctx = tela.getContext('2d');
          ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, l, a);   // PNG transparente vira fundo branco
          ctx.drawImage(img, 0, 0, l, a);
          resolver({url: tela.toDataURL('image/jpeg', QUALIDADE), largura: l, altura: a, nome: arquivo.name || 'imagem.jpg'});
        };
        img.onerror = function () { rejeitar(new Error('Não foi possível ler a imagem.')); };
        img.src = leitor.result;
      };
      leitor.onerror = function () { rejeitar(new Error('Não foi possível ler o arquivo.')); };
      leitor.readAsDataURL(arquivo);
    });
  }

  function adicionar(alvo, arquivos) {
    var lista = Array.prototype.filter.call(arquivos || [], function (f) { return /^image\//.test(f.type); });
    if (!lista.length) return;
    var atuais = pendentes[alvo] = pendentes[alvo] || [];
    var cabe = POR_ENVIO - atuais.length;
    if (cabe <= 0) { R.toast && R.toast('Limite de imagens', 'Envie até ' + POR_ENVIO + ' imagens por vez.', {icone: 'alerta'}); return; }
    if (lista.length > cabe) R.toast && R.toast('Limite de imagens', 'Só as primeiras ' + cabe + ' foram anexadas.', {icone: 'alerta'});
    Promise.all(lista.slice(0, cabe).map(function (f) { return prepararImagem(f).catch(function (e) { R.toast && R.toast('Imagem não anexada', e.message, {icone: 'alerta'}); return null; }); }))
      .then(function (prontas) {
        prontas.forEach(function (p) { if (p) atuais.push(p); });
        if (R.Anexos.aoMudar) R.Anexos.aoMudar(alvo);
      });
  }

  // ---------- visualizador em tela cheia ----------
  function verImagem(lista, indice) {
    var atual = indice || 0;
    var el = document.createElement('div');
    el.className = 'visualizador';
    el.innerHTML =
      '<div class="visualizador-fundo" data-ver="fechar"></div>' +
      '<figure class="visualizador-quadro"><img alt=""><figcaption></figcaption></figure>' +
      '<div class="visualizador-barra">' +
        '<a class="botao" data-ver="baixar" download>Baixar</a>' +
        '<button class="botao icone-so" data-ver="fechar" title="Fechar (Esc)"><svg class="icone"><use href="#i-fechar"/></svg></button></div>' +
      (lista.length > 1 ? '<button class="visualizador-seta anterior" data-ver="anterior" title="Anterior">‹</button><button class="visualizador-seta proxima" data-ver="proxima" title="Próxima">›</button>' : '');
    document.body.appendChild(el);
    function mostrar() {
      var a = lista[atual];
      el.querySelector('img').src = a.url;
      el.querySelector('figcaption').textContent = lista.length > 1 ? (atual + 1) + ' de ' + lista.length : '';
      var baixar = el.querySelector('[data-ver=baixar]');
      baixar.href = a.url; baixar.setAttribute('download', (a.nome || 'imagem').replace(/\.[a-z0-9]+$/i, '') + '.jpg');
      var quadro = el.querySelector('.visualizador-quadro');
      quadro.classList.remove('trocando'); void quadro.offsetWidth; quadro.classList.add('trocando');
    }
    function fechar() {
      document.removeEventListener('keydown', teclas, true);
      el.classList.add('saindo');
      setTimeout(function () { el.remove(); }, 260);
    }
    function teclas(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); }
      if (e.key === 'ArrowRight' && lista.length > 1) { atual = (atual + 1) % lista.length; mostrar(); }
      if (e.key === 'ArrowLeft' && lista.length > 1) { atual = (atual - 1 + lista.length) % lista.length; mostrar(); }
    }
    el.addEventListener('click', function (e) {
      var acao = e.target.closest('[data-ver]'); if (!acao) return;
      var qual = acao.getAttribute('data-ver');
      if (qual === 'fechar') fechar();
      if (qual === 'proxima') { atual = (atual + 1) % lista.length; mostrar(); }
      if (qual === 'anterior') { atual = (atual - 1 + lista.length) % lista.length; mostrar(); }
    });
    document.addEventListener('keydown', teclas, true);
    mostrar();
  }

  R.Anexos = {
    aoMudar: null,     // o app redesenha quando as pendentes mudam
    pendentes: function (alvo) { return pendentes[alvo] || []; },
    limpar: function (alvo) { delete pendentes[alvo]; },
    remover: function (alvo, i) { var l = pendentes[alvo]; if (l) { l.splice(i, 1); if (R.Anexos.aoMudar) R.Anexos.aoMudar(alvo); } },
    adicionar: adicionar,
    prepararImagem: prepararImagem,
    verImagem: verImagem,
    abrirDaGaleria: function (chave, i) { if (registro[chave]) verImagem(registro[chave], +i || 0); },

    // botão de anexar (campo de arquivo escondido dentro de um label)
    botaoHTML: function (alvo, rotulo) {
      return '<label class="botao-anexar' + (rotulo ? ' com-rotulo' : '') + '" title="Anexar imagem (ou cole com Ctrl+V)">' +
        '<svg class="icone icone-sm"><use href="#i-imagem"/></svg>' + (rotulo ? '<span>' + esc(rotulo) + '</span>' : '') +
        '<input type="file" accept="image/*" multiple hidden data-acao="anexar" data-alvo-anexo="' + esc(alvo) + '"></label>';
    },
    // miniaturas do que vai ser enviado
    pendentesHTML: function (alvo) {
      var lista = pendentes[alvo] || [];
      if (!lista.length) return '';
      return '<div class="anexos-pendentes">' + lista.map(function (a, i) {
        return '<span class="anexo-pendente"><img src="' + esc(a.url) + '" alt="">' +
          '<button type="button" data-acao="remover-anexo" data-alvo-anexo="' + esc(alvo) + '" data-valor="' + i + '" title="Tirar"><svg class="icone icone-xs"><use href="#i-fechar"/></svg></button></span>';
      }).join('') + '</div>';
    },
    // imagens dentro da mensagem / da solicitação
    galeriaHTML: function (anexos, chave) {
      if (!anexos || !anexos.length) return '';
      registro[chave] = anexos;
      return '<div class="galeria' + (anexos.length === 1 ? ' uma' : '') + '">' + anexos.map(function (a, i) {
        var proporcao = a.largura && a.altura ? ' style="aspect-ratio:' + a.largura + ' / ' + a.altura + '"' : '';
        return '<button type="button" class="miniatura" data-acao="ver-imagem" data-chave="' + esc(chave) + '" data-valor="' + i + '"' + proporcao + '>' +
          '<img src="' + esc(a.url) + '" alt="" loading="lazy"></button>';
      }).join('') + '</div>';
    }
  };

  // Ctrl+V com imagem no campo de escrever (ou em qualquer lugar da nova solicitação)
  document.addEventListener('paste', function (e) {
    var arquivos = e.clipboardData && e.clipboardData.files;
    if (!arquivos || !arquivos.length) return;
    var alvo = alvoDoElemento(e.target);
    if (!alvo) return;
    e.preventDefault();
    adicionar(alvo, arquivos);
  });
  // arrastar e soltar imagens sobre a área de escrever / o formulário
  document.addEventListener('dragover', function (e) {
    var zona = e.target.closest && e.target.closest('[data-zona-anexo]');
    if (!zona) return;
    e.preventDefault();
    zona.classList.add('soltando');
  });
  document.addEventListener('dragleave', function (e) {
    var zona = e.target.closest && e.target.closest('[data-zona-anexo]');
    if (zona && !zona.contains(e.relatedTarget)) zona.classList.remove('soltando');
  });
  document.addEventListener('drop', function (e) {
    var zona = e.target.closest && e.target.closest('[data-zona-anexo]');
    if (!zona) return;
    e.preventDefault();
    zona.classList.remove('soltando');
    adicionar(zona.getAttribute('data-zona-anexo'), e.dataTransfer && e.dataTransfer.files);
  });
  function alvoDoElemento(el) {
    var zona = el && el.closest && el.closest('[data-zona-anexo]');
    return zona ? zona.getAttribute('data-zona-anexo') : null;
  }
})();
