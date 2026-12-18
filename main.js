/* ReqAW — programa de desktop.
   Electron 22 é a última versão que roda no Windows 7 e 8 (Chromium 108).
   A janela não tem moldura do Windows: os controles (fechar, minimizar,
   expandir) são desenhados pela própria tela, no estilo dos botões da Apple. */
const {app, BrowserWindow, Menu, Tray, shell, screen, ipcMain} = require('electron');
const path = require('path'), fs = require('fs');

// só um ReqAW aberto: abrir de novo traz a janela existente para a frente
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
app.setAppUserModelId('br.com.reqaw.app');

let janela = null, bandeja = null, janelaAviso = null, saindo = false, avisouBandeja = false;

// ---------- lembra tamanho e posição da janela ----------
const arquivoEstado = () => path.join(app.getPath('userData'), 'janela.json');
function lerEstado() { try { return JSON.parse(fs.readFileSync(arquivoEstado(), 'utf8')); } catch (e) { return null; } }
function salvarEstado() {
  if (!janela || janela.isDestroyed()) return;
  try { fs.writeFileSync(arquivoEstado(), JSON.stringify(Object.assign(janela.getNormalBounds(), {maximizada: janela.isMaximized()}))); } catch (e) {}
}
function cabeNaTela(b) {
  return screen.getAllDisplays().some(d => {
    const a = d.workArea;
    return b.x < a.x + a.width - 120 && b.x + b.width > a.x + 120 && b.y >= a.y - 10 && b.y < a.y + a.height - 80;
  });
}

// ---------- janela principal ----------
function criarJanela() {
  const estado = lerEstado(), area = screen.getPrimaryDisplay().workAreaSize;
  const opcoes = {
    width: Math.min(1440, area.width), height: Math.min(900, area.height), minWidth: 1000, minHeight: 640,
    title: 'ReqAW', icon: path.join(__dirname, 'icone.ico'),
    frame: false, backgroundColor: '#0C0A08', show: false,
    webPreferences: {
      contextIsolation: true, nodeIntegration: false, spellcheck: true,
      backgroundThrottling: false,               // continua recebendo solicitações escondido na bandeja
      autoplayPolicy: 'no-user-gesture-required', // som da notificação
      preload: path.join(__dirname, 'preload.js')
    }
  };
  if (estado && cabeNaTela(estado)) Object.assign(opcoes, {x: estado.x, y: estado.y, width: estado.width, height: estado.height});
  janela = new BrowserWindow(opcoes);
  if (estado && estado.maximizada) janela.maximize();
  janela.loadFile(path.join(__dirname, 'app', 'index.html'));
  janela.once('ready-to-show', () => janela.show());

  const enviarEstado = () => janela && !janela.isDestroyed() && janela.webContents.send('janela:estado', {maximizada: janela.isMaximized()});
  janela.on('maximize', enviarEstado);
  janela.on('unmaximize', enviarEstado);
  janela.on('focus', () => { janela.flashFrame(false); janela.webContents.send('janela:foco', true); });
  janela.on('blur', () => janela.webContents.send('janela:foco', false));

  // nunca navega; links da web abrem no navegador
  janela.webContents.setWindowOpenHandler(({url}) => { if (/^https?:/i.test(url)) shell.openExternal(url); return {action: 'deny'}; });
  janela.webContents.on('will-navigate', (e, url) => { if (url.startsWith('file:')) return; e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); });
  // F5 recarrega; Ctrl+Shift+I abre as ferramentas de desenvolvedor (suporte)
  janela.webContents.on('before-input-event', (e, t) => {
    if (t.type !== 'keyDown') return;
    if (t.key === 'F5') { janela.webContents.reload(); e.preventDefault(); }
    else if (t.control && t.shift && t.key.toLowerCase() === 'i') { janela.webContents.toggleDevTools(); e.preventDefault(); }
  });

  // fechar = esconder na bandeja, para continuar recebendo solicitações
  janela.on('close', e => {
    salvarEstado();
    if (saindo) return;
    e.preventDefault();
    janela.hide();
    if (!avisouBandeja && bandeja) {
      avisouBandeja = true;
      bandeja.displayBalloon({title: 'O ReqAW continua aberto', content: 'Você seguirá recebendo as solicitações. Para sair, use o ícone da bandeja.', iconType: 'info'});
    }
  });
  janela.on('closed', () => { janela = null; });
}

