/* ReqAW — camada de dados.
   A tela lê tudo de forma síncrona deste "estado" em memória. Quem alimenta o estado
   é um PROVEDOR, que pode ser:
     - ReqAW.ProvedorLocal    (localStorage, com dados de demonstração)
     - ReqAW.ProvedorSupabase (servidor real com tempo real)
   Toda escrita atualiza o estado na hora (a tela responde imediatamente) e depois
   é gravada pelo provedor. Mudanças vindas de fora (outro PC, outra aba) chegam pelo
   provedor e viram eventos: 'solicitacao:nova', 'solicitacao:atualizada',
   'solicitacao:mensagem', 'mensagem:nova', 'mudou', 'erro'. */
(function () {
  var R = window.ReqAW = window.ReqAW || {};

  // ---------- catálogos fixos ----------
  var STATUS = {
    aberta:     {nome: 'Nova',               classe: 'info'},
    andamento:  {nome: 'Em andamento',       classe: 'primaria'},
    aguardando: {nome: 'Aguardando retorno', classe: 'aviso'},
    resolvida:  {nome: 'Resolvida',          classe: 'sucesso'}
  };
  var PRIORIDADES = {
    baixa:   {nome: 'Baixa',   classe: ''},
    normal:  {nome: 'Normal',  classe: ''},
    alta:    {nome: 'Alta',    classe: 'aviso'},
    urgente: {nome: 'Urgente', classe: 'erro'}
  };
  // provisório: o Caio vai enviar a lista oficial de tipos de solicitação
  var TIPOS = ['Alteração de cadastro', 'Problema para lançar nota', 'Divergência no pedido', 'Pagamento / boleto', 'Acesso ou sistema', 'Outro'];
  var STATUS_PERFIL = {
    disponivel: {nome: 'Disponível', classe: 'sucesso'},
    ocupado:    {nome: 'Ocupado',    classe: 'aviso'},
    ausente:    {nome: 'Ausente',    classe: ''}
  };

  var estado = null;      // dados compartilhados (vêm do provedor)
  var provedor = null;
  var ouvintes = {};
  var CHAVE_PREFERENCIAS = 'reqaw:preferencias';
  var CHAVE_SESSAO = 'reqaw:sessao';

  // ---------- utilidades ----------
  function novoId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function agora() { return Date.now(); }
  function emitir(evento, dados) {
    (ouvintes[evento] || []).slice().forEach(function (f) { try { f(dados); } catch (e) { console.error(e); } });
  }
  function porId(lista, id) { for (var i = 0; i < lista.length; i++) if (lista[i].id === id) return lista[i]; return null; }
  function gravar(acao, dados) {
    if (!provedor) return Promise.resolve();
    return Promise.resolve(provedor.gravar(acao, dados, estado)).catch(function (erro) {
      console.error('Falha ao gravar', acao, erro);
      emitir('erro', {acao: acao, erro: erro});
    });
  }

  // ---------- preferências deste aparelho ----------
  var PREFERENCIAS_PADRAO = {tema: 'escuro', feixe: 'limao', som: true, avisoPC: true};
  function lerPreferencias() {
    try { return Object.assign({}, PREFERENCIAS_PADRAO, JSON.parse(localStorage.getItem(CHAVE_PREFERENCIAS) || '{}')); }
    catch (e) { return Object.assign({}, PREFERENCIAS_PADRAO); }
  }

  // ---------- sessão ----------
  // sessionStorage separa abas do navegador (dá para testar dois usuários lado a lado);
  // localStorage lembra o último usuário para abrir direto no programa de PC.
  function lerSessao() {
    try { return sessionStorage.getItem(CHAVE_SESSAO) || localStorage.getItem(CHAVE_SESSAO); } catch (e) { return null; }
  }
  function gravarSessao(id) {
    try {
      if (id) { sessionStorage.setItem(CHAVE_SESSAO, id); localStorage.setItem(CHAVE_SESSAO, id); }
      else { sessionStorage.removeItem(CHAVE_SESSAO); localStorage.removeItem(CHAVE_SESSAO); }
    } catch (e) {}
  }

  // ---------- aplicação de mudanças vindas do provedor ----------
  function aplicarRemoto(tipo, registro) {
    if (tipo === 'estado') return reconciliar(registro);
    if (tipo === 'solicitacao') {
      var atual = porId(estado.solicitacoes, registro.id);
      if (!atual) {
        if (!registro.mensagens) registro.mensagens = [];
        estado.solicitacoes.unshift(registro);
        emitir('solicitacao:nova', {solicitacao: registro});
      } else {
        var mensagens = atual.mensagens;
        Object.assign(atual, registro, {mensagens: registro.mensagens || mensagens});
        emitir('solicitacao:atualizada', {solicitacao: atual});
      }
    } else if (tipo === 'solicitacao_mensagem') {
      var s = porId(estado.solicitacoes, registro.solicitacaoId);
      if (!s || porId(s.mensagens, registro.id)) return;
      s.mensagens.push(registro);
      emitir('solicitacao:mensagem', {solicitacao: s, mensagem: registro});
    } else if (tipo === 'mensagem') {
      var c = porId(estado.conversas, registro.conversaId);
      if (!c || porId(c.mensagens, registro.id)) return;
      c.mensagens.push(registro);
      emitir('mensagem:nova', {conversa: c, mensagem: registro});
    } else if (tipo === 'perfil') {
      var u = porId(estado.usuarios, registro.id);
      if (u) Object.assign(u, registro); else estado.usuarios.push(registro);
    } else if (tipo === 'conversa') {
      var conv = porId(estado.conversas, registro.id);
      if (conv) Object.assign(conv, registro, {mensagens: conv.mensagens});
      else { registro.mensagens = registro.mensagens || []; estado.conversas.push(registro); }
    }
    emitir('mudou', {tipo: tipo});
  }

  // compara o estado antigo com um novo completo (modo local, outra aba) e dispara os eventos
  function reconciliar(novo) {
    var antigo = estado;
    estado = novo;
    if (antigo) {
      novo.solicitacoes.forEach(function (s) {
        var velha = porId(antigo.solicitacoes, s.id);
        if (!velha) return emitir('solicitacao:nova', {solicitacao: s});
        if (s.mensagens.length > velha.mensagens.length) {
          s.mensagens.slice(velha.mensagens.length).forEach(function (m) {
            emitir('solicitacao:mensagem', {solicitacao: s, mensagem: m});
          });
        } else if (s.atualizadaEm !== velha.atualizadaEm) emitir('solicitacao:atualizada', {solicitacao: s});
      });
      novo.conversas.forEach(function (c) {
        var velha = porId(antigo.conversas, c.id);
        var inicio = velha ? velha.mensagens.length : 0;
        c.mensagens.slice(inicio).forEach(function (m) { emitir('mensagem:nova', {conversa: c, mensagem: m}); });
      });
    }
    emitir('mudou', {tipo: 'estado'});
  }

  // ---------- API pública ----------
  var D = R.Dados = {
    STATUS: STATUS, PRIORIDADES: PRIORIDADES, TIPOS: TIPOS, STATUS_PERFIL: STATUS_PERFIL,
    novoId: novoId,

    on: function (evento, funcao) { (ouvintes[evento] = ouvintes[evento] || []).push(funcao); },

    iniciar: function () {
      var config = R.Config || {};
      provedor = config.provedor === 'supabase' ? R.ProvedorSupabase : R.ProvedorLocal;
      return provedor.carregar(config).then(function (inicial) {
        estado = inicial;
        provedor.escutar(aplicarRemoto);
        // no Supabase a sessão vem do login; no modo local, do perfil escolhido
        if (provedor.usuarioDaSessao) {
          var id = provedor.usuarioDaSessao();
          if (id) gravarSessao(id);
        }
      });
    },
    modo: function () { return provedor === R.ProvedorSupabase ? 'supabase' : 'local'; },
    demonstracao: function () { return D.modo() === 'local' && !!(R.Config && R.Config.demonstracao); },

    // ----- sessão -----
    usuarioAtual: function () { var id = lerSessao(); return id ? porId(estado.usuarios, id) : null; },
    entrarComPerfil: function (id) { gravarSessao(id); emitir('mudou', {tipo: 'sessao'}); },
    entrarComEmail: function (email, senha) {
      return provedor.entrar(email, senha, estado).then(function (resultado) {
        if (resultado.estado) estado = resultado.estado;
        gravarSessao(resultado.usuarioId);
        emitir('mudou', {tipo: 'sessao'});
      });
    },
    cadastrar: function (email, senha, perfil) {
      return provedor.cadastrar(email, senha, perfil, estado).then(function (r) {
        // modo local: a pessoa nova entra direto no estado em memória
        if (r && r.usuario && !porId(estado.usuarios, r.usuario.id)) { estado.usuarios.push(r.usuario); gravar('salvarPerfil', r.usuario); emitir('mudou', {tipo: 'perfil'}); }
        return r;
      });
    },
    sair: function () {
      gravarSessao(null);
      if (provedor.sair) provedor.sair();
      emitir('mudou', {tipo: 'sessao'});
    },

    // ----- preferências (por aparelho) -----
    preferencias: lerPreferencias,
    salvarPreferencias: function (mudancas) {
      var p = Object.assign(lerPreferencias(), mudancas);
      try { localStorage.setItem(CHAVE_PREFERENCIAS, JSON.stringify(p)); } catch (e) {}
      emitir('preferencias', p);
      return p;
    },

    // ----- setores e pessoas -----
    setores: function () { return estado.setores; },
    setor: function (id) { return porId(estado.setores, id); },
    usuarios: function () { return estado.usuarios; },
    usuario: function (id) { return porId(estado.usuarios, id); },
    membros: function (setorId) { return estado.usuarios.filter(function (u) { return u.setorId === setorId; }); },
    salvarPerfil: function (dados) {
      var u = porId(estado.usuarios, dados.id);
      var novo = !u;
      if (novo) { u = Object.assign({status: 'disponivel'}, dados, {id: dados.id || novoId(), criadoEm: agora()}); estado.usuarios.push(u); }
      else Object.assign(u, dados);
      emitir('mudou', {tipo: 'perfil'});
      return gravar(novo ? 'criarPerfil' : 'salvarPerfil', u).then(function () { return u; });
    },
    // foto: recebe um dataURL já reduzido; o provedor decide onde guardar
    salvarFoto: function (usuarioId, dataUrl) {
      return Promise.resolve(provedor.salvarFoto ? provedor.salvarFoto(usuarioId, dataUrl) : dataUrl).then(function (endereco) {
        var u = porId(estado.usuarios, usuarioId);
        if (u) { u.foto = endereco; emitir('mudou', {tipo: 'perfil'}); return gravar('salvarPerfil', u); }
      });
    },

    // ----- solicitações -----
    solicitacao: function (id) { return porId(estado.solicitacoes, id); },
    solicitacoes: function (usuario, filtro) {
      var setorId = usuario.setorId;
      return estado.solicitacoes.filter(function (s) {
        if (filtro === 'recebidas') return s.setorDestino === setorId;
        if (filtro === 'enviadas') return s.setorOrigem === setorId;
        return s.setorDestino === setorId || s.setorOrigem === setorId;
      }).sort(function (a, b) { return b.atualizadaEm - a.atualizadaEm; });
    },
    todasSolicitacoes: function () { return estado.solicitacoes; },
    naoLida: function (s, usuario) {
      if (!usuario || s.ultimoAutorId === usuario.id) return false;
      return (s.lidas && s.lidas[usuario.id] || 0) < s.atualizadaEm;
    },
    marcarLida: function (id, usuario) {
      var s = porId(estado.solicitacoes, id);
      if (!s || !D.naoLida(s, usuario)) return;
      s.lidas = s.lidas || {};
      s.lidas[usuario.id] = agora();
      emitir('mudou', {tipo: 'leitura'});
      gravar('marcarSolicitacaoLida', {solicitacaoId: id, usuarioId: usuario.id, em: s.lidas[usuario.id]});
    },
    criarSolicitacao: function (dados, autor) {
      var momento = agora();
      var s = {
        id: novoId(), numero: estado.proximoNumero++,
        tipo: dados.tipo, titulo: dados.titulo, descricao: dados.descricao || '',
        dados: dados.dados || null,   // campos do tipo (ex.: códigos, CFOP, pedido)
        anexos: dados.anexos && dados.anexos.length ? dados.anexos : [],   // imagens
        setorOrigem: autor.setorId, setorDestino: dados.setorDestino,
        autorId: autor.id, responsavelId: null,
        status: 'aberta', prioridade: dados.prioridade || 'normal',
        nota: {numero: dados.notaNumero || '', fornecedor: dados.notaFornecedor || ''},
        criadaEm: momento, atualizadaEm: momento, ultimoAutorId: autor.id,
        lidas: {}, mensagens: []
      };
      s.lidas[autor.id] = momento;
      estado.solicitacoes.unshift(s);
      emitir('solicitacao:nova', {solicitacao: s});
      emitir('mudou', {tipo: 'solicitacao'});
      gravar('criarSolicitacao', s).then(function (gravada) {
        if (gravada && gravada.numero && gravada.numero !== s.numero) { s.numero = gravada.numero; emitir('mudou', {tipo: 'solicitacao'}); }
      });
      return s;
    },
    // mudancas: {status?, responsavelId?, prioridade?}; textoEvento vira uma linha no histórico
    atualizarSolicitacao: function (id, mudancas, autor, textoEvento) {
      var s = porId(estado.solicitacoes, id);
      if (!s) return;
      Object.assign(s, mudancas, {atualizadaEm: agora(), ultimoAutorId: autor.id});
      s.lidas = s.lidas || {}; s.lidas[autor.id] = s.atualizadaEm;
      var evento = null;
      if (textoEvento) {
        evento = {id: novoId(), solicitacaoId: id, autorId: autor.id, tipo: 'evento', texto: textoEvento, em: s.atualizadaEm};
        s.mensagens.push(evento);
      }
      emitir('solicitacao:atualizada', {solicitacao: s});
      emitir('mudou', {tipo: 'solicitacao'});
      gravar('atualizarSolicitacao', {solicitacao: s, mudancas: mudancas, evento: evento});
    },
    responderSolicitacao: function (id, autor, texto, anexos) {
      var s = porId(estado.solicitacoes, id);
      texto = (texto || '').trim();
      if (!s || (!texto && !(anexos && anexos.length))) return;
      var m = {id: novoId(), solicitacaoId: id, autorId: autor.id, tipo: 'texto', texto: texto, em: agora()};
      if (anexos && anexos.length) m.anexos = anexos;
      s.mensagens.push(m);
      s.atualizadaEm = m.em; s.ultimoAutorId = autor.id;
      s.lidas = s.lidas || {}; s.lidas[autor.id] = m.em;
      emitir('solicitacao:mensagem', {solicitacao: s, mensagem: m});
      emitir('mudou', {tipo: 'solicitacao'});
      gravar('responderSolicitacao', {solicitacao: s, mensagem: m});
    },

    // ----- chat interno -----
    conversa: function (id) { return porId(estado.conversas, id); },
    conversas: function (usuario) {
      return estado.conversas.filter(function (c) {
        return c.tipo === 'setor' || c.participantes.indexOf(usuario.id) >= 0;
      }).sort(function (a, b) { return D.ultimaMensagemEm(b) - D.ultimaMensagemEm(a); });
    },
    ultimaMensagemEm: function (c) { var m = c.mensagens[c.mensagens.length - 1]; return m ? m.em : (c.criadaEm || 0); },
    naoLidasConversa: function (c, usuario) {
      var lida = c.lidas && c.lidas[usuario.id] || 0;
      return c.mensagens.filter(function (m) { return m.em > lida && m.autorId !== usuario.id; }).length;
    },
    marcarConversaLida: function (id, usuario) {
      var c = porId(estado.conversas, id);
      if (!c || !D.naoLidasConversa(c, usuario)) return;
      c.lidas = c.lidas || {};
      c.lidas[usuario.id] = agora();
      emitir('mudou', {tipo: 'leitura'});
      gravar('marcarConversaLida', {conversaId: id, usuarioId: usuario.id, em: c.lidas[usuario.id]});
    },
    conversaDireta: function (usuarioA, usuarioB) {
      var ids = [usuarioA, usuarioB].sort();
      var id = 'direta-' + ids.join('-');
      var c = porId(estado.conversas, id);
      if (!c) {
        c = {id: id, tipo: 'direta', participantes: ids, criadaEm: agora(), lidas: {}, mensagens: []};
        estado.conversas.push(c);
        gravar('criarConversa', c);
      }
      return c;
    },
    enviarMensagem: function (conversaId, autor, texto, anexos) {
      var c = porId(estado.conversas, conversaId);
      texto = (texto || '').trim();
      if (!c || (!texto && !(anexos && anexos.length))) return;
      var m = {id: novoId(), conversaId: conversaId, autorId: autor.id, texto: texto, em: agora()};
      if (anexos && anexos.length) m.anexos = anexos;
      c.mensagens.push(m);
      c.lidas = c.lidas || {}; c.lidas[autor.id] = m.em;
      emitir('mensagem:nova', {conversa: c, mensagem: m});
      emitir('mudou', {tipo: 'mensagem'});
      gravar('enviarMensagem', {conversa: c, mensagem: m});
      return m;
    },
    // usado pela demonstração para "responder" como outra pessoa
    receberComo: function (conversaId, autor, texto) {
      var c = porId(estado.conversas, conversaId);
      if (!c) return;
      var m = {id: novoId(), conversaId: conversaId, autorId: autor.id, texto: texto, em: agora()};
      c.mensagens.push(m);
      emitir('mensagem:nova', {conversa: c, mensagem: m});
      emitir('mudou', {tipo: 'mensagem'});
      gravar('enviarMensagem', {conversa: c, mensagem: m});
    },

    // ----- contadores -----
    pendentesParaMim: function (usuario) {
      return estado.solicitacoes.filter(function (s) {
        return s.setorDestino === usuario.setorId && s.status !== 'resolvida' && D.naoLida(s, usuario);
      }).length;
    },
    mensagensNaoLidas: function (usuario) {
      return D.conversas(usuario).reduce(function (t, c) { return t + D.naoLidasConversa(c, usuario); }, 0);
    }
  };
})();
