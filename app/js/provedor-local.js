/* ReqAW — provedor LOCAL.
   Guarda tudo no localStorage deste aparelho. Serve para desenvolver e demonstrar
   sem servidor. Duas abas do navegador abertas com usuários diferentes conversam
   entre si (o evento "storage" avisa a outra aba). */
(function () {
  var R = window.ReqAW = window.ReqAW || {};
  var CHAVE = 'reqaw:dados:v1';

  function salvar(estado) {
    try { localStorage.setItem(CHAVE, JSON.stringify(estado)); return true; }
    catch (e) { console.error('Sem espaço no armazenamento local', e); return false; }
  }

  // ---------- dados de demonstração ----------
  function semente() {
    var agora = Date.now(), min = 60000, hora = 60 * min, dia = 24 * hora;
    var setores = [
      {id: 'cadastro',    nome: 'Cadastro',    cor: 'info',      descricao: 'Produtos, fornecedores, clientes e parâmetros do ERP.'},
      {id: 'compras',     nome: 'Compras',     cor: 'acento',    descricao: 'Pedidos de compra, cotações e negociação com fornecedores.'},
      {id: 'fiscal',      nome: 'Fiscal',      cor: 'primaria',  descricao: 'Lançamento de notas, TOPs, impostos e escrituração.'},
      {id: 'financeiro',  nome: 'Financeiro',  cor: 'aviso',     descricao: 'Pagamentos, boletos, vencimentos e conciliação.'},
      {id: 'recebimento', nome: 'Recebimento', cor: 'ciano',     descricao: 'Conferência física, portaria e entrada de mercadorias.'},
      {id: 'ti',          nome: 'TI',          cor: 'falha',     descricao: 'Sistemas, acessos, equipamentos e integrações.'}
    ];
    function pessoa(id, nome, setorId, cargo, ramal, status, sobre) {
      var login = nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(' ');
      return {id: id, nome: nome, setorId: setorId, cargo: cargo, ramal: ramal, status: status, sobre: sobre || '',
        email: login[0] + '.' + login[login.length - 1] + '@empresa.local', telefone: '', foto: '', criadoEm: agora - 30 * dia};
    }
    var usuarios = [
      pessoa('u-ana', 'Ana Lima', 'cadastro', 'Analista de cadastro', '2104', 'disponivel', 'Cuido de produtos, NCM e fornecedores.'),
      pessoa('u-bruno', 'Bruno Teixeira', 'cadastro', 'Assistente de cadastro', '2105', 'ocupado'),
      pessoa('u-carla', 'Carla Mendes', 'compras', 'Compradora', '2201', 'disponivel', 'Pedidos de matéria-prima e embalagens.'),
      pessoa('u-diego', 'Diego Rocha', 'compras', 'Comprador sênior', '2202', 'ausente'),
      pessoa('u-caio', 'Caio Rodrigues', 'fiscal', 'Lançamento de NF-e', '2301', 'disponivel', 'Entrada de notas no Sankhya.'),
      pessoa('u-fernanda', 'Fernanda Alves', 'fiscal', 'Analista fiscal', '2302', 'disponivel'),
      pessoa('u-gustavo', 'Gustavo Pereira', 'financeiro', 'Contas a pagar', '2401', 'ocupado'),
      pessoa('u-helena', 'Helena Costa', 'financeiro', 'Coordenadora financeira', '2402', 'disponivel'),
      pessoa('u-igor', 'Igor Santos', 'recebimento', 'Conferente', '2501', 'disponivel'),
      pessoa('u-julia', 'Júlia Martins', 'ti', 'Suporte de sistemas', '2601', 'disponivel')
    ];

    var sequencia = 0;
    function msg(solicitacaoId, autorId, texto, em, tipo) {
      return {id: 'm-' + (++sequencia), solicitacaoId: solicitacaoId, autorId: autorId, tipo: tipo || 'texto', texto: texto, em: em};
    }
    function solic(d) {
      var lidas = {};
      lidas[d.autorId] = d.atualizadaEm;
      if (d.lidaPor) d.lidaPor.forEach(function (u) { lidas[u] = d.atualizadaEm; });
      return {
        id: d.id, numero: d.numero, tipo: d.tipo, titulo: d.titulo, descricao: d.descricao,
        setorOrigem: d.origem, setorDestino: d.destino, autorId: d.autorId, responsavelId: d.responsavelId || null,
        status: d.status, prioridade: d.prioridade, nota: d.nota || {numero: '', fornecedor: ''},
        criadaEm: d.criadaEm, atualizadaEm: d.atualizadaEm, ultimoAutorId: d.ultimoAutorId || d.autorId,
        lidas: lidas, mensagens: d.mensagens || []
      };
    }
    var solicitacoes = [
      solic({id: 's-141', numero: 141, tipo: 'Problema para lançar nota', titulo: 'Carga parada na portaria sem XML',
        descricao: 'O caminhão da Transportes Vale chegou e o fornecedor não enviou o XML. Precisamos liberar a descarga.',
        origem: 'recebimento', destino: 'fiscal', autorId: 'u-igor', responsavelId: 'u-caio', status: 'andamento', prioridade: 'urgente',
        nota: {numero: '88.214', fornecedor: 'Plásticos Vale Ltda'}, criadaEm: agora - 22 * min, atualizadaEm: agora - 12 * min, ultimoAutorId: 'u-caio', lidaPor: ['u-caio'],
        mensagens: [msg('s-141', 'u-caio', 'Caio Rodrigues assumiu a solicitação', agora - 18 * min, 'evento'),
                    msg('s-141', 'u-caio', 'Já pedi o XML ao fornecedor por e-mail. Assim que chegar eu lanço.', agora - 12 * min)]}),
      solic({id: 's-140', numero: 140, tipo: 'Divergência no pedido', titulo: 'Nota com CFOP diferente do pedido',
        descricao: 'A nota veio com CFOP 6102 e o pedido está como 6101. Confirma qual vale para eu ajustar no pedido?',
        origem: 'compras', destino: 'fiscal', autorId: 'u-carla', status: 'aberta', prioridade: 'normal',
        nota: {numero: '12.304', fornecedor: 'Metalúrgica Sul S/A'}, criadaEm: agora - 40 * min, atualizadaEm: agora - 40 * min}),
      solic({id: 's-139', numero: 139, tipo: 'Divergência no pedido', titulo: 'Pedido sem saldo para a nota 7.719',
        descricao: 'O pedido 4512 não tem saldo para as 120 caixas da nota. Pode ampliar o pedido?',
        origem: 'fiscal', destino: 'compras', autorId: 'u-fernanda', responsavelId: 'u-diego', status: 'aguardando', prioridade: 'alta',
        nota: {numero: '7.719', fornecedor: 'Embalagens Rio Ltda'}, criadaEm: agora - 5 * hora, atualizadaEm: agora - 3 * hora, ultimoAutorId: 'u-diego', lidaPor: ['u-diego'],
        mensagens: [msg('s-139', 'u-diego', 'Diego Rocha assumiu a solicitação', agora - 4 * hora, 'evento'),
                    msg('s-139', 'u-diego', 'Vou falar com o fornecedor, pode ter sido envio a mais.', agora - 3 * hora)]}),
      solic({id: 's-138', numero: 138, tipo: 'Alteração de cadastro', titulo: 'NCM errado no produto 10452',
        descricao: 'O produto 10452 está com NCM 8471.30.19, mas a nota traz 8471.30.12. A TOP trava na validação.',
        origem: 'fiscal', destino: 'cadastro', autorId: 'u-caio', responsavelId: 'u-ana', status: 'andamento', prioridade: 'alta',
        nota: {numero: '45.871', fornecedor: 'Distribuidora Norte Ltda'}, criadaEm: agora - 3 * hora, atualizadaEm: agora - 2 * hora, ultimoAutorId: 'u-ana', lidaPor: ['u-ana'],
        mensagens: [msg('s-138', 'u-ana', 'Ana Lima assumiu a solicitação', agora - 170 * min, 'evento'),
                    msg('s-138', 'u-ana', 'Vou corrigir. Confirma que é 8471.30.12 mesmo?', agora - 165 * min),
                    msg('s-138', 'u-caio', 'Isso, conforme a nota e a última compra.', agora - 150 * min),
                    msg('s-138', 'u-ana', 'Fechado, só aguardando liberação do TI para alterar o NCM.', agora - 2 * hora)]}),
      solic({id: 's-137', numero: 137, tipo: 'Problema para lançar nota', titulo: 'Nota de serviço sem retenção de ISS',
        descricao: 'A NFS-e da Limpeza Total veio sem retenção. Pode conferir antes do pagamento?',
        origem: 'financeiro', destino: 'fiscal', autorId: 'u-helena', responsavelId: 'u-fernanda', status: 'resolvida', prioridade: 'normal',
        nota: {numero: '2.031', fornecedor: 'Limpeza Total ME'}, criadaEm: agora - 2 * dia, atualizadaEm: agora - 30 * hora, ultimoAutorId: 'u-fernanda', lidaPor: ['u-caio', 'u-fernanda'],
        mensagens: [msg('s-137', 'u-fernanda', 'Fornecedor do Simples, sem retenção mesmo. Pode pagar.', agora - 30 * hora),
                    msg('s-137', 'u-fernanda', 'Fernanda Alves marcou como Resolvida', agora - 30 * hora, 'evento')]}),
      solic({id: 's-136', numero: 136, tipo: 'Pagamento / boleto', titulo: 'Boleto com vencimento diferente da nota',
        descricao: 'A duplicata da nota 9.932 vence dia 20, mas o boleto veio para dia 15.',
        origem: 'fiscal', destino: 'financeiro', autorId: 'u-caio', responsavelId: 'u-gustavo', status: 'resolvida', prioridade: 'baixa',
        nota: {numero: '9.932', fornecedor: 'Química Leste Ltda'}, criadaEm: agora - 3 * dia, atualizadaEm: agora - 2 * dia, ultimoAutorId: 'u-gustavo', lidaPor: ['u-caio', 'u-gustavo'],
        mensagens: [msg('s-136', 'u-gustavo', 'Ajustei o vencimento no financeiro para o dia 15.', agora - 2 * dia),
                    msg('s-136', 'u-gustavo', 'Gustavo Pereira marcou como Resolvida', agora - 2 * dia, 'evento')]}),
      solic({id: 's-135', numero: 135, tipo: 'Acesso ou sistema', titulo: 'Sem acesso à tela de produtos',
        descricao: 'Depois da atualização perdi o acesso à tela de cadastro de produtos.',
        origem: 'cadastro', destino: 'ti', autorId: 'u-bruno', responsavelId: 'u-julia', status: 'aguardando', prioridade: 'normal',
        criadaEm: agora - 4 * dia, atualizadaEm: agora - 3 * dia, ultimoAutorId: 'u-julia', lidaPor: ['u-julia'],
        mensagens: [msg('s-135', 'u-julia', 'Abri chamado com a Sankhya, aguardando retorno.', agora - 3 * dia)]})
    ];

    var mid = 0;
    function cm(conversaId, autorId, texto, em) { return {id: 'c-' + (++mid), conversaId: conversaId, autorId: autorId, texto: texto, em: em}; }
    var conversas = setores.map(function (s) {
      return {id: 'setor-' + s.id, tipo: 'setor', setorId: s.id, participantes: [], criadaEm: agora - 30 * dia, lidas: {}, mensagens: []};
    });
    conversas[2].mensagens = [ // canal do Fiscal
      cm('setor-fiscal', 'u-fernanda', 'Bom dia! Hoje fecha a apuração do ICMS, priorizem as notas de entrada até as 15h.', agora - 6 * hora),
      cm('setor-fiscal', 'u-caio', 'Combinado. Estou com 14 notas na fila.', agora - 5 * hora),
      cm('setor-fiscal', 'u-igor', 'Pessoal, chegaram mais 3 cargas agora.', agora - 25 * min)
    ];
    conversas[2].lidas = {'u-caio': agora - 5 * hora, 'u-fernanda': agora - 5 * hora};
    conversas[1].mensagens = [cm('setor-compras', 'u-carla', 'Quem puder, confere o pedido 4520 que veio com frete FOB.', agora - 26 * hora)];
    conversas.push({id: 'direta-u-ana-u-caio', tipo: 'direta', participantes: ['u-ana', 'u-caio'], criadaEm: agora - 10 * dia, lidas: {'u-caio': agora - hora}, mensagens: [
      cm('direta-u-ana-u-caio', 'u-ana', 'Caio, viu que mudou a regra do NCM das embalagens?', agora - 3 * hora),
      cm('direta-u-ana-u-caio', 'u-caio', 'Vi sim, já ajustei as TOPs.', agora - 170 * min),
      cm('direta-u-ana-u-caio', 'u-ana', 'Perfeito, obrigada!', agora - 8 * min)
    ]});
    conversas.push({id: 'direta-u-caio-u-gustavo', tipo: 'direta', participantes: ['u-caio', 'u-gustavo'], criadaEm: agora - 10 * dia, lidas: {'u-caio': agora}, mensagens: [
      cm('direta-u-caio-u-gustavo', 'u-gustavo', 'As notas da Química Leste já podem ir para pagamento?', agora - 2 * dia),
      cm('direta-u-caio-u-gustavo', 'u-caio', 'Podem, todas lançadas.', agora - 2 * dia + 20 * min)
    ]});

    return {versao: 1, setores: setores, usuarios: usuarios, solicitacoes: solicitacoes, conversas: conversas, proximoNumero: 142};
  }

  var estadoAtual = null;

  R.ProvedorLocal = {
    carregar: function () {
      var salvo = null;
      try { salvo = JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch (e) {}
      estadoAtual = salvo && salvo.versao === 1 ? salvo : semente();
      // cada setor com uma cor bem distinta (Recebimento passou de oliva para ciano)
      estadoAtual.setores.forEach(function (s) { if (s.id === 'recebimento' && s.cor === 'terciaria') s.cor = 'ciano'; });
      if (!salvo) salvar(estadoAtual);
      return Promise.resolve(estadoAtual);
    },
    // no modo local toda gravação é "salvar tudo"
    // sem espaço (muitas imagens no modo local) → avisa com o erro
    gravar: function (acao, dados, estado) { return salvar(estado) ? Promise.resolve() : Promise.reject(new Error('Sem espaço no armazenamento local')); },
    // outra aba mudou os dados → entrega o estado inteiro para ser comparado
    escutar: function (aoMudar) {
      window.addEventListener('storage', function (e) {
        if (e.key !== CHAVE || !e.newValue) return;
        try { aoMudar('estado', JSON.parse(e.newValue)); } catch (erro) {}
      });
    },
    salvarFoto: function (usuarioId, dataUrl) { return Promise.resolve(dataUrl); },
    // login de demonstração: e-mail de um perfil + senha. Os perfis de exemplo usam
    // a senha "reqaw"; contas criadas aqui guardam a própria senha neste aparelho.
    // (Só para demonstrar — a segurança de verdade fica com o Supabase.)
    entrar: function (email, senha, estado) {
      var alvo = String(email || '').trim().toLowerCase();
      var u = (estado || estadoAtual).usuarios.filter(function (x) { return String(x.email || '').toLowerCase() === alvo; })[0];
      var senhaCerta = u && (u.senhaLocal || 'reqaw');
      if (!u || senha !== senhaCerta) return Promise.reject(new Error('Invalid login credentials'));
      return Promise.resolve({usuarioId: u.id, estado: null});
    },
    cadastrar: function (email, senha, perfil, estado) {
      var alvo = String(email || '').trim().toLowerCase();
      if ((estado || estadoAtual).usuarios.some(function (x) { return String(x.email || '').toLowerCase() === alvo; })) return Promise.reject(new Error('User already registered'));
      return Promise.resolve({usuario: {id: 'u-' + Date.now().toString(36), nome: perfil.nome, setorId: perfil.setorId, cargo: perfil.cargo || '', ramal: '',
        status: 'disponivel', sobre: '', email: alvo, telefone: '', foto: '', criadoEm: Date.now(), senhaLocal: senha}});
    },
    // apaga os dados de demonstração e começa de novo
    reiniciar: function () { localStorage.removeItem(CHAVE); }
  };
})();
