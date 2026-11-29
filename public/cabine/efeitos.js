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

  /* =========================================================================
     Ferramentas de desenho

     O que separa um adesivo de brincadeira de um enfeite que aguenta ser
     impresso: sombra de contato (a peça encosta no rosto), borda de pelo em
     vez de curva perfeita, volume em vez de cor chapada, e a peça virando
     junto com a cabeça. É só isso aqui embaixo.
     ========================================================================= */

  /* =========================================================================
     Movimento

     O enfeite colado na cabeça é o que denuncia adesivo. Peça de verdade tem
     massa: fica para trás quando a cabeça anda e passa um pouco do ponto
     quando ela para. Uma mola por peça resolve isso — guarda a posição que
     a peça "acha" que tem e corre atrás da real.
     ========================================================================= */

  const MOLAS = new Map();

  function mola(chave, alvoX, alvoY, rigidez = 0.13, atrito = 0.76) {
    let m = MOLAS.get(chave);
    if (!m) {
      m = { x: alvoX, y: alvoY, vx: 0, vy: 0 };
      MOLAS.set(chave, m);
      return m;
    }
    // longe demais quer dizer outra pessoa no mesmo índice: teleporta
    if (Math.hypot(alvoX - m.x, alvoY - m.y) > 400) {
      m.x = alvoX; m.y = alvoY; m.vx = 0; m.vy = 0;
      return m;
    }
    m.vx = (m.vx + (alvoX - m.x) * rigidez) * atrito;
    m.vy = (m.vy + (alvoY - m.y) * rigidez) * atrito;
    m.x += m.vx;
    m.y += m.vy;
    return m;
  }

  /** o atraso da peça, já convertido para o espaço girado da cabeça */
  function atrasoLocal(chave, m, pontoX, pontoY, forca = 1) {
    const seg = mola(chave, pontoX, pontoY);
    const dx = (pontoX - seg.x) * forca;
    const dy = (pontoY - seg.y) * forca;
    const cos = Math.cos(-m.giro);
    const sen = Math.sin(-m.giro);
    return {
      x: (dx * cos - dy * sen) / (m.encolhe || 1),
      y: dx * sen + dy * cos,
    };
  }

  /** passa uma curva macia por uma lista de pontos */
  function curvaSuave(ctx, pts, fechar = true) {
    if (pts.length < 3) return;
    const meio = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const inicio = fechar ? meio(pts[pts.length - 1], pts[0]) : pts[0];
    ctx.beginPath();
    ctx.moveTo(inicio.x, inicio.y);
    for (let i = 0; i < pts.length; i += 1) {
      const atual = pts[i];
      if (!fechar && i === pts.length - 1) { ctx.lineTo(atual.x, atual.y); break; }
      const prox = pts[(i + 1) % pts.length];
      const m = meio(atual, prox);
      ctx.quadraticCurveTo(atual.x, atual.y, m.x, m.y);
    }
    if (fechar) ctx.closePath();
  }

  /** desenha com sombra; só a sombra, sem mexer no resto do estado */
  function comSombra(ctx, { cor = 'rgba(12,8,6,0.34)', desfoque, dx = 0, dy = 0 }, desenho) {
    ctx.save();
    ctx.shadowColor = cor;
    ctx.shadowBlur = desfoque;
    ctx.shadowOffsetX = dx;
    ctx.shadowOffsetY = dy;
    desenho();
    ctx.restore();
  }

  /** borda de pelo: tufos sobrepostos no lugar de uma curva lisa */
  function pelo(ctx, pontos, raio, semente, cor = BRANCO, comBase = true) {
    // tufo por tufo, com tamanho e posição sorteados: alinhado demais vira
    // colar de pérola, que é o que denuncia desenho feito por fórmula
    const tufos = pontos.map((p, i) => ({
      x: p.x + (aleatorio(i * 3.1 + semente) - 0.5) * raio * 0.9,
      y: p.y + (aleatorio(i * 5.3 + semente + 40) - 0.5) * raio * 0.9,
      r: raio * (0.78 + aleatorio(i * 1.7 + semente) * 0.5),
    }));

    ctx.save();
    if (comBase) {
      ctx.fillStyle = 'rgba(206,198,188,0.9)';
      tufos.forEach((t) => {
        ctx.beginPath();
        ctx.arc(t.x, t.y + raio * 0.22, t.r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.fillStyle = cor;
    tufos.forEach((t) => {
      ctx.beginPath();
      ctx.arc(t.x, t.y - raio * 0.05, t.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  /** pontos ao longo de uma elipse, para passar pelo em cima */
  function aoLongoDaElipse(rx, ry, quantos, fase = 0) {
    const saida = [];
    for (let i = 0; i < quantos; i += 1) {
      const t = fase + (i / quantos) * Math.PI * 2;
      saida.push({ x: Math.cos(t) * rx, y: Math.sin(t) * ry });
    }
    return saida;
  }

  /* Põe o pincel na cabeça da pessoa.

     Leva a origem até a âncora, gira junto com a inclinação dos olhos e
     encolhe na horizontal quando a cabeça vira de lado. Sem esse encolher,
     o gorro fica de frente mesmo com a pessoa de perfil — é o detalhe que
     mais entrega efeito mal feito. */
  function naCabeca(ctx, m, ancora, desenho) {
    ctx.save();
    ctx.translate(ancora.x, ancora.y);
    ctx.rotate(m.giro);
    ctx.scale(m.encolhe ?? 1, 1);
    // virando, a peça escorrega um pouco para o lado de trás da cabeça
    ctx.translate(-(m.virada ?? 0) * m.larguraRosto * 0.1, 0);
    desenho();
    ctx.restore();
  }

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
     Efeitos de quadro com movimento
     ========================================================================= */

  /** fitas de confete caindo e girando, cada uma no seu tempo */
  function confete(ctx, l, a, t) {
    const cores = [VERMELHO, DOURADO, VERDE, '#f2f2f2', '#4aa3df'];
    const quantas = 46;
    const lado = Math.min(l, a);
    ctx.save();
    for (let i = 0; i < quantas; i += 1) {
      const semX = aleatorio(i * 7 + 13);
      const queda = 0.055 + aleatorio(i + 3) * 0.075;
      const larg = lado * (0.012 + aleatorio(i + 41) * 0.014);
      const comp = larg * (2.2 + aleatorio(i + 77) * 1.8);

      const x = (semX * l + Math.sin(t / 900 + i * 1.7) * l * 0.05 + l) % l;
      const y = ((t * queda) / 10 + semX * a * 1.7) % (a + comp * 2) - comp;

      // a fita gira em torno do próprio eixo: às vezes de perfil, some
      const giro = t / (380 + aleatorio(i + 5) * 340) + i;
      const perfil = Math.cos(giro);

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(t / 1600 + i) * 0.5);
      ctx.scale(1, Math.max(0.1, Math.abs(perfil)));
      ctx.globalAlpha = 0.55 + Math.abs(perfil) * 0.45;
      ctx.fillStyle = cores[i % cores.length];
      ctx.fillRect(-larg / 2, -comp / 2, larg, comp);
      ctx.restore();
    }
    ctx.restore();
  }

  /** cordão de luzes atravessando o alto, balançando devagar */
  function cordaoDeLuzes(ctx, l, a, t) {
    const cores = [VERMELHO, DOURADO, VERDE, '#4aa3df', '#f2f2f2'];
    const quantas = 9;
    const bulbo = Math.min(l, a) / 34;
    const balanco = Math.sin(t / 1400) * a * 0.012;
    const altura = a * 0.08 + balanco;
    const barriga = a * 0.075;

    const curva = (p) => ({
      x: p * l,
      y: altura + Math.sin(p * Math.PI) * barriga,
    });

    ctx.save();
    // o fio
    ctx.strokeStyle = 'rgba(28,24,20,0.72)';
    ctx.lineWidth = Math.max(1.6, bulbo * 0.14);
    ctx.beginPath();
    for (let i = 0; i <= 40; i += 1) {
      const p = curva(i / 40);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    // os bulbos, cada um piscando no seu ritmo
    for (let i = 0; i < quantas; i += 1) {
      const p = curva((i + 0.5) / quantas);
      const cor = cores[i % cores.length];
      const brilho = 0.45 + 0.55 * Math.abs(Math.sin(t / 620 + i * 0.9));

      ctx.save();
      ctx.translate(p.x, p.y + bulbo * 0.5);
      ctx.rotate(Math.sin(t / 1400 + i * 0.3) * 0.18);

      // o soquete
      ctx.fillStyle = '#2a2420';
      ctx.fillRect(-bulbo * 0.22, -bulbo * 0.5, bulbo * 0.44, bulbo * 0.55);

      // o halo
      const halo = ctx.createRadialGradient(0, bulbo * 0.5, 0, 0, bulbo * 0.5, bulbo * 2.6);
      halo.addColorStop(0, cor);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = brilho * 0.5;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, bulbo * 0.5, bulbo * 2.6, 0, Math.PI * 2);
      ctx.fill();

      // o vidro
      ctx.globalAlpha = 1;
      ctx.fillStyle = cor;
      ctx.beginPath();
      ctx.ellipse(0, bulbo * 0.62, bulbo * 0.42, bulbo * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = brilho;
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.ellipse(-bulbo * 0.14, bulbo * 0.46, bulbo * 0.14, bulbo * 0.2, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  /** nevasca com profundidade: três camadas em velocidades diferentes */
  function nevascaFunda(ctx, l, a, t) {
    const camadas = [
      { n: 60, vel: 0.030, r: 0.9, alpha: 0.4, desvio: 0.02 },
      { n: 42, vel: 0.055, r: 1.6, alpha: 0.65, desvio: 0.035 },
      { n: 20, vel: 0.095, r: 2.9, alpha: 0.9, desvio: 0.05 },
    ];
    const base = Math.min(l, a) / 300;
    ctx.save();
    camadas.forEach((c, k) => {
      ctx.fillStyle = BRANCO;
      for (let i = 0; i < c.n; i += 1) {
        const semente = i * 3 + k * 211 + 17;
        const semX = aleatorio(semente);
        const x = ((semX * l) + Math.sin(t / (1300 - k * 260) + i) * l * c.desvio + l) % l;
        const y = (((t * c.vel) / 10) + aleatorio(semente + 91) * a) % (a + 30) - 15;
        const r = c.r * base * (0.7 + aleatorio(semente + 7) * 0.7);
        ctx.globalAlpha = c.alpha * (0.6 + aleatorio(semente + 31) * 0.4);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.restore();
  }

  /** faíscas saindo do contorno do rosto, como quem acabou de acender */
  function faiscasNoRosto(ctx, m, t, indice) {
    const raio = m.larguraRosto * 0.78;
    const quantas = 16;
    ctx.save();
    ctx.translate(m.centro.x, m.centro.y + m.alturaRosto * 0.08);
    for (let i = 0; i < quantas; i += 1) {
      const semente = i * 5 + indice * 101 + 3;
      const ciclo = (t / (1500 + aleatorio(semente) * 900) + aleatorio(semente + 9)) % 1;
      const ang = aleatorio(semente + 2) * Math.PI * 2 + t / 7000;
      const dist = raio * (0.85 + ciclo * 0.55);
      const x = Math.cos(ang) * dist;
      const y = Math.sin(ang) * dist * 1.08;
      // nasce, brilha e apaga dentro do ciclo
      const vida = Math.sin(ciclo * Math.PI);
      if (vida <= 0.02) continue;
      const r = (m.larguraRosto / 26) * (0.5 + aleatorio(semente + 13) * 0.8) * vida;
      estrela(ctx, x, y, r, i % 3 === 0 ? BRANCO : DOURADO, vida * 0.95);
    }
    ctx.restore();
  }

  /* =========================================================================
     Peças que seguem o rosto
     ========================================================================= */

  /** gorro de Papai Noel apoiado na testa, inclinando junto com a cabeça */
  function gorroNatal(ctx, m, t = 0, indice = 0) {
    const largura = m.larguraRosto * 1.2;
    const aba = largura * 0.135;
    const altura = largura * 0.82;
    const ladoCaido = (m.virada ?? 0) >= 0 ? 1 : -1;   // cai para o lado de trás

    naCabeca(ctx, m, { x: m.topo.x, y: m.topo.y + aba * 0.4 }, () => {
      // a sombra do gorro na testa: é ela que faz a peça encostar na pessoa
      comSombra(ctx, { desfoque: largura * 0.1, dy: largura * 0.035 }, () => {
        ctx.fillStyle = 'rgba(0,0,0,0.001)';
        ctx.beginPath();
        ctx.ellipse(0, 0, largura / 2, aba, 0, 0, Math.PI * 2);
        ctx.fill();
      });

      // o cone, tombando para um lado
      const pontaX = largura * 0.6 * ladoCaido;
      const corpo = [
        { x: -largura * 0.5 * ladoCaido, y: 0 },
        { x: -largura * 0.37 * ladoCaido, y: -altura * 0.44 },
        { x: -largura * 0.1 * ladoCaido, y: -altura * 0.82 },
        { x: pontaX * 0.74, y: -altura * 0.98 },
        { x: pontaX * 0.96, y: -altura * 0.82 },
        { x: largura * 0.34 * ladoCaido, y: -altura * 0.4 },
        { x: largura * 0.5 * ladoCaido, y: 0 },
      ];

      const luz = ctx.createLinearGradient(
        -largura * 0.5 * ladoCaido, -altura * 0.3,
        largura * 0.5 * ladoCaido, altura * 0.1
      );
      luz.addColorStop(0, '#e2213f');
      luz.addColorStop(0.46, VERMELHO);
      luz.addColorStop(1, VERMELHO_FUNDO);

      comSombra(ctx, { desfoque: largura * 0.07, dy: largura * 0.02 }, () => {
        ctx.fillStyle = luz;
        curvaSuave(ctx, corpo, true);
        ctx.fill();
      });

      // a dobra interna do tecido, onde o cone tomba
      ctx.save();
      curvaSuave(ctx, corpo, true);
      ctx.clip();
      ctx.fillStyle = 'rgba(70,4,16,0.3)';
      ctx.beginPath();
      ctx.ellipse(
        largura * 0.46 * ladoCaido, -altura * 0.46,
        largura * 0.34, altura * 0.52,
        0.5 * ladoCaido, 0, Math.PI * 2
      );
      ctx.fill();
      // e o brilho no alto da curva
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.ellipse(
        -largura * 0.2 * ladoCaido, -altura * 0.44,
        largura * 0.12, altura * 0.3,
        0.3 * ladoCaido, 0, Math.PI * 2
      );
      ctx.fill();
      ctx.restore();

      // a aba de pelo
      const borda = aoLongoDaElipse(largura / 2, aba * 0.72, 34);
      comSombra(ctx, { desfoque: largura * 0.05, dy: largura * 0.018 }, () => {
        ctx.fillStyle = BRANCO;
        ctx.beginPath();
        ctx.ellipse(0, 0, largura / 2, aba, 0, 0, Math.PI * 2);
        ctx.fill();
      });
      pelo(ctx, borda, aba * 0.62, 11);
      // fiozinho de sombra no pé da aba, só para ela ter espessura
      ctx.fillStyle = 'rgba(126,118,110,0.16)';
      ctx.beginPath();
      ctx.ellipse(0, aba * 0.86, largura * 0.4, aba * 0.3, 0, 0, Math.PI);
      ctx.fill();

      // o pompom
      /* O pompom pendura na ponta: fica para trás quando a cabeça vira e
         balança sozinho quando ela para. O limite evita que ele descole do
         gorro num movimento brusco. */
      const atraso = atrasoLocal(`pompom${indice}`, m, m.topo.x, m.topo.y, 1.6);
      const limite = aba * 2.2;
      const balanco = Math.sin(t / 820 + indice) * aba * 0.1;
      const pomX = pontaX * 0.95
        + Math.max(-limite, Math.min(limite, atraso.x)) + balanco;
      const pomY = -altura * 0.74
        + Math.max(-limite * 0.6, Math.min(limite * 0.6, atraso.y))
        + Math.abs(balanco) * 0.35;
      const pomR = aba * 1.25;
      // o laço que prende o pompom à ponta, para o balanço ter de onde vir
      ctx.strokeStyle = VERMELHO_FUNDO;
      ctx.lineWidth = aba * 0.3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pontaX * 0.88, -altura * 0.86);
      ctx.quadraticCurveTo(
        (pontaX * 0.88 + pomX) / 2, (-altura * 0.86 + pomY) / 2 + aba * 0.3,
        pomX, pomY
      );
      ctx.stroke();

      comSombra(ctx, { desfoque: largura * 0.06, dy: largura * 0.022 }, () => {
        ctx.fillStyle = BRANCO;
        ctx.beginPath();
        ctx.arc(pomX, pomY, pomR, 0, Math.PI * 2);
        ctx.fill();
      });
      const tufos = aoLongoDaElipse(pomR * 0.8, pomR * 0.8, 17).map((p) => ({
        x: p.x + pomX, y: p.y + pomY,
      }));
      pelo(ctx, tufos, pomR * 0.42, 29);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(pomX - pomR * 0.26, pomY - pomR * 0.3, pomR * 0.4, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  /** barba e bigode acompanhando o queixo */
  function barbaNatal(ctx, m) {
    const largura = m.larguraRosto * 1.0;
    const comprimento = m.alturaRosto * 0.56;
    const A = m.alturaRosto;

    naCabeca(ctx, m, { x: m.centro.x, y: m.centro.y + A * 0.2 }, () => {
      /* O contorno sai de uma volta só: a metade de baixo desce do queixo,
         a de cima sobe até as costeletas e abre na frente da boca. Assim a
         mesma lista de pontos serve para o recorte e para o pelo. */
      const passos = 30;
      const contorno = [];

      for (let i = 0; i <= passos; i += 1) {
        const ang = Math.PI * (i / passos);
        contorno.push({
          x: -Math.cos(ang) * (largura / 2),
          y: Math.sin(ang) * comprimento * (0.84 + 0.16 * Math.cos(ang * 2)),
        });
      }
      for (let i = passos; i >= 0; i -= 1) {
        const ang = Math.PI * (i / passos);
        contorno.push({
          x: -Math.cos(ang) * (largura / 2),
          y: A * (0.17 - 0.34 * (Math.cos(ang) ** 2) ** 0.85),
        });
      }

      comSombra(ctx, { cor: 'rgba(12,8,6,0.2)', desfoque: A * 0.07, dy: A * 0.022 }, () => {
        ctx.fillStyle = BRANCO;
        curvaSuave(ctx, contorno, true);
        ctx.fill();
      });

      // volume: sombra funda no vinco do queixo e nas laterais
      ctx.save();
      curvaSuave(ctx, contorno, true);
      ctx.clip();

      const fundo = ctx.createRadialGradient(
        0, comprimento * 0.1, largura * 0.08,
        0, comprimento * 0.34, largura * 0.72
      );
      fundo.addColorStop(0, 'rgba(150,142,134,0.3)');
      fundo.addColorStop(0.55, 'rgba(185,178,170,0.14)');
      fundo.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = fundo;
      ctx.fillRect(-largura, -A, largura * 2, comprimento * 2);

      // duas sombras largas e macias no lugar de riscos: dá volume sem listrar
      [[-0.3, 0.42, 0.3], [0.32, 0.5, 0.26]].forEach(([fx, fy, forca], i) => {
        const mancha = ctx.createRadialGradient(
          largura * fx, comprimento * fy, 1,
          largura * fx, comprimento * fy, largura * (0.3 + i * 0.06)
        );
        mancha.addColorStop(0, `rgba(152,144,136,${forca * 0.5})`);
        mancha.addColorStop(1, 'rgba(152,144,136,0)');
        ctx.fillStyle = mancha;
        ctx.fillRect(-largura, -A, largura * 2, comprimento * 2);
      });
      ctx.restore();

      // a borda de pelo por cima do recorte
      pelo(ctx, contorno.slice(0, passos + 1), largura * 0.05, 17);
      pelo(ctx, contorno.slice(passos + 1), largura * 0.042, 71, BRANCO, false);
    });

    // o bigode, por cima do lábio
    const meioBoca = {
      x: (m.bocaEsq.x + m.bocaDir.x) / 2,
      y: (m.bocaEsq.y + m.bocaDir.y) / 2,
    };
    const lb = m.larguraRosto * 0.56;
    const sobBoca = {
      x: m.nariz.x + (meioBoca.x - m.nariz.x) * 0.5,
      y: m.nariz.y + (meioBoca.y - m.nariz.y) * 0.72,
    };

    naCabeca(ctx, m, sobBoca, () => {
      const asas = [
        { x: 0, y: -lb * 0.06 },
        { x: -lb * 0.22, y: -lb * 0.19 },
        { x: -lb * 0.48, y: -lb * 0.16 },
        { x: -lb * 0.66, y: lb * 0.05 },
        { x: -lb * 0.44, y: lb * 0.22 },
        { x: -lb * 0.16, y: lb * 0.17 },
        { x: 0, y: lb * 0.09 },
        { x: lb * 0.16, y: lb * 0.17 },
        { x: lb * 0.44, y: lb * 0.22 },
        { x: lb * 0.66, y: lb * 0.05 },
        { x: lb * 0.48, y: -lb * 0.16 },
        { x: lb * 0.22, y: -lb * 0.19 },
      ];

      comSombra(ctx, { cor: 'rgba(12,8,6,0.22)', desfoque: lb * 0.12, dy: lb * 0.04 }, () => {
        ctx.fillStyle = BRANCO;
        curvaSuave(ctx, asas, true);
        ctx.fill();
      });

      ctx.save();
      curvaSuave(ctx, asas, true);
      ctx.clip();
      ctx.fillStyle = 'rgba(158,150,142,0.22)';
      ctx.beginPath();
      ctx.ellipse(0, lb * 0.21, lb * 0.34, lb * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const borda = [];
      for (let i = 0; i < asas.length; i += 1) {
        const a1 = asas[i];
        const a2 = asas[(i + 1) % asas.length];
        borda.push(a1, { x: (a1.x + a2.x) / 2, y: (a1.y + a2.y) / 2 });
      }
      pelo(ctx, borda, lb * 0.046, 43);
    });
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
    const largura = m.larguraRosto * 1.04;
    const altura = largura * 0.33;
    const meio = {
      x: (m.olhoEsq.x + m.olhoDir.x) / 2,
      y: (m.olhoEsq.y + m.olhoDir.y) / 2,
    };

    naCabeca(ctx, m, meio, () => {
      const lx = largura * 0.44;
      const ly = altura * 0.46;
      const raio = altura * 0.42;

      // a tira, saindo por trás da cabeça
      ctx.fillStyle = '#17202b';
      ctx.fillRect(-largura * 0.74, -ly * 0.42, largura * 1.48, ly * 0.84);
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(-largura * 0.74, -ly * 0.08, largura * 1.48, ly * 0.16);

      // o corpo do óculos: retângulo de cantos bem redondos
      const corpo = new Path2D();
      corpo.roundRect(-lx, -ly, lx * 2, ly * 2, [raio, raio, raio * 1.5, raio * 1.5]);

      comSombra(ctx, { desfoque: altura * 0.4, dy: altura * 0.12 }, () => {
        ctx.fillStyle = '#1d2630';
        ctx.fill(corpo);
      });

      // a lente, um pouco menor que o corpo
      const vx = lx * 0.88;
      const vy = ly * 0.72;
      const lente = new Path2D();
      lente.roundRect(-vx, -vy, vx * 2, vy * 2, [raio * 0.9, raio * 0.9, raio * 1.3, raio * 1.3]);

      const vidro = ctx.createLinearGradient(-vx, -vy, vx, vy);
      vidro.addColorStop(0, '#d8f1ff');
      vidro.addColorStop(0.42, '#6fb6e0');
      vidro.addColorStop(0.78, '#3f6fa8');
      vidro.addColorStop(1, '#8e3450');
      ctx.fillStyle = vidro;
      ctx.fill(lente);

      // o reflexo em diagonal, que é o que faz parecer vidro
      ctx.save();
      ctx.clip(lente);
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.moveTo(-vx * 0.9, vy);
      ctx.lineTo(-vx * 0.1, -vy);
      ctx.lineTo(vx * 0.18, -vy);
      ctx.lineTo(-vx * 0.62, vy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.moveTo(vx * 0.1, vy);
      ctx.lineTo(vx * 0.5, -vy);
      ctx.lineTo(vx * 0.62, -vy);
      ctx.lineTo(vx * 0.22, vy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // o espelho do vidro contra a armação
      ctx.strokeStyle = 'rgba(12,16,22,0.5)';
      ctx.lineWidth = altura * 0.05;
      ctx.stroke(lente);
    });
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


  /* =========================================================================
     Marcas dos efeitos

     Emoji na barra entrega o sistema na hora: cada aparelho desenha de um
     jeito, a cor briga com a interface e o conjunto parece conversa de
     celular. Então cada efeito tem a sua marca, traço de 1.6 num quadro de
     24, herdando a cor de quem a contém.
     ========================================================================= */

  const MARCAS = {
    natural:   '<circle cx="12" cy="12" r="7.5"/>',
    papainoel: '<path d="M5.8 10.6c.5-5 3.9-7.6 8.6-7.1-.7 2.5-.4 5 1 7.1z"/><path d="M4.4 10.6h15.4"/><circle cx="15.8" cy="2.9" r="1.7"/><path d="M7.6 12.6c0 4.4 2 7.4 4.4 7.4s4.4-3 4.4-7.4"/><path d="M9.7 13.9c.7.8 1.5 1.2 2.3 1.2s1.6-.4 2.3-1.2"/>',
    gorro:     '<path d="M4.8 15c.6-7 5-10.7 11.2-10.1-.9 3.6-.5 7.1 1.2 10.1z"/><path d="M3.2 15h17.6"/><circle cx="18" cy="3.6" r="2.1"/>',
    rena:      '<path d="M9.1 12.8 7.5 4.3M8.6 9.2 5.2 7.3M8.1 6.3 5.6 4.5"/><path d="M14.9 12.8l1.6-8.5M15.4 9.2l3.4-1.9M15.9 6.3l2.5-1.8"/><path d="M8.7 13.4c.9 3.3 2 5 3.3 5s2.4-1.7 3.3-5"/><circle cx="12" cy="17" r="1.7"/>',
    nino:      '<circle cx="12" cy="13.4" r="5.6"/><circle cx="6.4" cy="7.4" r="2.5"/><circle cx="17.6" cy="7.4" r="2.5"/><circle cx="12" cy="14.2" r="1.3"/>',
    oculos:    '<rect x="3.6" y="8.4" width="16.8" height="7.6" rx="3.2"/><path d="M1.5 12.2h2.1M20.4 12.2h2.1"/>',
    confete:   '<path d="M5.4 3.6 7 7.4M11.4 3.2l.6 4M17.8 4.2l-1.4 3.6"/><path d="M4.2 11.4 6 15.6M12 11l.4 4.6M19.4 11.8 17.6 16"/><path d="M7.4 19.2l1-2.4M14.8 19.6l1.2-2.6"/>',
    faisca:    '<path d="m12 2.6 1.5 4.3 4.3 1.5-4.3 1.5L12 14.2l-1.5-4.3L6.2 8.4l4.3-1.5z"/><path d="m18.6 14.2.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/><path d="m5.4 13.4.6 1.7 1.7.6-1.7.6-.6 1.7-.6-1.7-1.7-.6 1.7-.6z"/>',
    classico:  '<rect x="3.8" y="3.8" width="16.4" height="16.4"/><rect x="7.2" y="7.2" width="9.6" height="9.6"/>',
    listras:   '<path d="M3.4 16.2 9.6 7.8M8.6 16.2l6.2-8.4M13.8 16.2 20 7.8"/>',
    nevasca:   '<path d="M12 3.4v17.2M4.6 7.8l14.8 8.4M19.4 7.8 4.6 16.2"/><path d="M9.4 5.2 12 7.4l2.6-2.2M9.4 18.8 12 16.6l2.6 2.2"/>',
    luzes:     '<path d="M2.6 6.4c3.2 3.4 6.4 5.1 9.4 5.1s6.2-1.7 9.4-5.1"/><path d="M6.6 9.4v2.6M12 11.5v2.8M17.4 9.4v2.6"/><circle cx="6.6" cy="14.2" r="2.2"/><circle cx="12" cy="16.4" r="2.2"/><circle cx="17.4" cy="14.2" r="2.2"/>',
    estrelado: '<path d="m12 3.6 2.5 5.9 6.4.5-4.9 4.2 1.5 6.2L12 17.1l-5.5 3.3 1.5-6.2-4.9-4.2 6.4-.5z"/>',
    retro:     '<circle cx="12" cy="12" r="8.4"/><path d="M12 3.6a8.4 8.4 0 0 1 0 16.8z" fill="currentColor" stroke="none"/>',
    polaroid:  '<rect x="3.8" y="3.4" width="16.4" height="17.2"/><path d="M3.8 16.2h16.4"/><circle cx="12" cy="10" r="3.2"/>',
  };

  /** devolve a marca pronta para a barra de efeitos */
  function marca(id) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"`
      + ` stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MARCAS[id] || MARCAS.natural}</svg>`;
  }

  const EFEITOS = [
    {
      // o natural é natural de verdade: nenhum filtro, nenhum desenho.
      // A foto sai como a câmera viu.
      id: 'natural',
      nome: 'Natural',
      filtro: 'none',
      desenhar() {},
    },
    {
      id: 'papainoel',
      nome: 'Papai Noel',
      rosto: true,
      filtro: 'saturate(1.08) contrast(1.04)',
      desenhar() {},
      porRosto(ctx, m, t, indice) {
        barbaNatal(ctx, m);
        gorroNatal(ctx, m, t, indice);
      },
    },
    {
      id: 'gorro',
      nome: 'Só o gorro',
      rosto: true,
      filtro: 'saturate(1.08) contrast(1.04)',
      desenhar() {},
      porRosto(ctx, m, t, indice) { gorroNatal(ctx, m, t, indice); },
    },
    {
      id: 'rena',
      nome: 'Rena',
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
      rosto: true,
      filtro: 'saturate(1.12) contrast(1.06)',
      desenhar(ctx, l, a, t) { neve(ctx, l, a, t, 70); },
      porRosto(ctx, m) { oculosNeve(ctx, m); },
    },
    {
      id: 'confete',
      nome: 'Confete',
      filtro: 'saturate(1.14) contrast(1.04)',
      desenhar(ctx, l, a, t) {
        confete(ctx, l, a, t);
        vinheta(ctx, l, a, 0.2);
      },
    },
    {
      id: 'faisca',
      nome: 'Faísca',
      rosto: true,
      filtro: 'saturate(1.06) contrast(1.08) brightness(0.98)',
      desenhar(ctx, l, a) {
        vinheta(ctx, l, a, 0.42);
      },
      porRosto(ctx, m, t, indice) { faiscasNoRosto(ctx, m, t, indice); },
    },
    {
      id: 'classico',
      nome: 'Clássico',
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
      filtro: 'saturate(0.92) brightness(1.06) contrast(1.04) hue-rotate(-8deg)',
      desenhar(ctx, l, a, t) {
        const g = ctx.createLinearGradient(0, 0, 0, a);
        g.addColorStop(0, 'rgba(180, 214, 255, 0.24)');
        g.addColorStop(1, 'rgba(255,255,255,0.04)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, l, a);
        nevascaFunda(ctx, l, a, t);
        vinheta(ctx, l, a, 0.34);
      },
    },
    {
      id: 'luzes',
      nome: 'Luzes',
      filtro: 'saturate(1.2) contrast(1.08) brightness(1.02)',
      desenhar(ctx, l, a, t) {
        bokeh(ctx, l, a, t);
        vinheta(ctx, l, a, 0.46);
        cordaoDeLuzes(ctx, l, a, t);
      },
    },
    {
      id: 'estrelado',
      nome: 'Estrelado',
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

  window.Natal = { EFEITOS, marcaDaCasa, marca };
})();