function mostrarJanela() {
  if (!janela) return criarJanela();
  if (janela.isMinimized()) janela.restore();
  janela.show();
  janela.focus();
}

// ---------- ícone na bandeja ----------
function criarBandeja() {
  bandeja = new Tray(path.join(__dirname, 'icone-bandeja.png'));
  bandeja.setToolTip('ReqAW');
  bandeja.setContextMenu(Menu.buildFromTemplate([
    {label: 'Abrir o ReqAW', click: mostrarJanela},
    {type: 'separator'},
    {label: 'Sair', click: () => { saindo = true; app.quit(); }}
  ]));
  bandeja.on('click', mostrarJanela);
}

// ---------- notificação estilizada na área de trabalho ----------
// Janela transparente no canto inferior direito, com o mesmo feixe de luz do app.
// janela transparente alta o bastante para a luz + o cartão + os avisos de mensagem
const LARGURA_AVISO = 470, ALTURA_AVISO = 600;
function mostrarAviso(dados, canal) {
  canal = canal || 'aviso:mostrar';
  const area = screen.getPrimaryDisplay().workArea;
  const posicao = {x: area.x + area.width - LARGURA_AVISO - 8, y: area.y + area.height - ALTURA_AVISO - 8};
  const entregar = () => { janelaAviso.showInactive(); janelaAviso.webContents.send(canal, dados); };
  if (!janelaAviso || janelaAviso.isDestroyed()) {
    janelaAviso = new BrowserWindow(Object.assign({
      width: LARGURA_AVISO, height: ALTURA_AVISO, frame: false, transparent: true, resizable: false,
      movable: false, minimizable: false, maximizable: false, fullscreenable: false,
      alwaysOnTop: true, skipTaskbar: true, focusable: false, show: false, hasShadow: false,
      backgroundColor: '#00000000',
      webPreferences: {contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required', preload: path.join(__dirname, 'preload.js')}
    }, posicao));
    janelaAviso.setAlwaysOnTop(true, 'screen-saver');
    // as áreas vazias deixam o clique passar para o que está atrás
    janelaAviso.setIgnoreMouseEvents(true, {forward: true});
    janelaAviso.loadFile(path.join(__dirname, 'notificacao.html'));
    janelaAviso.webContents.once('did-finish-load', entregar);
    janelaAviso.on('closed', () => { janelaAviso = null; });
  } else {
    janelaAviso.setPosition(posicao.x, posicao.y);
    entregar();
  }
  if (janela && !janela.isDestroyed() && canal === 'aviso:mostrar') janela.flashFrame(true);
}

// ---------- mensagens da tela ----------
ipcMain.on('janela:minimizar', () => janela && janela.minimize());
ipcMain.on('janela:maximizar', () => { if (!janela) return; janela.isMaximized() ? janela.unmaximize() : janela.maximize(); });
ipcMain.on('janela:fechar', () => janela && janela.close());
ipcMain.handle('janela:estado', () => ({maximizada: !!(janela && janela.isMaximized()), focada: !!(janela && janela.isFocused())}));
ipcMain.on('aviso:pc', (e, dados) => mostrarAviso(dados));
ipcMain.on('chat:pc', (e, dados) => mostrarAviso(dados, 'chat:mostrar'));
ipcMain.on('aviso:mouse', (e, sobre) => { if (janelaAviso && !janelaAviso.isDestroyed()) janelaAviso.setIgnoreMouseEvents(!sobre, {forward: true}); });
ipcMain.on('aviso:abrir-conversa', (e, id) => {
  mostrarJanela();
  if (janela) janela.webContents.send('abrir-conversa', id);
});
ipcMain.on('aviso:fechar', () => { if (janelaAviso && !janelaAviso.isDestroyed()) janelaAviso.hide(); });
ipcMain.on('aviso:abrir', (e, id) => {
  if (janelaAviso && !janelaAviso.isDestroyed()) janelaAviso.hide();
  mostrarJanela();
  if (janela) janela.webContents.send('abrir-solicitacao', id);
});
ipcMain.on('app:pendentes', (e, total) => { if (bandeja) bandeja.setToolTip(total ? 'ReqAW — ' + total + ' pendente(s)' : 'ReqAW'); });

app.on('second-instance', mostrarJanela);
app.on('before-quit', () => { saindo = true; });
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  criarBandeja();
  criarJanela();
});
// com todas as janelas fechadas o ReqAW segue na bandeja
app.on('window-all-closed', () => {});
