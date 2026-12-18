/* ReqAW — cena animada da tela de login (canvas).
   No login, focar(cor) traz a luz do setor da conta para o centro: ela vira a
   estrela maior, a estrela limão se apaga, ondas e clarão na cor do setor.
   As luzes dos setores orbitam a estrela do ReqAW. De tempos em tempos uma delas
   "envia uma solicitação": um cometa na cor do setor viaja até a estrela, que
   pulsa naquela cor e solta uma onda. É a ideia do sistema em 6 segundos. */
(function () {
  var R = window.ReqAW = window.ReqAW || {};
  var ESTRELA = new Path2D('M12 2c.6 5.4 4.6 9.4 10 10-5.4.6-9.4 4.6-10 10-.6-5.4-4.6-9.4-10-10 5.4-.6 9.4-4.6 10-10z');

  R.CenaLogin = {
    // desenha no canvas até ele sair da página; devolve {parar, focar}
    iniciar: function (tela, setores) {
      var ctx = tela.getContext('2d'), largura = 0, altura = 0, escala = 1, ativo = true;
      var inicio = performance.now(), ultimoEnvio = inicio + 900;
      var cometas = [], ondas = [], pulso = null, foco = null;

      // um ponto de luz por setor, cada um na sua órbita e velocidade
      var pontos = setores.map(function (s, i) {
        var luz = R.luzDoSetor ? R.luzDoSetor(s.cor) : ['196, 246, 128', '#FBFFE9'];
        return {cor: s.cor, rgb: luz[0], miolo: luz[1], orbita: i % 3, angulo: i * 1.07 + (i % 2) * 2.2,
                velocidade: (0.16 + (i % 3) * 0.05) * (i % 2 ? -1 : 1), brilho: 0};
      });

      function medir() {
        escala = window.devicePixelRatio || 1;
        largura = tela.clientWidth; altura = tela.clientHeight;
        tela.width = largura * escala; tela.height = altura * escala;
        ctx.setTransform(escala, 0, 0, escala, 0, 0);
      }
      medir();
      window.addEventListener('resize', medir);

      function raios() {
        var base = Math.min(largura, altura * 1.4);
        return [base * 0.20, base * 0.31, base * 0.42];
      }
      function posicao(p, t) {
        var r = raios()[p.orbita], a = p.angulo + t * p.velocidade;
        return {x: largura / 2 + Math.cos(a) * r, y: altura * 0.44 + Math.sin(a) * r * 0.58};
      }
      function brilhoRedondo(x, y, raio, rgb, alfa) {
        var g = ctx.createRadialGradient(x, y, 0, x, y, raio);
        g.addColorStop(0, 'rgba(' + rgb + ',' + alfa + ')');
        g.addColorStop(1, 'rgba(' + rgb + ',0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, raio, 0, 6.283); ctx.fill();
      }

      function quadro(agora) {
        if (!ativo) return;
        if (!tela.isConnected) { parar(); return; }
        var t = (agora - inicio) / 1000, cx = largura / 2, cy = altura * 0.44;
        ctx.clearRect(0, 0, largura, altura);

        // órbitas tracejadas
        ctx.save(); ctx.setLineDash([2, 7]); ctx.lineWidth = 1;
        raios().forEach(function (r, i) {
          ctx.strokeStyle = 'rgba(255,255,255,' + (0.10 - i * 0.02) + ')';
          ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.58, 0, 0, 6.283); ctx.stroke();
        });
        ctx.restore();

        // envia um cometa a cada ~2,4 s, de um setor sorteado
        if (!foco && agora - ultimoEnvio > 2400) {
          ultimoEnvio = agora;
          var p = pontos[Math.floor(Math.random() * pontos.length)];
          p.brilho = 1;
          cometas.push({ponto: p, inicio: agora, rastro: []});
        }

        // pontos dos setores
        var kf = foco ? Math.min(1, (agora - foco.inicio) / 900) : 0;
        var ef = kf < .5 ? 4 * kf * kf * kf : 1 - Math.pow(-2 * kf + 2, 3) / 2;
        pontos.forEach(function (p) {
          var pos = posicao(p, t);
          if (foco) {
            if (p === foco.ponto) return;                    // o escolhido é desenhado como estrela abaixo
            ctx.globalAlpha = 1 - ef;                         // os outros se apagam, puxados para o centro
            pos = {x: pos.x + (cx - pos.x) * ef * 0.35, y: pos.y + (cy - pos.y) * ef * 0.35};
          }
          p.brilho = Math.max(0, p.brilho - 0.02);
          brilhoRedondo(pos.x, pos.y, 22 + p.brilho * 26, p.rgb, 0.35 + p.brilho * 0.4);
          ctx.fillStyle = p.miolo; ctx.beginPath(); ctx.arc(pos.x, pos.y, 3.2 + p.brilho * 1.5, 0, 6.283); ctx.fill();
          ctx.globalAlpha = 1;
        });

        // cometas viajando até a estrela (curva suave)
        cometas = cometas.filter(function (c) {
          var k = Math.min(1, (agora - c.inicio) / 1000), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
          var de = posicao(c.ponto, (c.inicio - inicio) / 1000);
          var meioX = (de.x + cx) / 2 + (de.y - cy) * 0.35, meioY = (de.y + cy) / 2 - (de.x - cx) * 0.35;
          var x = (1 - e) * (1 - e) * de.x + 2 * (1 - e) * e * meioX + e * e * cx;
          var y = (1 - e) * (1 - e) * de.y + 2 * (1 - e) * e * meioY + e * e * cy;
          c.rastro.push({x: x, y: y}); if (c.rastro.length > 18) c.rastro.shift();
          for (var i = 1; i < c.rastro.length; i++) {
            ctx.strokeStyle = 'rgba(' + c.ponto.rgb + ',' + (i / c.rastro.length * 0.8).toFixed(3) + ')';
            ctx.lineWidth = i / c.rastro.length * 3; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(c.rastro[i - 1].x, c.rastro[i - 1].y); ctx.lineTo(c.rastro[i].x, c.rastro[i].y); ctx.stroke();
          }
          brilhoRedondo(x, y, 14, c.ponto.rgb, 0.9);
          if (k >= 1) { ondas.push({rgb: c.ponto.rgb, inicio: agora}); pulso = {rgb: c.ponto.rgb, inicio: agora}; return false; }
          return true;
        });

        // ondas que saem da estrela
        ondas = ondas.filter(function (o) {
          var k = (agora - o.inicio) / 1400; if (foco || k < 0) return true; if (k >= 1) return false;
          var r = 30 + (1 - Math.pow(1 - k, 3)) * 170;
          ctx.strokeStyle = 'rgba(' + o.rgb + ',' + (0.55 * (1 - k)).toFixed(3) + ')'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.58, 0, 0, 6.283); ctx.stroke();
          return true;
        });

        if (foco) { desenharFoco(agora, cx, cy, ef); requestAnimationFrame(quadro); return; }
        // a estrela no centro: limão, ganhando a cor de quem acabou de chegar
        var corEstrela = '196, 246, 128', forca = 0;
        if (pulso) { forca = Math.max(0, 1 - (agora - pulso.inicio) / 1100); if (forca > 0) corEstrela = pulso.rgb; }
        var respira = 0.5 + Math.sin(t * 1.6) * 0.08;
        brilhoRedondo(cx, cy, 90 + forca * 60, corEstrela, respira * 0.55 + forca * 0.35);
        var tamanho = 46 + forca * 8;
        ctx.save(); ctx.translate(cx - tamanho / 2, cy - tamanho / 2); ctx.scale(tamanho / 24, tamanho / 24);
        ctx.shadowColor = 'rgba(' + corEstrela + ',.9)'; ctx.shadowBlur = 18 + forca * 20;
        ctx.fillStyle = forca > 0.05 ? 'rgb(' + corEstrela + ')' : '#C4F680'; ctx.fill(ESTRELA);
        ctx.restore();

        requestAnimationFrame(quadro);
      }
      requestAnimationFrame(quadro);

      function estrela(x, y, tamanho, rgb, sombra, alfa) {
        ctx.save(); ctx.globalAlpha = alfa; ctx.translate(x - tamanho / 2, y - tamanho / 2); ctx.scale(tamanho / 24, tamanho / 24);
        ctx.shadowColor = 'rgba(' + rgb + ',.95)'; ctx.shadowBlur = sombra; ctx.fillStyle = 'rgb(' + rgb + ')'; ctx.fill(ESTRELA);
        ctx.restore();
      }
      // animação do login: 0–0,9 s a luz vem ao centro crescendo; 0,9 s impacto;
      // depois a estrela pulsa e a luz inunda o palco
      function desenharFoco(agora, cx, cy, ef) {
        var p = foco.ponto, d = (agora - foco.inicio) / 1000;
        if (ef < 1) estrela(cx, cy, 46 * (1 - ef), '196, 246, 128', 18, 1 - ef);   // a limão encolhe e some
        var x = foco.de.x + (cx - foco.de.x) * ef, y = foco.de.y + (cy - foco.de.y) * ef;
        foco.rastro.push({x: x, y: y}); if (foco.rastro.length > 16) foco.rastro.shift();
        var someRastro = 1 - Math.min(1, Math.max(0, d - 0.9) * 3);
        for (var i = 1; i < foco.rastro.length; i++) {
          ctx.strokeStyle = 'rgba(' + p.rgb + ',' + (i / foco.rastro.length * 0.8 * someRastro).toFixed(3) + ')';
          ctx.lineWidth = i / foco.rastro.length * 5; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(foco.rastro[i - 1].x, foco.rastro[i - 1].y); ctx.lineTo(foco.rastro[i].x, foco.rastro[i].y); ctx.stroke();
        }
        var tamanho = 10 + ef * 66;
        if (d > 0.9) {
          if (!foco.impacto) { foco.impacto = true; [0, 140, 300].forEach(function (atraso) { ondas.push({rgb: p.rgb, inicio: agora + atraso}); }); }
          var k = d - 0.9, cresce = Math.max(0, k - 0.45);
          tamanho = 76 + Math.sin(Math.min(k / 0.25, 1) * Math.PI) * 14 + cresce * cresce * 2400;
          brilhoRedondo(cx, cy, 120 + k * 900, p.rgb, Math.min(0.85, k * 0.9));   // a luz inunda o palco
        }
        brilhoRedondo(x, y, 60 + tamanho, p.rgb, 0.35 + ef * 0.3);
        estrela(x, y, tamanho, p.rgb, 20 + ef * 30, 1);
        ondas = ondas.filter(function (o) {
          var kk = (agora - o.inicio) / 1400; if (kk < 0) return true; if (kk >= 1) return false;
          var r = 40 + (1 - Math.pow(1 - kk, 3)) * 320;
          ctx.strokeStyle = 'rgba(' + o.rgb + ',' + (0.7 * (1 - kk)).toFixed(3) + ')'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.58, 0, 0, 6.283); ctx.stroke();
          return true;
        });
      }

      function parar() { ativo = false; window.removeEventListener('resize', medir); }
      return {
        parar: parar,
        // traz a luz do setor (pelo nome da cor) para o centro
        focar: function (cor) {
          var ponto = pontos.filter(function (p) { return p.cor === cor; })[0] || pontos[0];
          var agora = performance.now();
          foco = {ponto: ponto, inicio: agora, de: posicao(ponto, (agora - inicio) / 1000), rastro: []};
          ondas = []; cometas = [];
        }
      };
    }
  };
})();
