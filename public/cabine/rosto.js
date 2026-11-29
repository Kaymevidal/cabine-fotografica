/* ===========================================================================
   Rosto — acha o rosto de quem está na frente da câmera.

   Roda o FaceMesh do MediaPipe, que fica dentro do projeto (sem internet).
   O desenho não espera por isso: enquanto o modelo carrega, ou se ele não
   carregar, os efeitos de rosto ficam marcados como indisponíveis e os
   outros continuam funcionando normalmente.
   =========================================================================== */
(() => {
  'use strict';

  const PASTA = '/assets/visao/';

  const estado = {
    pronto: false,
    falhou: false,
    carregando: false,
    rostos: [],       // lista de rostos, cada um com os pontos normalizados
    emCurso: false,
    ultimoEnvio: 0,
  };

  let malha = null;

  /** suaviza o tremor entre quadros: média com o quadro anterior */
  let anteriores = [];
  function suavizar(novos) {
    if (!anteriores.length || anteriores.length !== novos.length) {
      anteriores = novos;
      return novos;
    }
    const saida = novos.map((rosto, r) => {
      const velho = anteriores[r];
      if (!velho || velho.length !== rosto.length) return rosto;
      return rosto.map((p, i) => ({
        x: velho[i].x + (p.x - velho[i].x) * 0.5,
        y: velho[i].y + (p.y - velho[i].y) * 0.5,
        z: p.z,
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

    const olhoEsq = ponto(P.OLHO_ESQ);
    const olhoDir = ponto(P.OLHO_DIR);
    const temporaEsq = ponto(P.TEMPORA_ESQ);
    const temporaDir = ponto(P.TEMPORA_DIR);
    const topo = ponto(P.TOPO);
    const queixo = ponto(P.QUEIXO);
    const nariz = ponto(P.NARIZ);
    const bocaEsq = ponto(P.BOCA_ESQ);
    const bocaDir = ponto(P.BOCA_DIR);

    const larguraRosto = Math.hypot(temporaDir.x - temporaEsq.x, temporaDir.y - temporaEsq.y);
    const alturaRosto = Math.hypot(queixo.x - topo.x, queixo.y - topo.y);
    const giro = Math.atan2(olhoDir.y - olhoEsq.y, olhoDir.x - olhoEsq.x);

    return {
      topo, queixo, nariz, olhoEsq, olhoDir, temporaEsq, temporaDir, bocaEsq, bocaDir,
      centro: { x: (temporaEsq.x + temporaDir.x) / 2, y: (temporaEsq.y + temporaDir.y) / 2 },
      larguraRosto,
      alturaRosto,
      giro,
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
