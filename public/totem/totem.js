/* ===========================================================================
   Totem — slide de todas as fotos da noite.
   Foto nova chega pelo socket e entra na frente, na hora.
   =========================================================================== */
(() => {
  'use strict';

  const el = {
    slideA: document.getElementById('slideA'),
    slideB: document.getElementById('slideB'),
    seloNova: document.getElementById('seloNova'),
    vazio: document.getElementById('vazio'),
    qr: document.getElementById('qr'),
    qrUrl: document.getElementById('qrUrl'),
    nomeEvento: document.getElementById('nomeEvento'),
    contador: document.getElementById('contador'),
    palavraFoto: document.getElementById('palavraFoto'),
    offline: document.getElementById('statusOffline'),
  };

  let fotos = [];            // mais recente primeiro
  let posicao = 0;
  let camadaAtual = 'A';
  let timer = null;
  let furaFila = null;       // foto que acabou de chegar, mostrada já
  let segundosPorFoto = 6;
  let quantidade = 0;

  function atualizarContador(valor) {
    quantidade = Math.max(0, valor);
    el.contador.textContent = quantidade;
    el.palavraFoto.textContent = quantidade === 1 ? 'foto' : 'fotos';
  }

  // ------------------------------------------------------------------ slide
  function pintar(foto, comSelo) {
    const proxima = camadaAtual === 'A' ? el.slideB : el.slideA;
    const anterior = camadaAtual === 'A' ? el.slideA : el.slideB;

    const img = new Image();
    img.onload = () => {
      proxima.style.backgroundImage = `url("${foto.url}")`;
      proxima.classList.remove('ativo');
      void proxima.offsetWidth;                  // reinicia a animação
      proxima.classList.add('ativo');
      anterior.classList.remove('ativo');
      camadaAtual = camadaAtual === 'A' ? 'B' : 'A';

      el.seloNova.classList.toggle('aparece', Boolean(comSelo));
      el.vazio.classList.add('escondido');
    };
    img.onerror = () => avancar();               // foto apagada: pula
    img.src = foto.url;
  }

  function avancar() {
    clearTimeout(timer);

    if (furaFila) {
      const foto = furaFila;
      furaFila = null;
      pintar(foto, true);
      // a nova fica um pouco mais na tela, para a pessoa se ver
      timer = setTimeout(avancar, (segundosPorFoto + 3) * 1000);
      return;
    }

    if (!fotos.length) {
      el.vazio.classList.remove('escondido');
      el.seloNova.classList.remove('aparece');
      el.slideA.classList.remove('ativo');
      el.slideB.classList.remove('ativo');
      timer = setTimeout(avancar, 4000);
      return;
    }

    if (posicao >= fotos.length) posicao = 0;
    pintar(fotos[posicao], false);
    posicao += 1;
    timer = setTimeout(avancar, segundosPorFoto * 1000);
  }

  // -------------------------------------------------------------- servidor
  async function carregarConfig() {
    try {
      const resposta = await fetch('/api/config');
      const dados = await resposta.json();
      segundosPorFoto = dados.segundosPorFoto || 6;
      el.nomeEvento.textContent = dados.nomeEvento;
      el.qr.innerHTML = dados.qrSvg;
      el.qrUrl.textContent = dados.urlCabine.replace(/^https?:\/\//, '');
      document.title = `${dados.nomeEvento} — Totem`;
    } catch (erro) {
      console.error('config:', erro);
    }
  }

  async function carregarFotos() {
    try {
      const resposta = await fetch('/api/fotos');
      const dados = await resposta.json();
      fotos = dados.fotos || [];
      atualizarContador(dados.total || 0);
    } catch (erro) {
      console.error('fotos:', erro);
    }
  }

  function ligarSocket() {
    const socket = io({ query: { tela: 'totem' } });

    socket.on('connect', () => el.offline.classList.remove('aparece'));
    socket.on('disconnect', () => el.offline.classList.add('aparece'));

    socket.on('foto:nova', (foto) => {
      fotos.unshift(foto);
      posicao += 1;                              // não repete quem já passou
      atualizarContador(quantidade + 1);
      furaFila = foto;
      avancar();                                 // mostra agora
    });

    socket.on('foto:removida', ({ id }) => {
      fotos = fotos.filter((f) => f.id !== id);
      atualizarContador(quantidade - 1);
      if (furaFila && furaFila.id === id) furaFila = null;
    });
  }

  // ------------------------------------------------------------------ neve
  function ligarNeve() {
    const canvas = document.getElementById('neve');
    const ctx = canvas.getContext('2d');
    let flocos = [];

    function dimensionar() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const quantidade = Math.round((canvas.width * canvas.height) / 26000);
      flocos = Array.from({ length: quantidade }, () => novoFloco(true));
    }

    function novoFloco(espalhado) {
      return {
        x: Math.random() * canvas.width,
        y: espalhado ? Math.random() * canvas.height : -12,
        r: Math.random() * 2.6 + 0.9,
        vy: Math.random() * 0.75 + 0.3,
        vx: Math.random() * 0.5 - 0.25,
        a: Math.random() * 0.5 + 0.25,
      };
    }

    function quadro() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < flocos.length; i += 1) {
        const f = flocos[i];
        f.y += f.vy;
        f.x += f.vx;
        if (f.y > canvas.height + 10) flocos[i] = novoFloco(false);
        if (f.x < -10) f.x = canvas.width + 10;
        if (f.x > canvas.width + 10) f.x = -10;
        ctx.beginPath();
        ctx.fillStyle = `rgba(255,255,255,${f.a})`;
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      requestAnimationFrame(quadro);
    }

    dimensionar();
    window.addEventListener('resize', dimensionar);
    requestAnimationFrame(quadro);
  }

  // ------------------------------------------------------------------ boot
  (async function iniciar() {
    await carregarConfig();
    await carregarFotos();
    ligarSocket();
    ligarNeve();
    avancar();

    // rede de segurança: recarrega a lista de tempo em tempo
    setInterval(carregarFotos, 60000);

    // tela cheia no primeiro toque (navegador exige gesto do usuário)
    const cheia = () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    };
    document.body.addEventListener('click', cheia, { once: true });
    document.body.addEventListener('touchstart', cheia, { once: true });
  })();
})();
