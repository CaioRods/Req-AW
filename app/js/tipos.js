/* ReqAW — tipos de solicitação por setor de destino.
   Cada tipo tem campos próprios: o formulário da "Nova solicitação" é montado a
   partir daqui, os valores são validados aqui e quem recebe vê os dados
   organizados (com cópia por clique onde faz sentido).
   O tipo "Outros" existe em todo setor: título e detalhes livres.

   Tipos de campo:
     lista-codigos  → vários códigos, um por linha (pode colar de uma vez)
     numero-unico   → só números, até 9 dígitos (ex.: 100096923)
     dinheiro       → valor em R$ (ex.: 1.234,56)
     percentual     → % (ex.: 3,25)
     texto          → texto curto
     linhas         → várias linhas com colunas (ex.: produto + CFOP)
   Colunas de "linhas" podem ser: codigo, texto, dinheiro, percentual ou escolha
   (com opcoes e, se "outro" for true, a opção "Outra…" abre um campo livre). */
(function () {
  var R = window.ReqAW = window.ReqAW || {};
  function esc(t) { return R.esc ? R.esc(t) : String(t == null ? '' : t); }

  var PEDIDO = {id: 'pedido', tipo: 'numero-unico', rotulo: 'Nº único do pedido', exemplo: '100096923'};
  var OUTROS = {id: 'outros', nome: 'Outros', descricao: 'Qualquer outro pedido: você descreve.', livre: true};

  var CATALOGO = {
    cadastro: [
      {id: 'cadastrar-codigos', nome: 'Cadastrar códigos de produto', descricao: 'Envie os códigos, um por linha.',
       campos: [{id: 'codigos', tipo: 'lista-codigos', rotulo: 'Códigos dos produtos', exemplo: '123123\n512351\n1235125'}],
       titulo: function (v) { var n = v.codigos.length; return 'Cadastrar ' + n + (n === 1 ? ' código' : ' códigos') + ' de produto'; },
       resumo: function (v) { return v.codigos.slice(0, 6).join(' · ') + (v.codigos.length > 6 ? ' · +' + (v.codigos.length - 6) : ''); }},
      {id: 'alterar-cfop', nome: 'Alteração de CFOP', descricao: 'Código do produto e a CFOP nova.',
       campos: [{id: 'itens', tipo: 'linhas', rotulo: 'Produtos', botao: 'Adicionar produto', colunas: [
         {id: 'produto', tipo: 'codigo', rotulo: 'Código do produto', exemplo: '382003'},
         {id: 'cfop', tipo: 'escolha', rotulo: 'CFOP nova', opcoes: ['1556', '1407', '2556', '2407'], outro: true}]}],
       titulo: function (v) { return v.itens.length === 1 ? 'Alterar CFOP do produto ' + v.itens[0].produto + ' para ' + v.itens[0].cfop : 'Alterar CFOP de ' + v.itens.length + ' produtos'; },
       resumo: function (v) { return v.itens.map(function (i) { return i.produto + ' → ' + i.cfop; }).join(' · '); }},
      OUTROS
    ],
    compras: [
      {id: 'alterar-pedido', nome: 'Alteração no pedido', descricao: 'Valor unitário, quantidade ou outra informação.',
       campos: [PEDIDO, {id: 'alteracoes', tipo: 'linhas', rotulo: 'O que alterar', botao: 'Adicionar alteração', colunas: [
         {id: 'produto', tipo: 'codigo', rotulo: 'Produto', exemplo: 'Código', opcional: true},
         {id: 'campo', tipo: 'escolha', rotulo: 'Informação', opcoes: ['Valor unitário', 'Quantidade'], outro: true},
         {id: 'valor', tipo: 'texto', rotulo: 'Novo valor', exemplo: 'Ex.: 12,50'}]}],
       titulo: function (v) { return 'Alteração no pedido ' + v.pedido; },
       resumo: function (v) { return v.alteracoes.map(function (a) { return (a.produto ? a.produto + ': ' : '') + a.campo + ' → ' + a.valor; }).join(' · '); }},
      {id: 'adicionar-imposto', nome: 'Adicionar imposto', descricao: 'Informe o pedido e o valor do imposto.',
       campos: [PEDIDO, {id: 'valor', tipo: 'dinheiro', rotulo: 'Valor do imposto'}],
       titulo: function (v) { return 'Adicionar imposto no pedido ' + v.pedido; },
       resumo: function (v) { return 'Imposto de R$ ' + v.valor; }},
      {id: 'aumentar-pedido', nome: 'Aumentar pedido', descricao: 'Informe o pedido e quanto aumentar.',
       campos: [PEDIDO, {id: 'valor', tipo: 'dinheiro', rotulo: 'Valor a aumentar'}, {id: 'empresa', tipo: 'texto', rotulo: 'Empresa', opcional: true, exemplo: 'Nome da empresa'}],
       titulo: function (v) { return 'Aumentar o pedido ' + v.pedido; },
       resumo: function (v) { return 'Aumentar R$ ' + v.valor + (v.empresa ? ' · ' + v.empresa : ''); }},
      OUTROS
    ],
    fiscal: [
      {id: 'adicionar-ipi-nota', nome: 'Adicionar IPI na nota', descricao: 'Informe o nº único da nota.',
       campos: [{id: 'nota', tipo: 'numero-unico', rotulo: 'Nº único da nota', exemplo: '100105952'}],
       titulo: function (v) { return 'Adicionar IPI na nota ' + v.nota; },
       resumo: function (v) { return 'Nota ' + v.nota; }},
      {id: 'cadastrar-ipi', nome: 'Cadastrar IPI do produto', descricao: 'Código do produto e o % de IPI.',
       campos: [{id: 'itens', tipo: 'linhas', rotulo: 'Produtos', botao: 'Adicionar produto', colunas: [
         {id: 'produto', tipo: 'codigo', rotulo: 'Código do produto', exemplo: '382003'},
         {id: 'ipi', tipo: 'percentual', rotulo: '% do IPI', exemplo: '3,25'}]}],
       titulo: function (v) { return v.itens.length === 1 ? 'Cadastrar IPI de ' + v.itens[0].ipi + '% no produto ' + v.itens[0].produto : 'Cadastrar IPI de ' + v.itens.length + ' produtos'; },
       resumo: function (v) { return v.itens.map(function (i) { return i.produto + ' → ' + i.ipi + '%'; }).join(' · '); }},
      OUTROS
    ]
  };

  var VALIDA = {
    'numero-unico': /^\d{1,9}$/,
    dinheiro: /^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/,
    percentual: /^\d{1,3}(,\d{1,2})?$/
  };
  var DICA = {
    'numero-unico': 'só números, até 9 dígitos',
    dinheiro: 'use o formato 1.234,56',
    percentual: 'use o formato 3,25'
  };

  // ---------- formulário ----------
  function opcional(c) { return c.opcional ? ' <i class="opcional">(opcional)</i>' : ''; }
  function entrada(c, nome, valor) {
    var attrs = ' name="' + nome + '" data-campo-tipo="' + c.tipo + '" placeholder="' + esc(c.exemplo || '') + '" value="' + esc(valor || '') + '"';
    if (c.tipo === 'numero-unico') return '<input class="entrada mono" inputmode="numeric" maxlength="9"' + attrs + '>';
    if (c.tipo === 'dinheiro') return '<span class="com-prefixo"><i>R$</i><input class="entrada" inputmode="decimal" maxlength="16"' + attrs + '></span>';
    if (c.tipo === 'percentual') return '<span class="com-prefixo sufixo"><input class="entrada" inputmode="decimal" maxlength="6"' + attrs + '><i>%</i></span>';
    if (c.tipo === 'codigo') return '<input class="entrada mono" maxlength="30"' + attrs + '>';
    if (c.tipo === 'escolha') {
      return '<span class="escolha-outro"><select class="entrada" name="' + nome + '" data-outro="' + (c.outro ? '1' : '') + '">' +
        c.opcoes.map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') + (c.outro ? '<option value="__outro">Outra…</option>' : '') +
        '</select><input class="entrada campo-outro" name="' + nome + '__outro" placeholder="Qual?" maxlength="60"></span>';
    }
    return '<input class="entrada" maxlength="120"' + attrs + '>';
  }
  function linhaHTML(c, i) {
    return '<div class="linha-tipo">' + c.colunas.map(function (col) {
      return '<label class="celula"><span>' + esc(col.rotulo) + opcional(col) + '</span>' + entrada(col, c.id + '.' + i + '.' + col.id) + '</label>';
    }).join('') + '<button type="button" class="remover-linha" data-acao="tipo-linha-menos" title="Remover"><svg class="icone icone-sm"><use href="#i-fechar"/></svg></button></div>';
  }
  function campoHTML(c) {
    if (c.tipo === 'lista-codigos') {
      return '<label class="campo inteiro"><span>' + esc(c.rotulo) + ' <i class="opcional">— um por linha, pode colar vários</i></span>' +
        '<textarea class="entrada mono lista-codigos" name="' + c.id + '" data-campo-tipo="lista-codigos" rows="5" placeholder="' + esc(c.exemplo) + '"></textarea>' +
        '<small class="contador-codigos" data-contador="' + c.id + '">Nenhum código ainda</small></label>';
    }
    if (c.tipo === 'linhas') {
      return '<div class="campo inteiro"><span>' + esc(c.rotulo) + '</span><div class="linhas-tipo" data-linhas="' + c.id + '" data-proxima="1">' + linhaHTML(c, 0) + '</div>' +
        '<button type="button" class="botao mais-linha" data-acao="tipo-linha-mais" data-campo="' + c.id + '"><svg class="icone icone-sm"><use href="#i-mais"/></svg>' + esc(c.botao) + '</button></div>';
    }
    return '<label class="campo"><span>' + esc(c.rotulo) + opcional(c) + (DICA[c.tipo] ? ' <i class="opcional">— ' + DICA[c.tipo] + '</i>' : '') + '</span>' + entrada(c, c.id) + '</label>';
  }

  // ---------- leitura e validação ----------
  function valorDe(form, nome) {
    var el = form.querySelector('[name="' + nome + '"]'); if (!el) return '';
    if (el.tagName === 'SELECT' && el.value === '__outro') {
      var livre = form.querySelector('[name="' + nome + '__outro"]');
      return livre ? livre.value.trim() : '';
    }
    return el.value.trim();
  }
  function conferir(c, valor) {
    if (!valor) return c.opcional ? '' : 'Preencha "' + c.rotulo + '".';
    if (VALIDA[c.tipo] && !VALIDA[c.tipo].test(valor)) return '"' + c.rotulo + '": ' + DICA[c.tipo] + '.';
    return '';
  }
  function lerCodigos(texto) {
    var vistos = {};
    return String(texto || '').split(/[\s;,]+/).map(function (x) { return x.trim(); })
      .filter(function (x) { if (!x || vistos[x]) return false; vistos[x] = true; return true; });
  }

  R.TiposSolicitacao = {
    dosSetor: function (setorId) { return CATALOGO[setorId] || [OUTROS]; },
    obter: function (setorId, tipoId) { return this.dosSetor(setorId).filter(function (t) { return t.id === tipoId; })[0] || null; },
    lerCodigos: lerCodigos,

    // botões para escolher o tipo (passo 2)
    escolhaHTML: function (setorId, tipoId) {
      return this.dosSetor(setorId).map(function (t) {
        return '<button type="button" class="' + (t.id === tipoId ? 'ativo' : '') + (t.livre ? ' livre' : '') + '" data-acao="escolher-tipo" data-valor="' + t.id + '">' +
          '<b>' + esc(t.nome) + '</b><span>' + esc(t.descricao) + '</span></button>';
      }).join('');
    },
    // campos do tipo escolhido (passo 3)
    camposHTML: function (tipo) { return tipo.campos.map(campoHTML).join(''); },

    // devolve {valores} ou {erro}
    ler: function (form, tipo) {
      var valores = {};
      for (var i = 0; i < tipo.campos.length; i++) {
        var c = tipo.campos[i];
        if (c.tipo === 'lista-codigos') {
          valores[c.id] = lerCodigos(valorDe(form, c.id));
          if (!valores[c.id].length) return {erro: 'Cole pelo menos um código.'};
        } else if (c.tipo === 'linhas') {
          var linhas = [];
          var blocos = form.querySelectorAll('[data-linhas="' + c.id + '"] .linha-tipo');
          for (var b = 0; b < blocos.length; b++) {
            var linha = {}, vazia = true;
            for (var k = 0; k < c.colunas.length; k++) {
              var col = c.colunas[k], campo = blocos[b].querySelector('[name$=".' + col.id + '"]');
              var nome = campo ? campo.getAttribute('name') : '';
              linha[col.id] = nome ? valorDe(form, nome) : '';
              if (linha[col.id] && !(col.tipo === 'escolha')) vazia = false;
            }
            if (vazia) continue;   // linha em branco é ignorada
            for (k = 0; k < c.colunas.length; k++) {
              var erro = conferir(c.colunas[k], linha[c.colunas[k].id]);
              if (erro) return {erro: 'Linha ' + (linhas.length + 1) + ': ' + erro};
            }
            linhas.push(linha);
          }
          if (!linhas.length) return {erro: 'Preencha pelo menos uma linha em "' + c.rotulo + '".'};
          valores[c.id] = linhas;
        } else {
          valores[c.id] = valorDe(form, c.id);
          var e = conferir(c, valores[c.id]);
          if (e) return {erro: e};
        }
      }
      return {valores: valores};
    },
    titulo: function (tipo, valores) { return tipo.titulo(valores); },
    resumo: function (s) {
      var tipo = s.dados && this.obter(s.setorDestino, s.dados.tipoId);
      try { return tipo && tipo.resumo ? tipo.resumo(s.dados.valores) : ''; } catch (e) { return ''; }
    },

    // ---------- o que quem recebe vê ----------
    // copiados: {chave: true} — o que essa pessoa já copiou nesta solicitação
    detalheHTML: function (s, copiados) {
      if (!s.dados || !s.dados.valores) return '';
      var tipo = this.obter(s.setorDestino, s.dados.tipoId);
      if (!tipo || tipo.livre) return '';
      var v = s.dados.valores, html = '';
      copiados = copiados || {};
      function copiavel(texto, chave, classe) {
        var feito = copiados[chave];
        return '<button type="button" class="copiavel ' + (classe || '') + (feito ? ' copiado' : '') + '" data-acao="copiar" data-chave="' + esc(chave) + '" data-texto="' + esc(texto) + '" title="' + (feito ? 'Já copiado — clique para copiar de novo' : 'Clique para copiar') + '">' +
          '<span>' + esc(texto) + '</span><svg class="icone icone-xs"><use href="#i-' + (feito ? 'check' : 'copiar') + '"/></svg></button>';
      }
      tipo.campos.forEach(function (c) {
        var valor = v[c.id];
        if (c.tipo === 'lista-codigos') {
          var feitos = valor.filter(function (x) { return copiados['cod:' + x]; }).length;
          html += '<div class="dados-bloco"><div class="dados-topo"><b>' + esc(c.rotulo) + '</b><span class="dados-conta">' + feitos + ' de ' + valor.length + ' copiados</span>' +
            '<button type="button" class="botao mini-botao" data-acao="copiar-todos" data-chaves="' + esc(valor.map(function (x) { return 'cod:' + x; }).join('|')) + '" data-texto="' + esc(valor.join('\n')) + '">' +
            '<svg class="icone icone-sm"><use href="#i-copiar"/></svg>Copiar todos</button></div>' +
            '<div class="codigos">' + valor.map(function (x) { return copiavel(x, 'cod:' + x, 'mono'); }).join('') + '</div></div>';
        } else if (c.tipo === 'linhas') {
          if (!valor || !valor.length) return;
          html += '<div class="dados-bloco"><div class="dados-topo"><b>' + esc(c.rotulo) + '</b><span class="dados-conta">' + valor.length + (valor.length === 1 ? ' item' : ' itens') + '</span></div>' +
            '<table class="dados-tabela"><thead><tr>' + c.colunas.map(function (col) { return '<th>' + esc(col.rotulo) + '</th>'; }).join('') + '</tr></thead><tbody>' +
            valor.map(function (linha, i) {
              return '<tr>' + c.colunas.map(function (col) {
                var x = linha[col.id];
                if (!x) return '<td class="vazio-celula">—</td>';
                if (col.tipo === 'codigo') return '<td>' + copiavel(x, c.id + ':' + i + ':' + col.id, 'mono') + '</td>';
                if (col.tipo === 'percentual') return '<td>' + copiavel(x + '%', c.id + ':' + i + ':' + col.id, 'destaque') + '</td>';
                if (col.tipo === 'dinheiro') return '<td>' + copiavel('R$ ' + x, c.id + ':' + i + ':' + col.id) + '</td>';
                if (col.tipo === 'escolha') return '<td><span class="selo-valor">' + esc(x) + '</span></td>';
                return '<td>' + copiavel(x, c.id + ':' + i + ':' + col.id) + '</td>';
              }).join('') + '</tr>';
            }).join('') + '</tbody></table></div>';
        } else {
          if (!valor) return;
          var mostrar = c.tipo === 'dinheiro' ? 'R$ ' + valor : c.tipo === 'percentual' ? valor + '%' : valor;
          html += '<div class="dados-item"><span>' + esc(c.rotulo) + '</span>' + copiavel(mostrar, c.id, c.tipo === 'numero-unico' ? 'mono grande' : '') + '</div>';
        }
      });
      return '<div class="dados-solic"><div class="secao-titulo">' + esc(tipo.nome) + '</div>' + html + '</div>';
    },

    // ---------- interações do formulário ----------
    adicionarLinha: function (botao, setorId, tipoId) {
      var tipo = this.obter(setorId, tipoId); if (!tipo) return;
      var c = tipo.campos.filter(function (x) { return x.id === botao.getAttribute('data-campo'); })[0]; if (!c) return;
      var caixa = botao.parentNode.querySelector('[data-linhas]');
      var i = +caixa.getAttribute('data-proxima');
      caixa.setAttribute('data-proxima', i + 1);
      caixa.insertAdjacentHTML('beforeend', linhaHTML(c, i));
      var nova = caixa.lastElementChild; nova.classList.add('entrando');
      var primeiro = nova.querySelector('input, select'); if (primeiro) primeiro.focus();
    },
    removerLinha: function (botao) {
      var linha = botao.closest('.linha-tipo'), caixa = linha.parentNode;
      if (caixa.children.length <= 1) { linha.querySelectorAll('input').forEach(function (x) { x.value = ''; }); return; }
      linha.remove();
    }
  };

  // filtros enquanto digita: número único só aceita dígitos; contador de códigos
  document.addEventListener('input', function (e) {
    var el = e.target, tipo = el.getAttribute && el.getAttribute('data-campo-tipo');
    if (tipo === 'numero-unico') { var limpo = el.value.replace(/\D/g, '').slice(0, 9); if (limpo !== el.value) el.value = limpo; }
    if (tipo === 'dinheiro' || tipo === 'percentual') { var ok = el.value.replace(/[^\d.,]/g, ''); if (ok !== el.value) el.value = ok; }
    if (tipo === 'lista-codigos') {
      var n = lerCodigos(el.value).length, cont = el.form && el.form.querySelector('[data-contador="' + el.name + '"]');
      if (cont) cont.textContent = n ? n + (n === 1 ? ' código' : ' códigos') + ' (repetidos são ignorados)' : 'Nenhum código ainda';
    }
  });
  // "Outra…" na lista de escolha abre o campo livre
  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.tagName === 'SELECT' && el.getAttribute('data-outro')) {
      var caixa = el.parentNode; caixa.classList.toggle('com-outro', el.value === '__outro');
      if (el.value === '__outro') caixa.querySelector('.campo-outro').focus();
    }
  });
})();
