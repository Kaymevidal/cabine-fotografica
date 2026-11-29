/* ===========================================================================
   Efeitos natalinos.

   Dois tipos no mesmo catálogo:
   - os de quadro, desenhados por cima da imagem inteira (molduras, neve, luzes)
   - os de rosto, que seguem o rosto da pessoa pelo FaceMesh (gorro, barba,
     chifres, o urso). Esses trazem `rosto: true` e um `porRosto`, chamado uma
     vez para cada pessoa que aparecer na tela.

   Tudo é desenhado com caminhos no canvas: nenhum arquivo de imagem, nenhum
   personagem de marca. O urso é um bicho nosso, o Nino.
   =========================================================================== */
(() => {
  'use strict';

  const VERMELHO = '#c8102e';
  const VERMELHO_FUNDO = '#8d0a1f';
  const BRANCO = '#ffffff';
  const CREME = '#fff7e8';
  const TINTA = '#111111';
  const DOURADO = '#e8c66a';
  const VERDE = '#1f6f4a';
  const MARROM = '#7a4a24';
  const MARROM_CLARO = '#a9703c';

  function aleatorio(semente) {
    const x = Math.sin(semente * 127.1) * 43758.5453;
    return x - Math.floor(x);
  }

  function fonte(ctx, tamanho, peso = '800') {
    ctx.font = `${peso} ${tamanho}px "Archivo", "Segoe UI", system-ui, sans-serif`;
  }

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
      ctx.fillStyle = BRANCO;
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

  // a marcação da casa ocupa a base da foto; tudo escrito fica acima dela
  const ALTURA_MARCA = (l, a) => Math.max(26, Math.min(l, a) / 15);

  function assinatura(ctx, l, a, texto, cor = CREME, margem = 0) {
    const tamanho = Math.max(16, Math.round(Math.min(l, a) / 26));
    const folga = ALTURA_MARCA(l, a) * 1.15;
    ctx.save();
    fonte(ctx, tamanho, '700');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = tamanho / 2;
    ctx.fillStyle = cor;
    ctx.fillText(texto, l / 2, a - tamanho * 0.9 - margem - folga);
    ctx.restore();
  }

  /* =========================================================================
     Peças que seguem o rosto
     ========================================================================= */

  /** gorro de Papai Noel apoiado na testa, inclinando junto com a cabeça */
  function gorroNatal(ctx, m) {
    const largura = m.larguraRosto * 1.32;
    const aba = largura * 0.2;
    const altura = largura * 1.02;

    ctx.save();
    ctx.translate(m.topo.x, m.topo.y + aba * 0.18);
    ctx.rotate(m.giro);

    // o cone, caindo para um lado
    const pontaX = largura * 0.46;
    const pontaY = -altura;
    const g = ctx.createLinearGradient(-largura / 2, -altura, largura / 2, 0);
    g.addColorStop(0, VERMELHO);
    g.addColorStop(1, VERMELHO_FUNDO);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-largura / 2, 0);
    ctx.quadraticCurveTo(-largura * 0.34, -altura * 0.72, pontaX * 0.72, pontaY * 0.96);
    ctx.quadraticCurveTo(pontaX * 1.05, pontaY * 0.86, pontaX * 0.9, pontaY * 0.66);
    ctx.quadraticCurveTo(largura * 0.2, -altura * 0.32, largura / 2, 0);
    ctx.closePath();
    ctx.fill();

    // a aba de pelo
    ctx.fillStyle = BRANCO;
    ctx.beginPath();
    ctx.ellipse(0, 0, largura / 2, aba, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(17,17,17,0.07)';
    ctx.beginPath();
    ctx.ellipse(0, aba * 0.34, largura / 2.1, aba * 0.5, 0, 0, Math.PI);
    ctx.fill();

    // o pompom
    ctx.fillStyle = BRANCO;
    ctx.beginPath();
    ctx.arc(pontaX * 0.92, pontaY * 0.7, aba * 1.04, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** barba e bigode acompanhando o queixo */
  function barbaNatal(ctx, m) {
    const largura = m.larguraRosto * 1.12;
    const comprimento = m.alturaRosto * 0.92;

    ctx.save();
    ctx.translate(m.centro.x, m.centro.y + m.alturaRosto * 0.26);
    ctx.rotate(m.giro);

    ctx.fillStyle = BRANCO;
    ctx.beginPath();
    ctx.moveTo(-largura / 2, -m.alturaRosto * 0.1);
    ctx.quadraticCurveTo(-largura * 0.56, comprimento * 0.42, -largura * 0.26, comprimento * 0.72);
    ctx.quadraticCurveTo(-largura * 0.14, comprimento * 0.92, 0, comprimento * 0.78);
    ctx.quadraticCurveTo(largura * 0.14, comprimento * 0.92, largura * 0.26, comprimento * 0.72);
    ctx.quadraticCurveTo(largura * 0.56, comprimento * 0.42, largura / 2, -m.alturaRosto * 0.1);
    ctx.quadraticCurveTo(largura * 0.3, comprimento * 0.06, 0, comprimento * 0.02);
    ctx.quadraticCurveTo(-largura * 0.3, comprimento * 0.06, -largura / 2, -m.alturaRosto * 0.1);
    ctx.closePath();
    ctx.fill();

    // sombra interna, para não virar um borrão branco
    ctx.fillStyle = 'rgba(17,17,17,0.06)';
    ctx.beginPath();
    ctx.ellipse(0, comprimento * 0.46, largura * 0.3, comprimento * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // bigode, sobre o lábio
    const meioBoca = {
      x: (m.bocaEsq.x + m.bocaDir.x) / 2,
      y: (m.bocaEsq.y + m.bocaDir.y) / 2,
    };
    const larguraBigode = m.larguraRosto * 0.56;
    ctx.save();
    ctx.translate(meioBoca.x, meioBoca.y - m.alturaRosto * 0.07);
    ctx.rotate(m.giro);
    ctx.fillStyle = BRANCO;
    ctx.beginPath();
    ctx.moveTo(0, -larguraBigode * 0.1);
    ctx.quadraticCurveTo(-larguraBigode * 0.4, -larguraBigode * 0.34, -larguraBigode * 0.62, larguraBigode * 0.1);
    ctx.quadraticCurveTo(-larguraBigode * 0.4, larguraBigode * 0.3, 0, larguraBigode * 0.12);
    ctx.quadraticCurveTo(larguraBigode * 0.4, larguraBigode * 0.3, larguraBigode * 0.62, larguraBigode * 0.1);
    ctx.quadraticCurveTo(larguraBigode * 0.4, -larguraBigode * 0.34, 0, -larguraBigode * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /** chifres de rena saindo do alto da cabeça */
  function chifresRena(ctx, m) {
    const escala = m.larguraRosto * 0.5;

    function galho(sinal) {
      ctx.save();
      ctx.translate(m.topo.x + sinal * m.larguraRosto * 0.3, m.topo.y - m.alturaRosto * 0.02);
      ctx.rotate(m.giro + sinal * 0.26);
      ctx.strokeStyle = MARROM;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = escala * 0.17;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(sinal * escala * 0.3, -escala * 0.6, sinal * escala * 0.26, -escala * 1.25);
      ctx.stroke();
      ctx.lineWidth = escala * 0.12;
      ctx.beginPath();
      ctx.moveTo(sinal * escala * 0.14, -escala * 0.52);
      ctx.quadraticCurveTo(sinal * escala * 0.6, -escala * 0.66, sinal * escala * 0.72, -escala * 0.98);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sinal * escala * 0.23, -escala * 0.92);
      ctx.quadraticCurveTo(sinal * escala * 0.56, -escala * 1.1, sinal * escala * 0.52, -escala * 1.42);
      ctx.stroke();
      ctx.restore();
    }

    galho(-1);
    galho(1);

    // orelhas
    ctx.save();
    [-1, 1].forEach((sinal) => {
      ctx.save();
      ctx.translate(m.centro.x + sinal * m.larguraRosto * 0.56, m.centro.y - m.alturaRosto * 0.04);
      ctx.rotate(m.giro + sinal * 0.5);
      ctx.fillStyle = MARROM;
      ctx.beginPath();
      ctx.ellipse(0, 0, m.larguraRosto * 0.13, m.larguraRosto * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = MARROM_CLARO;
      ctx.beginPath();
      ctx.ellipse(0, 0, m.larguraRosto * 0.07, m.larguraRosto * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    ctx.restore();
  }

  /** nariz vermelho de rena */
  function narizRena(ctx, m) {
    const r = m.larguraRosto * 0.1;
    const g = ctx.createRadialGradient(
      m.nariz.x - r * 0.3, m.nariz.y - r * 0.3, r * 0.1,
      m.nariz.x, m.nariz.y, r
    );
    g.addColorStop(0, '#ff6b6b');
    g.addColorStop(1, VERMELHO);
    ctx.save();
    ctx.shadowColor = 'rgba(200,16,46,0.55)';
    ctx.shadowBlur = r * 1.6;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(m.nariz.x, m.nariz.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** óculos de neve, com vidro espelhado */
  function oculosNeve(ctx, m) {
    const largura = m.larguraRosto * 1.08;
    const altura = largura * 0.3;
    const meio = {
      x: (m.olhoEsq.x + m.olhoDir.x) / 2,
      y: (m.olhoEsq.y + m.olhoDir.y) / 2,
    };
    ctx.save();
    ctx.translate(meio.x, meio.y);
    ctx.rotate(m.giro);

    ctx.strokeStyle = TINTA;
    ctx.lineWidth = altura * 0.3;
    ctx.beginPath();
    ctx.moveTo(-largura * 0.62, 0);
    ctx.lineTo(largura * 0.62, 0);
    ctx.stroke();

    const g = ctx.createLinearGradient(-largura / 2, -altura, largura / 2, altura);
    g.addColorStop(0, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.5, 'rgba(120,190,230,0.85)');
    g.addColorStop(1, 'rgba(200,16,46,0.75)');
    ctx.fillStyle = g;
    ctx.strokeStyle = TINTA;
    ctx.lineWidth = altura * 0.16;
    ctx.beginPath();
    ctx.ellipse(0, 0, largura * 0.56, altura, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /* -------------------------------------------------------------------------
     Nino, o urso polar — personagem nosso, desenhado do zero.
     Ele encosta do lado da pessoa e passa os braços na frente do grupo.
     ------------------------------------------------------------------------- */

  function listrasDaCasa(ctx, x, y, largura, altura, passo) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, largura, altura);
    ctx.clip();
    ctx.fillStyle = BRANCO;
    ctx.fillRect(x, y, largura, altura);
    ctx.fillStyle = TINTA;
    for (let i = -altura; i < largura + altura; i += passo * 2) {
      ctx.beginPath();
      ctx.moveTo(x + i, y + altura);
      ctx.lineTo(x + i + passo, y + altura);
      ctx.lineTo(x + i + passo + altura, y);
      ctx.lineTo(x + i + altura, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function cabecaDoNino(ctx, cx, cy, raio, giro) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(giro * 0.5);

    // orelhas
    [-1, 1].forEach((sinal) => {
      ctx.fillStyle = '#f2e6d2';
      ctx.beginPath();
      ctx.arc(sinal * raio * 0.72, -raio * 0.72, raio * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e3c4b2';
      ctx.beginPath();
      ctx.arc(sinal * raio * 0.72, -raio * 0.72, raio * 0.16, 0, Math.PI * 2);
      ctx.fill();
    });

    // cabeça
    const g = ctx.createRadialGradient(-raio * 0.3, -raio * 0.35, raio * 0.2, 0, 0, raio * 1.15);
    g.addColorStop(0, '#fffdf7');
    g.addColorStop(1, '#eadfca');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, raio, 0, Math.PI * 2);
    ctx.fill();

    // focinho
    ctx.fillStyle = '#fdf6e8';
    ctx.beginPath();
    ctx.ellipse(0, raio * 0.36, raio * 0.52, raio * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // nariz e boca
    ctx.fillStyle = TINTA;
    ctx.beginPath();
    ctx.ellipse(0, raio * 0.18, raio * 0.17, raio * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = TINTA;
    ctx.lineWidth = raio * 0.06;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, raio * 0.3);
    ctx.lineTo(0, raio * 0.44);
    ctx.moveTo(0, raio * 0.44);
    ctx.quadraticCurveTo(-raio * 0.18, raio * 0.6, -raio * 0.3, raio * 0.44);
    ctx.moveTo(0, raio * 0.44);
    ctx.quadraticCurveTo(raio * 0.18, raio * 0.6, raio * 0.3, raio * 0.44);
    ctx.stroke();

    // olhos
    [-1, 1].forEach((sinal) => {
      ctx.fillStyle = TINTA;
      ctx.beginPath();
      ctx.arc(sinal * raio * 0.36, -raio * 0.16, raio * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = BRANCO;
      ctx.beginPath();
      ctx.arc(sinal * raio * 0.36 + raio * 0.04, -raio * 0.2, raio * 0.04, 0, Math.PI * 2);
      ctx.fill();
    });

    // cachecol nas listras da casa
    const cachecolL = raio * 1.52;
    const cachecolA = raio * 0.34;
    listrasDaCasa(ctx, -cachecolL / 2, raio * 0.82, cachecolL, cachecolA, raio * 0.18);
    ctx.strokeStyle = TINTA;
    ctx.lineWidth = raio * 0.05;
    ctx.strokeRect(-cachecolL / 2, raio * 0.82, cachecolL, cachecolA);

    // gorrinho de Natal, baixinho para caber no quadro
    ctx.save();
    ctx.translate(0, -raio * 0.86);
    ctx.fillStyle = VERMELHO;
    ctx.beginPath();
    ctx.moveTo(-raio * 0.74, 0);
    ctx.quadraticCurveTo(-raio * 0.3, -raio * 0.74, raio * 0.46, -raio * 0.52);
    ctx.quadraticCurveTo(raio * 0.26, -raio * 0.14, raio * 0.74, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = BRANCO;
    ctx.beginPath();
    ctx.ellipse(0, 0, raio * 0.78, raio * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(raio * 0.5, -raio * 0.54, raio * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  /** os braços do Nino cruzando a frente, como quem abraça o grupo */
  function bracosDoNino(ctx, l, a, grossura) {
    const y = a * 0.87;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // contorno escuro, para o braço não sumir em foto clara
    [['rgba(17,17,17,0.18)', grossura * 1.12], ['#f4ebd8', grossura]].forEach(([cor, peso]) => {
      ctx.strokeStyle = cor;
      ctx.lineWidth = peso;
      ctx.beginPath();
      ctx.moveTo(-peso * 0.4, y + peso * 1.5);
      ctx.quadraticCurveTo(l * 0.2, y + peso * 0.55, l * 0.44, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(l + peso * 0.4, y + peso * 1.5);
      ctx.quadraticCurveTo(l * 0.8, y + peso * 0.55, l * 0.56, y);
      ctx.stroke();
    });

    // as patinhas, na ponta de cada braço
    [l * 0.44, l * 0.56].forEach((x, i) => {
      const py = y;
      ctx.fillStyle = '#fdf6e8';
      ctx.strokeStyle = 'rgba(17,17,17,0.16)';
      ctx.lineWidth = grossura * 0.06;
      ctx.beginPath();
      ctx.ellipse(x, py, grossura * 0.72, grossura * 0.6, i ? -0.3 : 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e3c4b2';
      for (let d = -1; d <= 1; d += 1) {
        ctx.beginPath();
        ctx.arc(x + d * grossura * 0.32, py - grossura * 0.28, grossura * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.ellipse(x, py + grossura * 0.1, grossura * 0.24, grossura * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  /* =========================================================================
     Catálogo
     ========================================================================= */

  const EFEITOS = [
    {
      // o natural é natural de verdade: nenhum filtro, nenhum desenho.
      // A foto sai como a câmera viu.
      id: 'natural',
      nome: 'Natural',
      icone: '\u{25CB}',
      filtro: 'none',
      desenhar() {},
    },
    {
      id: 'papainoel',
      nome: 'Papai Noel',
      icone: '\u{1F385}',
      rosto: true,
      filtro: 'saturate(1.08) contrast(1.04)',
      desenhar() {},
      porRosto(ctx, m) {
        barbaNatal(ctx, m);
        gorroNatal(ctx, m);
      },
    },
    {
      id: 'gorro',
      nome: 'Só o gorro',
      icone: '\u{1F3C2}',
      rosto: true,
      filtro: 'saturate(1.08) contrast(1.04)',
      desenhar() {},
      porRosto(ctx, m) { gorroNatal(ctx, m); },
    },
    {
      id: 'rena',
      nome: 'Rena',
      icone: '\u{1F98C}',
      rosto: true,
      filtro: 'saturate(1.1) contrast(1.05)',
      desenhar() {},
      porRosto(ctx, m) {
        chifresRena(ctx, m);
        narizRena(ctx, m);
      },
    },
    {
      id: 'nino',
      nome: 'Abraço do Nino',
      icone: '\u{1F43B}‍❄️',
      rosto: true,
      filtro: 'saturate(1.08) contrast(1.04)',
      desenhar(ctx, l, a) {
        bracosDoNino(ctx, l, a, Math.min(l, a) * 0.085);
      },
      porRosto(ctx, m, t, indice, l, a) {
        if (indice > 0) return;                 // um Nino por foto
        const raio = m.larguraRosto * 0.56;
        const lado = m.centro.x > l / 2 ? -1 : 1;
        const x = Math.min(l - raio * 1.2, Math.max(raio * 1.2,
          m.centro.x + lado * m.larguraRosto * 1.12));
        const y = Math.max(raio * 1.5, m.centro.y - m.alturaRosto * 0.12);
        cabecaDoNino(ctx, x, y, raio, -lado * 0.12);
      },
    },
    {
      id: 'oculos',
      nome: 'Óculos de neve',
      icone: '\u{1F97D}',
      rosto: true,
      filtro: 'saturate(1.12) contrast(1.06)',
      desenhar(ctx, l, a, t) { neve(ctx, l, a, t, 70); },
      porRosto(ctx, m) { oculosNeve(ctx, m); },
    },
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
        moldura(ctx, l - e * 2, a - e * 2, e / 3, BRANCO);
        ctx.restore();
        assinatura(ctx, l, a, 'Feliz Natal', BRANCO, e * 1.9);
      },
    },
    {
      id: 'listras',
      nome: 'Listras da casa',
      icone: '▥',
      filtro: 'saturate(1.05) contrast(1.08)',
      desenhar(ctx, l, a) {
        const faixa = Math.min(l, a) / 14;
        listrasDaCasa(ctx, 0, 0, l, faixa, faixa * 0.8);
        listrasDaCasa(ctx, 0, a - faixa, l, faixa, faixa * 0.8);
        vinheta(ctx, l, a, 0.28);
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
          estrela(ctx, x, y, r, i % 3 === 0 ? BRANCO : DOURADO, brilho);
        }
        vinheta(ctx, l, a, 0.45);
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
        moldura(ctx, l, a, e, TINTA);
      },
    },
    {
      id: 'polaroid',
      nome: 'Polaroide',
      icone: '\u{1F4F8}',
      filtro: 'sepia(0.14) saturate(1.08) contrast(1.04)',
      desenhar(ctx, l, a) {
        const borda = Math.min(l, a) / 18;
        const rodape = borda * 3.2;
        ctx.save();
        ctx.strokeStyle = BRANCO;
        ctx.lineWidth = borda * 2;
        ctx.strokeRect(0, 0, l, a);
        ctx.fillStyle = BRANCO;
        ctx.fillRect(0, a - rodape, l, rodape);
        fonte(ctx, Math.max(14, rodape / 2.8), '700');
        ctx.fillStyle = TINTA;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Natal no Jess Burger — 2026', l / 2, a - rodape / 2);
        ctx.restore();
      },
    },
  ];

  const ADESIVOS = [
    { id: 'gorro', rotulo: '\u{1F385}' },
    { id: 'rena', rotulo: '\u{1F98C}' },
    { id: 'arvore', rotulo: '\u{1F384}' },
    { id: 'floco', rotulo: '❄️' },
    { id: 'estrela', rotulo: '⭐' },
    { id: 'sino', rotulo: '\u{1F514}' },
    { id: 'presente', rotulo: '\u{1F381}' },
    { id: 'hamburguer', rotulo: '\u{1F354}' },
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
      const tamanho = base * 0.1 * escala;
      fonte(ctx, tamanho, '900');
      ctx.lineWidth = tamanho / 6;
      ctx.strokeStyle = BRANCO;
      ctx.strokeText(rotulo, 0, 0);
      ctx.fillStyle = VERMELHO;
      ctx.fillText(rotulo, 0, 0);
    } else {
      const tamanho = base * 0.22 * escala;
      ctx.font = `${tamanho}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = tamanho / 8;
      ctx.fillText(rotulo, 0, 0);
    }
    ctx.restore();
  }

  /** a marcação da casa, gravada na foto que vai para o story */
  function marcaDaCasa(ctx, l, a, perfil) {
    const altura = Math.max(26, Math.min(l, a) / 15);
    const passo = altura * 0.5;
    listrasDaCasa(ctx, 0, a - altura, l, altura * 0.3, passo);

    ctx.save();
    ctx.fillStyle = 'rgba(17,17,17,0.82)';
    ctx.fillRect(0, a - altura * 0.7, l, altura * 0.7);
    fonte(ctx, altura * 0.36, '700');
    ctx.fillStyle = BRANCO;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(perfil, l / 2, a - altura * 0.33);
    ctx.restore();
  }

  window.Natal = { EFEITOS, ADESIVOS, desenharAdesivo, marcaDaCasa };
})();
