/* Gera os ícones do ReqAW sem bibliotecas: icone.png (256), icone-bandeja.png (32)
   e icone.ico (PNG embutido em 256, 48, 32 e 16 — aceito do Windows Vista em diante).
   Desenho: quadrado arredondado preto-quente com a estrela de quatro pontas em limão
   e um brilho de luz descendo do topo. Uso: node gerar-icone.js */
const fs = require('fs'), zlib = require('zlib'), path = require('path');

// ---------- PNG mínimo ----------
const tabelaCrc = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(buf) { let c = 0xFFFFFFFF; for (const b of buf) c = tabelaCrc[(c ^ b) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function bloco(tipo, dados) {
  const tam = Buffer.alloc(4); tam.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo), dados]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tam, corpo, crc]);
}
function codificarPng(lado, rgba) {
  const cab = Buffer.alloc(13);
  cab.writeUInt32BE(lado, 0); cab.writeUInt32BE(lado, 4); cab[8] = 8; cab[9] = 6;
  const linhas = Buffer.alloc((lado * 4 + 1) * lado);
  for (let y = 0; y < lado; y++) { linhas[y * (lado * 4 + 1)] = 0; rgba.copy(linhas, y * (lado * 4 + 1) + 1, y * lado * 4, (y + 1) * lado * 4); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', cab), bloco('IDAT', zlib.deflateSync(linhas, {level: 9})), bloco('IEND', Buffer.alloc(0))]);
}

// ---------- desenho ----------
const FUNDO = [20, 17, 14], LIMAO = [184, 243, 107], NUCLEO = [251, 255, 233];
const mistura = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function amostra(u, v) { // u, v de 0 a 1; devolve [r,g,b,a]
  const raio = 0.22, m = 0.02; // cantos e margem
  const x = Math.min(Math.max(u, m + raio), 1 - m - raio), y = Math.min(Math.max(v, m + raio), 1 - m - raio);
  if (Math.hypot(u - x, v - y) > raio) return [0, 0, 0, 0];
  let cor = FUNDO.slice();
  // feixe de luz vertical descendo até a estrela
  const dx = Math.abs(u - 0.5);
  if (v < 0.5) cor = mistura(cor, LIMAO, Math.max(0, 1 - dx / 0.05) * (v / 0.5) * 0.55);
  // brilho em volta da estrela
  const d = Math.hypot(u - 0.5, v - 0.56);
  cor = mistura(cor, LIMAO, Math.max(0, 1 - d / 0.42) * 0.22);
  // estrela de quatro pontas (curva |x|^p + |y|^p <= r^p, p < 1 = lados côncavos)
  const sx = Math.abs(u - 0.5) / 0.3, sy = Math.abs(v - 0.56) / 0.3, p = 0.55;
  const s = Math.pow(sx, p) + Math.pow(sy, p);
  if (s <= 1) cor = mistura(LIMAO, NUCLEO, Math.max(0, 1 - s * 1.6));
  return [cor[0], cor[1], cor[2], 255];
}

function desenhar(lado) {
  const rgba = Buffer.alloc(lado * lado * 4), sub = 4;
  for (let y = 0; y < lado; y++) for (let x = 0; x < lado; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let j = 0; j < sub; j++) for (let i = 0; i < sub; i++) {
      const c = amostra((x + (i + 0.5) / sub) / lado, (y + (j + 0.5) / sub) / lado);
      r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3];
    }
    const o = (y * lado + x) * 4;
    rgba[o] = a ? r / a : 0; rgba[o + 1] = a ? g / a : 0; rgba[o + 2] = a ? b / a : 0; rgba[o + 3] = a / (sub * sub);
  }
  return codificarPng(lado, rgba);
}

// ---------- ICO com PNGs embutidos ----------
function codificarIco(pngs) {
  const cab = Buffer.alloc(6 + pngs.length * 16);
  cab.writeUInt16LE(0, 0); cab.writeUInt16LE(1, 2); cab.writeUInt16LE(pngs.length, 4);
  let deslocamento = cab.length;
  pngs.forEach(([lado, png], i) => {
    const o = 6 + i * 16;
    cab[o] = lado >= 256 ? 0 : lado; cab[o + 1] = lado >= 256 ? 0 : lado;
    cab.writeUInt16LE(1, o + 4); cab.writeUInt16LE(32, o + 6);
    cab.writeUInt32LE(png.length, o + 8); cab.writeUInt32LE(deslocamento, o + 12);
    deslocamento += png.length;
  });
  return Buffer.concat([cab].concat(pngs.map(p => p[1])));
}

const tamanhos = [256, 48, 32, 16].map(l => [l, desenhar(l)]);
fs.writeFileSync(path.join(__dirname, 'icone.png'), tamanhos[0][1]);
fs.writeFileSync(path.join(__dirname, 'icone-bandeja.png'), tamanhos[2][1]);
fs.writeFileSync(path.join(__dirname, 'icone.ico'), codificarIco(tamanhos));
console.log('Ícones gerados: icone.png, icone-bandeja.png, icone.ico');
