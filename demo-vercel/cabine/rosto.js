/* ===========================================================================
   Rosto — acha o rosto de quem está na frente da câmera.

   Roda o FaceMesh do MediaPipe, que fica dentro do projeto (sem internet).
   O desenho não espera por isso: enquanto o modelo carrega, ou se ele não
   carregar, os efeitos de rosto ficam marcados como indisponíveis e os
   outros continuam funcionando normalmente.
   =========================================================================== */
(() => {
  'use strict';

  /* nesta demonstracao o MediaPipe vem da CDN; no totem ele mora no projeto */
  const PASTA = 'https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619/';

  const estado = {
    pronto: false,
    falhou: false,
    carregando: false,
    rostos: [],       // lista de rostos, cada um com os pontos normalizados
    emCurso: false,
    ultimoEnvio: 0,
  };

  let malha = null;

  /* Suavização.

     Média simples deixa o enfeite tremendo quando a pessoa está parada e
     atrasado quando ela se mexe. Então o peso é variável: quanto mais rápido
     o ponto anda, mais ele segue a medida nova. Parado, quase não treme;
     virando a cabeça, acompanha sem arrastar. */
  let anteriores = [];

  function suavizar(novos) {
    if (!anteriores.length || anteriores.length !== novos.length) {
      anteriores = novos;
      return novos;
    }
    const saida = novos.map((rosto, r) => {
      const velho = anteriores[r];
      if (!velho || velho.length !== rosto.length) return rosto;

      // o quanto o rosto inteiro andou neste quadro
      let andou = 0;
      for (let i = 0; i < rosto.length; i += 23) {
        andou += Math.abs(rosto[i].x - velho[i].x) + Math.abs(rosto[i].y - velho[i].y);
      }
      andou /= Math.ceil(rosto.length / 23);

      const peso = Math.min(0.92, Math.max(0.22, 0.22 + andou * 90));

      return rosto.map((p, i) => ({
        x: velho[i].x + (p.x - velho[i].x) * peso,
        y: velho[i].y + (p.y - velho[i].y) * peso,
        z: velho[i].z + (p.z - velho[i].z) * peso,
      }));
    });
    anteriores = saida;
    return saida;
  }

  function carregarScript(src) {
    return new Promise((ok, erro) => {
      const s = document.createElement('script');
      s.src = src;
      s.crossOrigin = 'anonymous';
      s.onload = ok;
      s.onerror = () => erro(new Error(`não carregou ${src}`));
      document.head.appendChild(s);
    });
  }

  async function iniciar() {
    if (estado.carregando || estado.pronto || estado.falhou) return estado.pronto;
    estado.carregando = true;
    try {
      if (typeof window.FaceMesh !== 'function') {
        await carregarScript(`${PASTA}face_mesh.js`);
      }
      malha = new window.FaceMesh({ locateFile: (arquivo) => `${PASTA}${arquivo}` });
      malha.setOptions({
        maxNumFaces: 6,        // foto de grupo: todo mundo ganha o enfeite
        refineLandmarks: false,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      malha.onResults((r) => {
        estado.rostos = suavizar(r.multiFaceLandmarks || []);
        estado.emCurso = false;
      });
      await malha.initialize();
      estado.pronto = true;
      console.log('[rosto] FaceMesh pronto');
    } catch (erro) {
      estado.falhou = true;
      console.warn('[rosto] não consegui carregar o FaceMesh:', erro.message);
    } finally {
      estado.carregando = false;
    }
    return estado.pronto;
  }

  /**
   * Manda um quadro para análise. Chamar sempre que der: a própria função
   * segura o ritmo em ~15 por segundo e ignora pedido em cima de pedido.
   */
  function analisar(fonte) {
    if (!estado.pronto || estado.emCurso || !fonte) return;
    const agora = performance.now();
    if (agora - estado.ultimoEnvio < 66) return;
    estado.ultimoEnvio = agora;
    estado.emCurso = true;
    malha.send({ image: fonte }).catch(() => { estado.emCurso = false; });
  }

  /** zera o rastro quando a fonte muda (trocou de câmera, virou foto) */
  function limpar() {
    estado.rostos = [];
    anteriores = [];
  }

  // ----------------------------------------------------------- medidas úteis
  const P = {
    TOPO: 10,          // alto da testa
    ENTRE_OLHOS: 168,
    NARIZ: 1,
    QUEIXO: 152,
    TEMPORA_ESQ: 127,
    TEMPORA_DIR: 356,
    BOCHECHA_ESQ: 234,
    BOCHECHA_DIR: 454,
    OLHO_ESQ: 33,
    OLHO_DIR: 263,
    BOCA_ESQ: 61,
    BOCA_DIR: 291,
    LABIO_CIMA: 13,
  };

  /**
   * Converte um rosto em medidas prontas para desenhar, em pixels do canvas.
   * Espelha quando a prévia está espelhada (câmera frontal).
   */
  function medidas(rosto, largura, altura, espelhado) {
    const ponto = (i) => {
      const p = rosto[i];
      return { x: (espelhado ? 1 - p.x : p.x) * largura, y: p.y * altura };
    };

    let olhoEsq = ponto(P.OLHO_ESQ);
    let olhoDir = ponto(P.OLHO_DIR);
    let temporaEsq = ponto(P.TEMPORA_ESQ);
    let temporaDir = ponto(P.TEMPORA_DIR);
    let bocaEsq = ponto(P.BOCA_ESQ);
    let bocaDir = ponto(P.BOCA_DIR);
    const topo = ponto(P.TOPO);
    const queixo = ponto(P.QUEIXO);
    const nariz = ponto(P.NARIZ);

    /* Espelhando a prévia, o lado direito da pessoa vai para a esquerda da
       tela: o eixo dos olhos passa a apontar para trás e o ângulo dá 180
       graus, virando de cabeça para baixo todo enfeite desenhado nesse eixo.
       Era isso que punha o gorro na frente do rosto. Os pares são reordenados
       pela posição na tela, não pelo número do ponto. */
    if (espelhado) {
      [olhoEsq, olhoDir] = [olhoDir, olhoEsq];
      [temporaEsq, temporaDir] = [temporaDir, temporaEsq];
      [bocaEsq, bocaDir] = [bocaDir, bocaEsq];
    }

    const larguraRosto = Math.hypot(temporaDir.x - temporaEsq.x, temporaDir.y - temporaEsq.y);
    const alturaRosto = Math.hypot(queixo.x - topo.x, queixo.y - topo.y);
    const giro = Math.atan2(olhoDir.y - olhoEsq.y, olhoDir.x - olhoEsq.x);

    const centro = {
      x: (temporaEsq.x + temporaDir.x) / 2,
      y: (temporaEsq.y + temporaDir.y) / 2,
    };

    /* Para onde a cabeça está virada.

       Sem isto o gorro fica colado de frente mesmo com a pessoa de perfil,
       que é o que denuncia efeito barato. O nariz, medido na linha dos
       olhos, diz o lado: no meio das têmporas = de frente; encostado numa
       delas = de lado. */
    const ux = Math.cos(giro);
    const uy = Math.sin(giro);
    const vx = -uy;              // o mesmo eixo, girado para baixo no rosto
    const vy = ux;

    const meia = Math.max(1, larguraRosto / 2);
    const lado = (nariz.x - centro.x) * ux + (nariz.y - centro.y) * uy;
    const virada = Math.max(-1, Math.min(1, lado / meia));

    // de quanto o rosto encolhe de largura ao virar: puro Pitágoras
    const encolhe = Math.max(0.34, Math.sqrt(Math.max(0, 1 - virada * virada)));

    // cabeça levantada ou baixada, pela altura do nariz entre olhos e queixo
    const desce = (nariz.y - centro.y) * vy + (nariz.x - centro.x) * vx;
    const inclina = Math.max(-1, Math.min(1,
      ((desce / Math.max(1, alturaRosto)) - 0.19) * 5));

    return {
      topo, queixo, nariz, olhoEsq, olhoDir, temporaEsq, temporaDir, bocaEsq, bocaDir,
      centro,
      larguraRosto,
      alturaRosto,
      giro,
      virada,      // -1 virado para um lado, 0 de frente, 1 para o outro
      encolhe,     // 1 de frente, menor de lado
      inclina,     // -1 olhando para cima, 0 reto, 1 olhando para baixo
    };
  }

  window.Rosto = {
    iniciar,
    analisar,
    limpar,
    medidas,
    get rostos() { return estado.rostos; },
    get pronto() { return estado.pronto; },
    get falhou() { return estado.falhou; },
    get achou() { return estado.rostos.length > 0; },
  };
})();
