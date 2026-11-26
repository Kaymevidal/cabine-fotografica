/* ===========================================================================
   Efeitos natalinos — tudo desenhado em canvas, nada de imagem externa.
   Cada efeito tem: filtro de cor (CSS filter) + uma camada desenhada por cima.
   As funções recebem (ctx, l, a, t): contexto, largura, altura e tempo em ms.
   =========================================================================== */
(() => {
  'use strict';

  const VERMELHO = '#d7263d';
  const DOURADO = '#e8c66a';
  const VERDE = '#1f6f4a';
  const CREME = '#fff7e8';

  /** número pseudoaleatório estável para a semente dada */
  function aleatorio(semente) {
    const x = Math.sin(semente * 127.1) * 43758.5453;
    return x - Math.floor(x);
  }

  function fonte(ctx, tamanho, peso = '800') {
    ctx.font = `${peso} ${tamanho}px "Segoe UI", Inter, system-ui, sans-serif`;
  }

  /** moldura simples com espessura proporcional */
  function moldura(ctx, l, a, espessura, cor) {
    ctx.save();
    ctx.strokeStyle = cor;
    ctx.lineWidth = espessura;
    ctx.strokeRect(espessura / 2, espessura / 2, l - espessura, a - espessura);
    ctx.restore();
  }

  function vinheta(ctx, l, a, forca = 0.55) {
    const g = ctx.createRadialGradient(l / 2, a / 2, Math.min(l, a) * 0.32, l / 2, a / 2, Math.max(l, a) * 0.78);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${forca})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, l, a);
  }

  function neve(ctx, l, a, t, quantidade = 90) {
    ctx.save();
    for (let i = 0; i < quantidade; i += 1) {
      const semeX = aleatorio(i * 2 + 311);
      const semeY = aleatorio(i * 3 + 977);
      const velocidade = 0.03 + aleatorio(i + 50) * 0.05;
      const x = ((semeX * l) + Math.sin((t / 1100) + i) * l * 0.03 + l) % l;
      const y = (((t * velocidade) / 10) + semeY * a) % (a + 20);
      const r = 1.5 + aleatorio(i + 99) * (Math.min(l, a) / 260);
      ctx.globalAlpha = 0.35 + aleatorio(i + 7) * 0.5;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function bokeh(ctx, l, a, t) {
    const cores = [VERMELHO, DOURADO, VERDE, '#4aa3df', CREME];
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 26; i += 1) {
      const x = aleatorio(i + 3) * l;
      const y = aleatorio(i + 31) * a;
      const r = (Math.min(l, a) / 14) * (0.4 + aleatorio(i + 61) * 0.9);
      const pulso = 0.45 + 0.35 * Math.sin(t / 620 + i);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, cores[i % cores.length]);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = pulso * 0.6;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** fita de pisca-pisca ao longo das bordas */
  function piscaPisca(ctx, l, a, t) {
    const cores = [VERMELHO, DOURADO, VERDE, CREME];
    const passo = Math.max(l, a) / 22;
    const raio = Math.min(l, a) / 95;
    const pontos = [];

    for (let x = passo / 2; x < l; x += passo) { pontos.push([x, raio * 2.6]); pontos.push([x, a - raio * 2.6]); }
    for (let y = passo; y < a - passo / 2; y += passo) { pontos.push([raio * 2.6, y]); pontos.push([l - raio * 2.6, y]); }

    ctx.save();
    pontos.forEach(([x, y], i) => {
      const brilho = 0.35 + 0.65 * Math.abs(Math.sin(t / 420 + i * 0.7));
      ctx.globalAlpha = brilho;
      ctx.fillStyle = cores[i % cores.length];
      ctx.shadowColor = cores[i % cores.length];
      ctx.shadowBlur = raio * 5;
      ctx.beginPath();
      ctx.arc(x, y, raio, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function assinatura(ctx, l, a, texto, cor = CREME, margem = 0) {
    const tamanho = Math.max(16, Math.round(Math.min(l, a) / 24));
    ctx.save();
    fonte(ctx, tamanho, '700');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = tamanho / 2;
    ctx.fillStyle = cor;
    ctx.fillText(texto, l / 2, a - tamanho * 0.9 - margem);
    ctx.restore();
  }

  function estrela(ctx, x, y, r, cor, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = cor;
    ctx.shadowColor = cor;
    ctx.shadowBlur = r * 2.4;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const raio = i % 2 === 0 ? r : r / 2.5;
      const angulo = (Math.PI / 5) * i - Math.PI / 2;
      const px = x + Math.cos(angulo) * raio;
      const py = y + Math.sin(angulo) * raio;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------- catálogo
  const EFEITOS = [
    {
      id: 'classico',
      nome: 'Clássico',
      icone: '\u{1F384}',
      filtro: 'saturate(1.12) contrast(1.06)',
      desenhar(ctx, l, a) {
        const e = Math.max(10, Math.min(l, a) / 36);
        vinheta(ctx, l, a, 0.4);
        moldura(ctx, l, a, e, VERMELHO);
        ctx.save();
        ctx.translate(e, e);
        moldura(ctx, l - e * 2, a - e * 2, e / 3, DOURADO);
        ctx.restore();
        assinatura(ctx, l, a, 'Feliz Natal', DOURADO, e * 1.9);
      },
    },
    {
      id: 'nevasca',
      nome: 'Nevasca',
      icone: '❄️',
      filtro: 'saturate(0.92) brightness(1.06) contrast(1.04) hue-rotate(-8deg)',
      desenhar(ctx, l, a, t) {
        neve(ctx, l, a, t, 130);
        const g = ctx.createLinearGradient(0, 0, 0, a);
        g.addColorStop(0, 'rgba(180, 214, 255, 0.22)');
        g.addColorStop(1, 'rgba(255,255,255,0.05)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, l, a);
        vinheta(ctx, l, a, 0.35);
      },
    },
    {
      id: 'luzes',
      nome: 'Luzes',
      icone: '\u{1F387}',
      filtro: 'saturate(1.2) contrast(1.08) brightness(1.02)',
      desenhar(ctx, l, a, t) {
        bokeh(ctx, l, a, t);
        vinheta(ctx, l, a, 0.5);
      },
    },
    {
      id: 'guirlanda',
      nome: 'Pisca-pisca',
      icone: '\u{1F38B}',
      filtro: 'saturate(1.1) contrast(1.05)',
      desenhar(ctx, l, a, t) {
        vinheta(ctx, l, a, 0.42);
        const e = Math.max(8, Math.min(l, a) / 48);
        moldura(ctx, l, a, e, 'rgba(10, 18, 30, 0.85)');
        piscaPisca(ctx, l, a, t);
      },
    },
    {
      id: 'estrelado',
      nome: 'Estrelado',
      icone: '⭐',
      filtro: 'saturate(1.05) contrast(1.1) brightness(0.98)',
      desenhar(ctx, l, a, t) {
        const g = ctx.createLinearGradient(0, 0, 0, a);
        g.addColorStop(0, 'rgba(12, 22, 48, 0.55)');
        g.addColorStop(0.6, 'rgba(12, 22, 48, 0.05)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, l, a);
        for (let i = 0; i < 22; i += 1) {
          const x = aleatorio(i + 11) * l;
          const y = aleatorio(i + 71) * a * 0.75;
          const r = (Math.min(l, a) / 90) * (0.6 + aleatorio(i + 5));
          const brilho = 0.4 + 0.6 * Math.abs(Math.sin(t / 700 + i));
          estrela(ctx, x, y, r, i % 3 === 0 ? CREME : DOURADO, brilho);
        }
        vinheta(ctx, l, a, 0.45);
      },
    },
    {
      id: 'presente',
      nome: 'Presente',
      icone: '\u{1F381}',
      filtro: 'saturate(1.15) contrast(1.05)',
      desenhar(ctx, l, a) {
        const fita = Math.max(14, Math.min(l, a) / 16);
        ctx.save();
        const gv = ctx.createLinearGradient(0, 0, 0, a);
        gv.addColorStop(0, 'rgba(215, 38, 61, 0.9)');
        gv.addColorStop(1, 'rgba(143, 29, 43, 0.9)');
        ctx.fillStyle = gv;
        ctx.fillRect(l / 2 - fita / 2, 0, fita, a);                  // fita vertical
        ctx.fillRect(0, a * 0.18 - fita / 2, l, fita);               // fita horizontal
        ctx.strokeStyle = DOURADO;
        ctx.lineWidth = Math.max(2, fita / 10);
        ctx.strokeRect(l / 2 - fita / 2, 0, fita, a);
        ctx.strokeRect(0, a * 0.18 - fita / 2, l, fita);
        ctx.restore();
        // laço
        const r = fita * 1.5;
        ctx.save();
        ctx.fillStyle = DOURADO;
        ctx.beginPath();
        ctx.ellipse(l / 2 - r, a * 0.18 - r * 0.5, r, r * 0.6, -0.5, 0, Math.PI * 2);
        ctx.ellipse(l / 2 + r, a * 0.18 - r * 0.5, r, r * 0.6, 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        vinheta(ctx, l, a, 0.42);
        assinatura(ctx, l, a, 'Natal no Jess Burger', CREME, Math.min(l, a) / 40);
      },
    },
    {
      id: 'retro',
      nome: 'Retrô P&B',
      icone: '\u{1F3DE}️',
      filtro: 'grayscale(1) contrast(1.16) brightness(1.04)',
      desenhar(ctx, l, a) {
        const e = Math.max(10, Math.min(l, a) / 34);
        vinheta(ctx, l, a, 0.6);
        moldura(ctx, l, a, e, VERMELHO);
        assinatura(ctx, l, a, 'Natal no Jess Burger · 2026', CREME);
      },
    },
    {
      id: 'polaroid',
      nome: 'Polaroide',
      icone: '\u{1F4F8}',
      filtro: 'sepia(0.18) saturate(1.1) contrast(1.05)',
      desenhar(ctx, l, a) {
        const borda = Math.min(l, a) / 18;
        const rodape = borda * 3.2;
        ctx.save();
        ctx.strokeStyle = '#fdfaf3';
        ctx.lineWidth = borda * 2;
        ctx.strokeRect(0, 0, l, a);                       // bordas brancas
        ctx.fillStyle = '#fdfaf3';
        ctx.fillRect(0, a - rodape, l, rodape);           // rodapé da polaroide
        fonte(ctx, Math.max(14, rodape / 2.6), '700');
        ctx.fillStyle = '#2a2420';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Natal no Jess Burger — 2026', l / 2, a - rodape / 2);
        ctx.restore();
      },
    },
  ];

  // ------------------------------------------------------------- adesivos
  const ADESIVOS = [
    { id: 'gorro', rotulo: '\u{1F385}' },
    { id: 'rena', rotulo: '\u{1F98C}' },
    { id: 'arvore', rotulo: '\u{1F384}' },
    { id: 'floco', rotulo: '❄️' },
    { id: 'estrela', rotulo: '⭐' },
    { id: 'sino', rotulo: '\u{1F514}' },
    { id: 'presente', rotulo: '\u{1F381}' },
    { id: 'biscoito', rotulo: '\u{1F36C}' },
    { id: 'hohoho', rotulo: 'HO HO HO', texto: true },
    { id: 'feliznatal', rotulo: 'FELIZ NATAL', texto: true },
  ];

  function desenharAdesivo(ctx, adesivo, l, a) {
    const { rotulo, texto, x, y, escala, giro } = adesivo;
    const base = Math.min(l, a);
    ctx.save();
    ctx.translate(x * l, y * a);
    ctx.rotate(giro || 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (texto) {
      const tamanho = base * 0.11 * escala;
      fonte(ctx, tamanho, '900');
      ctx.lineWidth = tamanho / 7;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.strokeText(rotulo, 0, 0);
      ctx.fillStyle = DOURADO;
      ctx.fillText(rotulo, 0, 0);
    } else {
      const tamanho = base * 0.22 * escala;
      ctx.font = `${tamanho}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = tamanho / 8;
      ctx.fillText(rotulo, 0, 0);
    }
    ctx.restore();
  }

  window.Natal = { EFEITOS, ADESIVOS, desenharAdesivo };
})();
