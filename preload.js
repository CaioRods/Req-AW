/* Ponte segura entre a tela e o Electron. A tela só enxerga "reqawNativo". */
const {contextBridge, ipcRenderer} = require('electron');

contextBridge.exposeInMainWorld('reqawNativo', {
  // controles da janela (botões no estilo Apple)
  minimizar: () => ipcRenderer.send('janela:minimizar'),
  maximizar: () => ipcRenderer.send('janela:maximizar'),
  fechar: () => ipcRenderer.send('janela:fechar'),
  estadoJanela: () => ipcRenderer.invoke('janela:estado'),
  aoMudarJanela: funcao => ipcRenderer.on('janela:estado', (e, d) => funcao(d)),
  aoMudarFoco: funcao => ipcRenderer.on('janela:foco', (e, focada) => funcao(focada)),

  // notificação na área de trabalho
  notificarPC: dados => ipcRenderer.send('aviso:pc', dados),
  notificarChat: dados => ipcRenderer.send('chat:pc', dados),
  aoAbrirConversa: funcao => ipcRenderer.on('abrir-conversa', (e, id) => funcao(id)),
  aoAbrirSolicitacao: funcao => ipcRenderer.on('abrir-solicitacao', (e, id) => funcao(id)),
  informarPendentes: total => ipcRenderer.send('app:pendentes', total),

  // usados pela janela da notificação
  aoMostrarAviso: funcao => ipcRenderer.on('aviso:mostrar', (e, dados) => funcao(dados)),
  aoMostrarChat: funcao => ipcRenderer.on('chat:mostrar', (e, dados) => funcao(dados)),
  mouseSobreAviso: sobre => ipcRenderer.send('aviso:mouse', sobre),
  abrirConversaDoAviso: id => ipcRenderer.send('aviso:abrir-conversa', id),
  abrirDoAviso: id => ipcRenderer.send('aviso:abrir', id),
  fecharAviso: () => ipcRenderer.send('aviso:fechar')
});
