/* ReqAW — configuração.
   provedor: 'local'    → dados de demonstração guardados neste computador (funciona sem internet)
             'supabase' → servidor real, compartilhado entre todos os PCs, site e celular

   Para ligar o Supabase: crie o projeto, rode supabase/migracoes/001_estrutura.sql
   no SQL Editor, copie a "Project URL" e a chave "anon public" (Settings → API)
   e cole abaixo. A chave anon é pública por natureza; a proteção dos dados é feita
   pelas regras de segurança (RLS) que estão no arquivo de migração. */
window.ReqAW = window.ReqAW || {};
window.ReqAW.Config = {
  provedor: 'local',
  supabase: {
    url: '',        // ex.: https://xxxxxxxx.supabase.co
    chaveAnon: ''   // chave "anon public"
  },
  // simulação de solicitações chegando e respostas automáticas no chat (só no modo local)
  demonstracao: true
};
