/* ReqAW — provedor SUPABASE (servidor real).
   Usa as tabelas de supabase/migracoes/001_estrutura.sql e o tempo real do Supabase
   para que uma solicitação criada em um PC apareça (com o feixe de luz) nos outros.
   A biblioteca fica em app/vendor/supabase.js e só é carregada neste modo.

   Convenção: no banco os nomes são snake_case (setor_id); na tela, camelCase (setorId).
   As funções "paraTela*" e "paraBanco*" fazem a conversão. */
(function () {
  var R = window.ReqAW = window.ReqAW || {};
  var cliente = null, sessao = null, aoMudar = null, canal = null;

  // ---------- utilidades ----------
  function carregarBiblioteca() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    return new Promise(function (resolver, rejeitar) {
      var s = document.createElement('script');
      s.src = 'vendor/supabase.js';
      s.onload = resolver;
      s.onerror = function () { rejeitar(new Error('Não foi possível carregar app/vendor/supabase.js')); };
      document.head.appendChild(s);
    });
  }
  function ms(texto) { return texto ? Date.parse(texto) : 0; }
  function iso(numero) { return new Date(numero || Date.now()).toISOString(); }
  function verificar(resposta) { if (resposta.error) throw resposta.error; return resposta.data; }

  // ---------- conversões banco → tela ----------
  function paraTelaPerfil(l) {
    return {id: l.id, nome: l.nome, setorId: l.setor_id, cargo: l.cargo || '', ramal: l.ramal || '', email: l.email || '',
      telefone: l.telefone || '', sobre: l.sobre || '', foto: l.foto_url || '', status: l.status || 'disponivel', avisos: l.avisos || null, criadoEm: ms(l.criado_em)};
  }
  // sem as chaves "lidas" e "mensagens": o estado mantém as que já tem
  function paraTelaSolicitacao(l) {
    return {id: l.id, numero: l.numero, tipo: l.tipo, titulo: l.titulo, descricao: l.descricao || '',
      setorOrigem: l.setor_origem, setorDestino: l.setor_destino, autorId: l.autor_id, responsavelId: l.responsavel_id,
      status: l.status, prioridade: l.prioridade, nota: {numero: l.nota_numero || '', fornecedor: l.nota_fornecedor || ''}, dados: l.dados || null, anexos: l.anexos || [],
      criadaEm: ms(l.criada_em), atualizadaEm: ms(l.atualizada_em), ultimoAutorId: l.ultimo_autor_id};
  }
  function paraTelaMensagemSolicitacao(l) {
    return {id: l.id, solicitacaoId: l.solicitacao_id, autorId: l.autor_id, tipo: l.tipo, texto: l.texto || '', anexos: l.anexos || undefined, em: ms(l.criada_em)};
  }
  function paraTelaConversa(l) {
    return {id: l.id, tipo: l.tipo, setorId: l.setor_id, participantes: l.participantes || [], criadaEm: ms(l.criada_em)};
  }
  function paraTelaMensagem(l) {
    return {id: l.id, conversaId: l.conversa_id, autorId: l.autor_id, texto: l.texto || '', anexos: l.anexos || undefined, em: ms(l.criada_em)};
  }

  // ---------- conversões tela → banco ----------
  function paraBancoPerfil(u) {
    return {id: u.id, nome: u.nome, setor_id: u.setorId, cargo: u.cargo, ramal: u.ramal, email: u.email,
      telefone: u.telefone, sobre: u.sobre, foto_url: u.foto, status: u.status, avisos: u.avisos || null, atualizado_em: iso()};
  }

  // ---------- leitura completa ----------
  function carregarTudo() {
    var eu = sessao.user.id;
    return Promise.all([
      cliente.from('setores').select('*').order('ordem'),
      cliente.from('perfis').select('*').order('nome'),
      cliente.from('solicitacoes').select('*').order('atualizada_em', {ascending: false}).limit(500),
      cliente.from('solicitacao_mensagens').select('*').order('criada_em').limit(5000),
      cliente.from('solicitacao_leituras').select('*').eq('perfil_id', eu),
      cliente.from('conversas').select('*'),
      cliente.from('mensagens').select('*').order('criada_em').limit(5000),
      cliente.from('conversa_leituras').select('*').eq('perfil_id', eu)
    ]).then(function (r) {
      var setores = verificar(r[0]), perfis = verificar(r[1]), solicitacoes = verificar(r[2]);
      var mensagensSolic = verificar(r[3]), leiturasSolic = verificar(r[4]);
      var conversas = verificar(r[5]), mensagens = verificar(r[6]), leiturasConv = verificar(r[7]);

      var estado = {
        versao: 1,
        setores: setores.map(function (s) { return {id: s.id, nome: s.nome, cor: s.cor, descricao: s.descricao || ''}; }),
        usuarios: perfis.map(paraTelaPerfil),
        solicitacoes: solicitacoes.map(function (l) {
          var s = paraTelaSolicitacao(l);
          s.lidas = {}; s.mensagens = [];
          return s;
        }),
        conversas: conversas.map(function (l) {
          var c = paraTelaConversa(l);
          c.lidas = {}; c.mensagens = [];
          return c;
        }),
        proximoNumero: 1
      };
      var indiceS = {}, indiceC = {};
      estado.solicitacoes.forEach(function (s) { indiceS[s.id] = s; estado.proximoNumero = Math.max(estado.proximoNumero, (s.numero || 0) + 1); });
      estado.conversas.forEach(function (c) { indiceC[c.id] = c; });
      mensagensSolic.forEach(function (l) { var s = indiceS[l.solicitacao_id]; if (s) s.mensagens.push(paraTelaMensagemSolicitacao(l)); });
      leiturasSolic.forEach(function (l) { var s = indiceS[l.solicitacao_id]; if (s) s.lidas[eu] = ms(l.lida_em); });
      mensagens.forEach(function (l) { var c = indiceC[l.conversa_id]; if (c) c.mensagens.push(paraTelaMensagem(l)); });
      leiturasConv.forEach(function (l) { var c = indiceC[l.conversa_id]; if (c) c.lidas[eu] = ms(l.lida_em); });
      return estado;
    });
  }

  // estado mínimo para a tela de login (só os setores, para o cadastro)
  function estadoSemLogin() {
    return cliente.from('setores').select('*').order('ordem').then(function (r) {
      return {versao: 1, setores: (r.data || []).map(function (s) { return {id: s.id, nome: s.nome, cor: s.cor, descricao: s.descricao || ''}; }),
        usuarios: [], solicitacoes: [], conversas: [], proximoNumero: 1};
    });
  }

  // ---------- tempo real ----------
  function assinarTempoReal() {
    if (canal || !aoMudar) return;
    function ouvir(tabela, tipo, conversor) {
      canal.on('postgres_changes', {event: '*', schema: 'public', table: tabela}, function (p) {
        if (p.eventType === 'DELETE') return;
        aoMudar(tipo, conversor(p.new));
      });
    }
    canal = cliente.channel('reqaw-geral');
    ouvir('solicitacoes', 'solicitacao', paraTelaSolicitacao);
    ouvir('solicitacao_mensagens', 'solicitacao_mensagem', paraTelaMensagemSolicitacao);
    ouvir('mensagens', 'mensagem', paraTelaMensagem);
    ouvir('perfis', 'perfil', paraTelaPerfil);
    ouvir('conversas', 'conversa', paraTelaConversa);
    canal.subscribe();
  }

  // ---------- imagens anexadas ----------
  // sobe para o Storage (balde "anexos", pasta do autor) as que ainda são dataURL
  // e troca o endereço pelo público; o objeto é atualizado no lugar
  function subirAnexos(lista, autorId, prefixo) {
    if (!lista || !lista.length) return Promise.resolve(lista || []);
    return Promise.all(lista.map(function (a, i) {
      if (!/^data:/.test(a.url)) return a;
      return fetch(a.url).then(function (r) { return r.blob(); }).then(function (blob) {
        var caminho = autorId + '/' + prefixo + '-' + i + '.jpg';
        return cliente.storage.from('anexos').upload(caminho, blob, {upsert: true, contentType: 'image/jpeg'}).then(function (r) {
          verificar(r);
          a.url = cliente.storage.from('anexos').getPublicUrl(caminho).data.publicUrl;
          return a;
        });
      });
    }));
  }

  // ---------- gravações ----------
  var acoes = {
    criarPerfil: function (u) { return cliente.from('perfis').upsert(paraBancoPerfil(u)).then(verificar); },
    salvarPerfil: function (u) { return cliente.from('perfis').upsert(paraBancoPerfil(u)).then(verificar); },
    criarSolicitacao: function (s) {
      return subirAnexos(s.anexos, s.autorId, s.id).then(function () { return cliente.from('solicitacoes').insert({
        id: s.id, tipo: s.tipo, titulo: s.titulo, descricao: s.descricao,
        setor_origem: s.setorOrigem, setor_destino: s.setorDestino, autor_id: s.autorId,
        status: s.status, prioridade: s.prioridade, nota_numero: s.nota.numero, nota_fornecedor: s.nota.fornecedor, dados: s.dados, anexos: s.anexos || [],
        criada_em: iso(s.criadaEm), atualizada_em: iso(s.atualizadaEm), ultimo_autor_id: s.autorId
      }).select().single(); }).then(function (r) { return paraTelaSolicitacao(verificar(r)); });
    },
    atualizarSolicitacao: function (d) {
      var mudancas = {atualizada_em: iso(d.solicitacao.atualizadaEm), ultimo_autor_id: d.solicitacao.ultimoAutorId};
      if ('status' in d.mudancas) mudancas.status = d.mudancas.status;
      if ('responsavelId' in d.mudancas) mudancas.responsavel_id = d.mudancas.responsavelId;
      if ('prioridade' in d.mudancas) mudancas.prioridade = d.mudancas.prioridade;
      if ('setorDestino' in d.mudancas) mudancas.setor_destino = d.mudancas.setorDestino;
      return cliente.from('solicitacoes').update(mudancas).eq('id', d.solicitacao.id).then(verificar).then(function () {
        if (d.evento) return acoes.inserirMensagemSolicitacao(d.evento);
      });
    },
    responderSolicitacao: function (d) { return acoes.inserirMensagemSolicitacao(d.mensagem); },
    inserirMensagemSolicitacao: function (m) {
      // o gatilho do banco atualiza "atualizada_em" e "ultimo_autor_id" da solicitação
      return subirAnexos(m.anexos, m.autorId, m.id).then(function () {
        return cliente.from('solicitacao_mensagens').insert({
          id: m.id, solicitacao_id: m.solicitacaoId, autor_id: m.autorId, tipo: m.tipo, texto: m.texto, anexos: m.anexos || null, criada_em: iso(m.em)
        });
      }).then(verificar);
    },
    marcarSolicitacaoLida: function (d) {
      return cliente.from('solicitacao_leituras').upsert({solicitacao_id: d.solicitacaoId, perfil_id: d.usuarioId, lida_em: iso(d.em)}).then(verificar);
    },
    marcarConversaLida: function (d) {
      return cliente.from('conversa_leituras').upsert({conversa_id: d.conversaId, perfil_id: d.usuarioId, lida_em: iso(d.em)}).then(verificar);
    },
    criarConversa: function (c) {
      return cliente.from('conversas').upsert({id: c.id, tipo: c.tipo, setor_id: c.setorId || null, participantes: c.participantes, criada_em: iso(c.criadaEm)}).then(verificar);
    },
    enviarMensagem: function (d) {
      return subirAnexos(d.mensagem.anexos, d.mensagem.autorId, d.mensagem.id).then(function () {
        return cliente.from('mensagens').insert({
          id: d.mensagem.id, conversa_id: d.conversa.id, autor_id: d.mensagem.autorId, texto: d.mensagem.texto, anexos: d.mensagem.anexos || null, criada_em: iso(d.mensagem.em)
        });
      }).then(verificar);
    }
  };

  R.ProvedorSupabase = {
    carregar: function (config) {
      var c = config.supabase || {};
      if (!c.url || !c.chaveAnon) return Promise.reject(new Error('Preencha url e chaveAnon do Supabase em app/js/config.js'));
      return carregarBiblioteca().then(function () {
        cliente = window.supabase.createClient(c.url, c.chaveAnon, {auth: {persistSession: true, autoRefreshToken: true}});
        return cliente.auth.getSession();
      }).then(function (r) {
        sessao = r.data && r.data.session;
        return sessao ? carregarTudo() : estadoSemLogin();
      });
    },
    usuarioDaSessao: function () { return sessao ? sessao.user.id : null; },
    escutar: function (funcao) { aoMudar = funcao; if (sessao) assinarTempoReal(); },
    gravar: function (acao, dados) {
      if (!acoes[acao]) return Promise.reject(new Error('Ação desconhecida: ' + acao));
      return acoes[acao](dados);
    },
    entrar: function (email, senha) {
      return cliente.auth.signInWithPassword({email: email, password: senha}).then(function (r) {
        sessao = verificar(r).session;
        assinarTempoReal();
        return carregarTudo();
      }).then(function (estado) { return {estado: estado, usuarioId: sessao.user.id}; });
    },
    // o gatilho "criar_perfil_do_usuario" cria o perfil a partir destes metadados
    cadastrar: function (email, senha, perfil) {
      return cliente.auth.signUp({email: email, password: senha, options: {data: {nome: perfil.nome, setor_id: perfil.setorId, cargo: perfil.cargo || ''}}}).then(verificar);
    },
    sair: function () {
      if (canal) { cliente.removeChannel(canal); canal = null; }
      sessao = null;
      return cliente.auth.signOut();
    },
    // foto vai para o Storage (balde "fotos"), em uma pasta com o id do usuário
    salvarFoto: function (usuarioId, dataUrl) {
      return fetch(dataUrl).then(function (r) { return r.blob(); }).then(function (blob) {
        var caminho = usuarioId + '/perfil.jpg';
        return cliente.storage.from('fotos').upload(caminho, blob, {upsert: true, contentType: 'image/jpeg'}).then(function (r) {
          verificar(r);
          return cliente.storage.from('fotos').getPublicUrl(caminho).data.publicUrl + '?v=' + Date.now();
        });
      });
    }
  };
})();
