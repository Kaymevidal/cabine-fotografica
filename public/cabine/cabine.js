/* ===========================================================================
   Cabine — câmera do celular, efeitos de Natal e envio para o telão.
   =========================================================================== */
(() => {
  'use strict';

  const { EFEITOS, ADESIVOS, desenharAdesivo, marcaDaCasa, marca } = window.Natal;

  // A foto sai no enquadramento que a câmera entrega, sem recorte nenhum.
  // Só limitamos o lado maior, para o arquivo não ficar gigante.
  const LADO_MAIOR = 1600;
  const saida = { l: 1080, a: 1440 };

  const el = (id) => document.getElementById(id);

  const telas = {
    inicio: el('telaInicio'),
    camera: el('telaCamera'),
    conferir: el('telaConferir'),
    pronto: el('telaPronto'),
    erroCamera: el('telaErroCamera'),
  };

  const palco = el('palco');
  const ctx = palco.getContext('2d');
  const video = el('video');

  const estado = {
    efeito: EFEITOS[0],
    adesivos: [],
    fonte: null,
    camera: 'user',
    stream: null,
    espelhar: true,
    rodando: false,
    dataUrl: null,
    enviando: false,
    consentiu: false,
    versaoTermo: '',
    perfil: '@jessburgerbr',
    nomeEvento: 'Natal no Jess Burger',
  };

  function mostrar(nome) {
    Object.values(telas).forEach((t) => t.classList.remove('tela-ativa'));
    telas[nome].classList.add('tela-ativa');
  }

  /* ----------------------------------------------------- termo de imagem */
  function abrirTermo() {
    el('aceite').checked = false;
    el('btnAutorizar').disabled = true;
    el('termo').classList.add('aberto');
  }

  function fecharTermo() {
    el('termo').classList.remove('aberto');
  }

  el('aceite').addEventListener('change', (evento) => {
    el('btnAutorizar').disabled = !evento.target.checked;
  });

  el('btnAutorizar').addEventListener('click', () => {
    if (!el('aceite').checked) return;
    estado.consentiu = true;
    fecharTermo();
    comecar();
  });

  el('btnRecusar').addEventListener('click', () => {
    estado.consentiu = false;
    fecharTermo();
    mostrar('inicio');
  });

  /* ---------------------------------------------------------- desenho */
  function desenharFonte(contexto, largura, altura) {
    const fonte = estado.fonte;
    if (!fonte) return;
    const elemento = fonte.elemento;
    const lo = fonte.tipo === 'video' ? elemento.videoWidth : elemento.naturalWidth;
    const ao = fonte.tipo === 'video' ? elemento.videoHeight : elemento.naturalHeight;
    if (!lo || !ao) return;

    // a tela de desenho tem a proporção da fonte, então isto não recorta;
    // se por algum motivo não bater, cabe inteira e sobra margem
    const escala = Math.min(largura / lo, altura / ao);
    const l = lo * escala;
    const a = ao * escala;
    const x = (largura - l) / 2;
    const y = (altura - a) / 2;

    contexto.save();
    if (espelhando()) {
      contexto.translate(largura, 0);
      contexto.scale(-1, 1);
    }
    contexto.filter = estado.efeito.filtro || 'none';
    contexto.drawImage(elemento, x, y, l, a);
    contexto.restore();
  }

  const espelhando = () => estado.espelhar && estado.fonte?.tipo === 'video';

  function compor(contexto, largura, altura, tempo) {
    contexto.clearRect(0, 0, largura, altura);
    contexto.fillStyle = '#111111';
    contexto.fillRect(0, 0, largura, altura);

    desenharFonte(contexto, largura, altura);
    contexto.filter = 'none';

    estado.efeito.desenhar(contexto, largura, altura, tempo);

    // as peças que seguem o rosto, uma vez para cada pessoa na tela
    if (estado.efeito.rosto && window.Rosto) {
      const rostos = window.Rosto.rostos;
      rostos.forEach((rosto, indice) => {
        const m = window.Rosto.medidas(rosto, largura, altura, espelhando());
        estado.efeito.porRosto(contexto, m, tempo, indice, largura, altura);
      });
    }

    estado.adesivos.forEach((a) => desenharAdesivo(contexto, a, largura, altura));
    marcaDaCasa(contexto, largura, altura, estado.perfil);
  }

  function laco(tempo) {
    if (!estado.rodando) return;

    if (estado.efeito.rosto && window.Rosto && estado.fonte) {
      window.Rosto.analisar(estado.fonte.elemento);
    }

    ajustarSaida();
    compor(ctx, palco.width, palco.height, tempo);
    avisarProcura();
    requestAnimationFrame(laco);
  }

  function avisarProcura() {
    const aviso = el('procurando');
    if (!estado.efeito.rosto || !window.Rosto) return aviso.classList.remove('aparece');
    if (window.Rosto.falhou) {
      aviso.textContent = 'Este efeito precisa do detector de rosto, que não carregou aqui.';
      return aviso.classList.add('aparece');
    }
    if (!window.Rosto.pronto) {
      aviso.textContent = 'Preparando o detector de rosto…';
      return aviso.classList.add('aparece');
    }
    if (!window.Rosto.achou) {
      aviso.textContent = 'Chegue mais perto para eu achar seu rosto';
      return aviso.classList.add('aparece');
    }
    aviso.classList.remove('aparece');
  }

  /** lê o tamanho real da fonte e faz a tela de desenho ter a mesma proporção */
  function ajustarSaida() {
    const fonte = estado.fonte;
    if (!fonte) return false;
    const e = fonte.elemento;
    const lo = fonte.tipo === 'video' ? e.videoWidth : e.naturalWidth;
    const ao = fonte.tipo === 'video' ? e.videoHeight : e.naturalHeight;
    if (!lo || !ao) return false;

    const escala = Math.min(1, LADO_MAIOR / Math.max(lo, ao));
    const l = Math.round((lo * escala) / 2) * 2;
    const a = Math.round((ao * escala) / 2) * 2;
    if (l === saida.l && a === saida.a) return true;

    saida.l = l;
    saida.a = a;
    dimensionarPalco();
    return true;
  }

  function dimensionarPalco() {
    palco.width = saida.l;
    palco.height = saida.a;
    ajustarTamanhoVisual();
  }

  function ajustarTamanhoVisual() {
    const visor = palco.parentElement;
    const escala = Math.min(visor.clientWidth / saida.l, visor.clientHeight / saida.a);
    palco.style.width = `${Math.floor(saida.l * escala)}px`;
    palco.style.height = `${Math.floor(saida.a * escala)}px`;
  }
  window.addEventListener('resize', ajustarTamanhoVisual);

  /* a gaveta de adesivos começa fechada, para a foto ter a tela toda */
  el('btnAdesivos').addEventListener('click', () => {
    const gaveta = el('gaveta');
    const abriu = gaveta.classList.toggle('aberta');
    el('btnAdesivos').setAttribute('aria-expanded', String(abriu));
  });

  /* ----------------------------------------------------------- câmera */
  async function abrirCamera(facing = 'user') {
    pararCamera();
    const stream = await navigator.mediaDevices.getUserMedia({
      // só a resolução; sem pedir proporção, para a câmera não recortar nada
      video: { facingMode: facing, width: { ideal: 1920 } },
      audio: false,
    });
    estado.stream = stream;
    estado.camera = facing;
    estado.espelhar = facing === 'user';
    video.srcObject = stream;
    await video.play();
    estado.fonte = { tipo: 'video', elemento: video };
    ajustarSaida();
    window.Rosto?.limpar();
  }

  function pararCamera() {
    if (estado.stream) {
      estado.stream.getTracks().forEach((t) => t.stop());
      estado.stream = null;
    }
  }

  async function comecar() {
    window.Rosto?.iniciar();          // começa a carregar o detector em paralelo

    if (!navigator.mediaDevices?.getUserMedia) {
      return falharCamera(
        window.isSecureContext
          ? 'Este navegador não libera a câmera para páginas da web.'
          : 'O navegador só libera a câmera em endereço seguro (https).'
      );
    }
    try {
      mostrar('camera');
      dimensionarPalco();
      await abrirCamera('user');
      estado.rodando = true;
      requestAnimationFrame(laco);
      } catch (erro) {
      const motivos = {
        NotAllowedError: 'Você não permitiu o acesso à câmera. Dá para usar o aplicativo da câmera do celular.',
        NotFoundError: 'Não encontrei nenhuma câmera neste aparelho.',
        NotReadableError: 'A câmera está ocupada por outro aplicativo. Feche e tente de novo.',
      };
      falharCamera(motivos[erro.name] || `Deu erro ao abrir a câmera (${erro.name || 'desconhecido'}).`);
    }
  }

  function falharCamera(motivo) {
    el('motivoErroCamera').textContent = motivo;
    mostrar('erroCamera');
  }

  /* --------------------------------------------------- efeitos e adesivos */
  function montarEfeitos() {
    const trilha = el('trilhaEfeitos');
    trilha.innerHTML = '';
    EFEITOS.forEach((efeito, indice) => {
      const botao = document.createElement('button');
      botao.className = `chip${indice === 0 ? ' escolhido' : ''}${efeito.rosto ? ' rosto' : ''}`;
      botao.innerHTML = `<span class="chip-marca">${marca(efeito.id)}</span><span class="chip-nome">${efeito.nome}</span>`;
      botao.addEventListener('click', () => {
        estado.efeito = efeito;
        if (efeito.rosto) window.Rosto?.iniciar();
        trilha.querySelectorAll('.chip').forEach((c) => c.classList.remove('escolhido'));
        botao.classList.add('escolhido');
      });
      trilha.appendChild(botao);
    });
  }

  function montarAdesivos() {
    const trilha = el('trilhaAdesivos');
    trilha.innerHTML = '';
    ADESIVOS.forEach((adesivo) => {
      const botao = document.createElement('button');
      botao.className = `chip-adesivo${adesivo.tipo === 'texto' ? ' letra' : ''}`;
      botao.textContent = adesivo.rotulo;
      botao.addEventListener('click', () => {
        estado.adesivos.push({ ...adesivo, x: 0.5, y: 0.32 + Math.random() * 0.12, escala: 1, giro: 0 });
          });
      trilha.appendChild(botao);
    });
    el('btnLimparAdesivos').addEventListener('click', () => { estado.adesivos = []; });
  }

  /* ------------------------------------------- arrastar e girar adesivos */
  (function ligarToques() {
    const ponteiros = new Map();
    let alvo = null;
    let inicio = null;
    let ultimoToque = 0;

    const paraPalco = (evento) => {
      const caixa = palco.getBoundingClientRect();
      return {
        x: (evento.clientX - caixa.left) / caixa.width,
        y: (evento.clientY - caixa.top) / caixa.height,
      };
    };

    function adesivoEm(ponto) {
      for (let i = estado.adesivos.length - 1; i >= 0; i -= 1) {
        const a = estado.adesivos[i];
        if (Math.hypot(a.x - ponto.x, (a.y - ponto.y) * 0.75) < 0.14 * a.escala) return a;
      }
      return null;
    }

    palco.addEventListener('pointerdown', (evento) => {
      palco.setPointerCapture(evento.pointerId);
      const ponto = paraPalco(evento);
      ponteiros.set(evento.pointerId, ponto);

      if (ponteiros.size === 1) {
        const agora = Date.now();
        const achado = adesivoEm(ponto);
        if (achado && agora - ultimoToque < 320) {
          estado.adesivos = estado.adesivos.filter((a) => a !== achado);
          alvo = null;
          ultimoToque = 0;
          return;
        }
        ultimoToque = agora;
        alvo = achado;
      }

      if (ponteiros.size === 2 && alvo) {
        const [p1, p2] = [...ponteiros.values()];
        inicio = {
          distancia: Math.hypot(p1.x - p2.x, p1.y - p2.y) || 0.0001,
          angulo: Math.atan2(p2.y - p1.y, p2.x - p1.x),
          escala: alvo.escala,
          giro: alvo.giro,
        };
      }
    });

    palco.addEventListener('pointermove', (evento) => {
      if (!ponteiros.has(evento.pointerId)) return;
      ponteiros.set(evento.pointerId, paraPalco(evento));
      if (!alvo) return;

      if (ponteiros.size === 1) {
        const ponto = [...ponteiros.values()][0];
        alvo.x = Math.min(0.97, Math.max(0.03, ponto.x));
        alvo.y = Math.min(0.97, Math.max(0.03, ponto.y));
      } else if (ponteiros.size === 2 && inicio) {
        const [p1, p2] = [...ponteiros.values()];
        const distancia = Math.hypot(p1.x - p2.x, p1.y - p2.y);
        const angulo = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        alvo.escala = Math.min(3.2, Math.max(0.35, inicio.escala * (distancia / inicio.distancia)));
        alvo.giro = inicio.giro + (angulo - inicio.angulo);
      }
    });

    const soltar = (evento) => {
      ponteiros.delete(evento.pointerId);
      if (ponteiros.size === 0) { alvo = null; inicio = null; }
    };
    palco.addEventListener('pointerup', soltar);
    palco.addEventListener('pointercancel', soltar);
  })();

  /* ---------------------------------------------------------- disparo */
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

  async function disparar() {
    const btn = el('btnDisparo');
    btn.disabled = true;

    const contagem = el('contagem');
    contagem.classList.add('aparece');
    for (const numero of [3, 2, 1]) {
      contagem.textContent = numero;
      contagem.classList.remove('aparece');
      void contagem.offsetWidth;
      contagem.classList.add('aparece');
      await esperar(850);
    }
    contagem.classList.remove('aparece');

    el('flash').classList.add('dispara');
    setTimeout(() => el('flash').classList.remove('dispara'), 450);

    const fora = document.createElement('canvas');
    fora.width = saida.l;
    fora.height = saida.a;
    compor(fora.getContext('2d'), saida.l, saida.a, performance.now());

    estado.dataUrl = fora.toDataURL('image/jpeg', 0.88);
    el('previa').src = estado.dataUrl;
    el('previaPronto').src = estado.dataUrl;
    el('erroEnvio').textContent = '';

    estado.rodando = false;
    mostrar('conferir');
    btn.disabled = false;
  }

  function voltarPraCamera() {
    mostrar('camera');
    ajustarTamanhoVisual();
    if (!estado.rodando) {
      estado.rodando = true;
      requestAnimationFrame(laco);
    }
  }

  /* ------------------------------------------------------------- envio */
  async function enviar() {
    if (estado.enviando || !estado.dataUrl) return;
    estado.enviando = true;

    const btn = el('btnEnviar');
    const textoAntigo = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Enviando…';
    el('erroEnvio').textContent = '';

    try {
      const resposta = await fetch('/api/fotos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imagem: estado.dataUrl,
          efeito: estado.efeito.id,
          consentiu: estado.consentiu,
          versaoTermo: estado.versaoTermo,
        }),
      });
      const dados = await resposta.json();
      if (!resposta.ok || !dados.ok) throw new Error(dados.erro || 'Falha no envio.');
      pararCamera();
      mostrar('pronto');
      compartilhar();                       // o menu já abre com a foto pronta
    } catch (erro) {
      el('erroEnvio').textContent = `${erro.message} Tente de novo.`;
    } finally {
      btn.disabled = false;
      btn.textContent = textoAntigo;
      estado.enviando = false;
    }
  }

  /* ------------------------------------------------------ compartilhar */
  function arquivoDaFoto() {
    const base64 = estado.dataUrl.split(',')[1];
    const bytes = atob(base64);
    const buffer = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i += 1) buffer[i] = bytes.charCodeAt(i);
    return new File([buffer], `natal-no-jess-burger-${Date.now()}.jpg`, { type: 'image/jpeg' });
  }

  async function copiarMarcacao() {
    const texto = `${estado.nomeEvento} ${estado.perfil}`;
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch (_) {
      return false;
    }
  }

  async function compartilhar() {
    if (!estado.dataUrl) return;
    const arquivo = arquivoDaFoto();
    const dados = {
      files: [arquivo],
      title: estado.nomeEvento,
      text: `${estado.nomeEvento} ${estado.perfil}`,
    };

    const copiou = await copiarMarcacao();

    if (navigator.canShare?.(dados)) {
      try {
        await navigator.share(dados);
        el('dicaInstagram').textContent = copiou
          ? `A marcação ${estado.perfil} está copiada: cole no story depois de escolher o Instagram.`
          : `No story, marque ${estado.perfil}. A marcação também está impressa na foto.`;
        return;
      } catch (erro) {
        if (erro.name === 'AbortError') return;
      }
    }

    baixar();
    el('dicaInstagram').textContent =
      `A foto foi salva na galeria. Abra o Instagram, publique no story e marque ${estado.perfil}.`;
  }

  function baixar() {
    if (!estado.dataUrl) return;
    const link = document.createElement('a');
    link.href = estado.dataUrl;
    link.download = `natal-no-jess-burger-${Date.now()}.jpg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  /* ---------------------------------------- alternativa: foto do celular */
  el('arquivoFoto').addEventListener('change', (evento) => {
    const arquivo = evento.target.files?.[0];
    if (!arquivo) return;
    const imagem = new Image();
    imagem.onload = () => {
      estado.fonte = { tipo: 'imagem', elemento: imagem };
      estado.espelhar = false;
      window.Rosto?.limpar();
      mostrar('camera');
      ajustarSaida();
      dimensionarPalco();
      estado.rodando = true;
      requestAnimationFrame(laco);
        el('btnVirar').style.display = 'none';
    };
    imagem.src = URL.createObjectURL(arquivo);
  });

  /* --------------------------------------------------------- ligações */
  el('btnComecar').addEventListener('click', abrirTermo);
  el('btnDisparo').addEventListener('click', disparar);
  el('btnRefazer').addEventListener('click', voltarPraCamera);
  el('btnEnviar').addEventListener('click', enviar);
  el('btnCompartilhar').addEventListener('click', compartilhar);
  el('btnBaixar').addEventListener('click', baixar);

  el('btnNovamente').addEventListener('click', async () => {
    estado.adesivos = [];
    if (estado.fonte?.tipo === 'imagem') return mostrar('erroCamera');
    try {
      await abrirCamera(estado.camera);
      voltarPraCamera();
    } catch (_) {
      falharCamera('Não consegui abrir a câmera de novo.');
    }
  });

  el('btnVirar').addEventListener('click', async () => {
    try {
      await abrirCamera(estado.camera === 'user' ? 'environment' : 'user');
    } catch (_) { /* aparelho sem a outra câmera */ }
  });

  /* ------------------------------------------------------------- boot */
  fetch('/api/config')
    .then((r) => r.json())
    .then((dados) => {
      estado.nomeEvento = dados.nomeEvento || estado.nomeEvento;
      estado.perfil = dados.instagram || estado.perfil;
      estado.versaoTermo = dados.versaoTermo || '';
      el('tituloEvento').textContent = estado.nomeEvento;
      el('nomeCasa').textContent = dados.nomeCasa || estado.nomeEvento;
      el('termoCasa').textContent = dados.nomeCasa || estado.nomeEvento;
      el('termoPerfil').textContent = estado.perfil;
      document.title = `${estado.nomeEvento} — Tire sua foto`;
    })
    .catch(() => {});

  montarEfeitos();
  montarAdesivos();
})();
