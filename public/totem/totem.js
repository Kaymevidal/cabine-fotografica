/* ===========================================================================
   Telão do Natal no Jess Burger.

   Dois modos, mesmo arquivo:
   - servidor do totem  -> Socket.IO, a foto chega no instante em que é enviada
   - demonstração na web -> pergunta ao servidor a cada 2 s
   =========================================================================== */
(() => {
  'use strict';

  const SEGUNDOS_CORTINA = 25;     // quanto tempo o código fica na tela

  const pegar = (id) => document.getElementById(id);
  const el = {
    retratoA: pegar('retratoA'),
    retratoB: pegar('retratoB'),
    recem: pegar('recem'),
    vazia: pegar('vazia'),
    conta: pegar('conta'),
    qr: pegar('qr'),
    endereco: pegar('endereco'),
    cortina: pegar('cortina'),
    trilhoBarra: pegar('trilhoBarra'),
    btnConvite: pegar('btnConvite'),
    btnVoltar: pegar('btnVoltar'),
    aviso: pegar('aviso'),
  };

  let fotos = [];
  let posicao = 0;
  let camada = 'A';
  let timerSlide = null;
  let furaFila = null;
  let segundosPorFoto = 6;
  let quantidade = 0;
  const vistas = new Set();

  // --------------------------------------------------------------- contador
  function atualizarConta(valor) {
    quantidade = Math.max(0, valor);
    el.conta.textContent = quantidade === 0
      ? 'nenhuma foto ainda'
      : `${quantidade} ${quantidade === 1 ? 'foto' : 'fotos'} nesta noite`;
  }

  // ----------------------------------------------------------------- slide
  function pendurar(foto, recemChegada) {
    const entra = camada === 'A' ? el.retratoB : el.retratoA;
    const sai = camada === 'A' ? el.retratoA : el.retratoB;

    const img = new Image();
    img.onload = () => {
      entra.style.backgroundImage = `url("${foto.url}")`;
      entra.classList.remove('no-ar');
      void entra.offsetWidth;                 // reinicia a deriva
      entra.classList.add('no-ar');
      sai.classList.remove('no-ar');
      camada = camada === 'A' ? 'B' : 'A';

      el.recem.classList.toggle('no-ar', Boolean(recemChegada));
      el.vazia.classList.add('fora');
    };
    img.onerror = () => avancar();            // foto removida: segue a fila
    img.src = foto.url;
  }

  function avancar() {
    clearTimeout(timerSlide);

    if (furaFila) {
      const foto = furaFila;
      furaFila = null;
      pendurar(foto, true);
      timerSlide = setTimeout(avancar, (segundosPorFoto + 4) * 1000);
      return;
    }

    if (!fotos.length) {
      el.vazia.classList.remove('fora');
      el.recem.classList.remove('no-ar');
      el.retratoA.classList.remove('no-ar');
      el.retratoB.classList.remove('no-ar');
      timerSlide = setTimeout(avancar, 4000);
      return;
    }

    if (posicao >= fotos.length) posicao = 0;
    pendurar(fotos[posicao], false);
    posicao += 1;
    timerSlide = setTimeout(avancar, segundosPorFoto * 1000);
  }

  // --------------------------------------------------------------- cortina
  let timerCortina = null;

  function abrirCortina() {
    el.cortina.classList.add('aberta');
    el.cortina.setAttribute('aria-hidden', 'false');

    // a barra escorre de cheia a vazia no tempo da cortina
    const barra = el.trilhoBarra;
    barra.style.transition = 'none';
    barra.style.transform = 'scaleX(1)';
    void barra.offsetWidth;
    barra.style.transition = `transform ${SEGUNDOS_CORTINA}s linear`;
    barra.style.transform = 'scaleX(0)';

    clearTimeout(timerCortina);
    timerCortina = setTimeout(fecharCortina, SEGUNDOS_CORTINA * 1000);
  }

  function fecharCortina() {
    clearTimeout(timerCortina);
    el.cortina.classList.remove('aberta');
    el.cortina.setAttribute('aria-hidden', 'true');
  }

  const cortinaAberta = () => el.cortina.classList.contains('aberta');

  el.btnConvite.addEventListener('click', abrirCortina);
  el.btnVoltar.addEventListener('click', fecharCortina);
  el.cortina.addEventListener('click', (evento) => {
    if (evento.target === el.cortina) fecharCortina();   // toque fora do cartão
  });
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && cortinaAberta()) fecharCortina();
  });

  // -------------------------------------------------------------- servidor
  function chegou(foto) {
    if (vistas.has(foto.id)) return;
    vistas.add(foto.id);
    fotos.unshift(foto);
    posicao += 1;
    atualizarConta(quantidade + 1);
    furaFila = foto;
    if (cortinaAberta()) fecharCortina();     // a foto dela já entra no slide
    avancar();
  }

  async function carregarConfig() {
    try {
      const dados = await (await fetch('/api/config')).json();
      segundosPorFoto = dados.segundosPorFoto || 6;
      el.qr.innerHTML = dados.qrSvg;
      el.endereco.textContent = dados.urlCabine.replace(/^https?:\/\//, '');
      document.title = dados.nomeEvento;
    } catch (_) {
      el.endereco.textContent = 'servidor fora do ar';
    }
  }

  async function carregarFotos() {
    try {
      const dados = await (await fetch('/api/fotos', { cache: 'no-store' })).json();
      fotos = dados.fotos || [];
      fotos.forEach((f) => vistas.add(f.id));
      atualizarConta(dados.total || 0);
      el.aviso.classList.remove('no-ar');
      return true;
    } catch (_) {
      el.aviso.classList.add('no-ar');
      return false;
    }
  }

  /** servidor do totem: a foto chega por WebSocket */
  function ligarSocket() {
    const socket = io({ query: { tela: 'totem' } });
    socket.on('connect', () => el.aviso.classList.remove('no-ar'));
    socket.on('disconnect', () => el.aviso.classList.add('no-ar'));
    socket.on('foto:nova', chegou);
    socket.on('foto:removida', ({ id }) => {
      fotos = fotos.filter((f) => f.id !== id);
      if (furaFila && furaFila.id === id) furaFila = null;
      atualizarConta(quantidade - 1);
    });
  }

  /** demonstração na web: sem conexão aberta, então pergunta de dois em dois */
  function ligarBusca() {
    setInterval(async () => {
      try {
        const dados = await (await fetch('/api/fotos', { cache: 'no-store' })).json();
        el.aviso.classList.remove('no-ar');
        (dados.fotos || []).slice().reverse().forEach((f) => {
          if (!vistas.has(f.id)) chegou(f);
        });
        if ((dados.total || 0) !== quantidade) atualizarConta(dados.total || 0);
      } catch (_) {
        el.aviso.classList.add('no-ar');
      }
    }, 2000);
  }

  // ---------------------------------------------------------------- poeira
  /** brasas lentas subindo da chapa */
  function ligarPoeira() {
    const canvas = pegar('poeira');
    const ctx = canvas.getContext('2d');
    let motas = [];

    function nova(espalhada) {
      return {
        x: Math.random() * canvas.width,
        y: espalhada ? Math.random() * canvas.height : canvas.height + 8,
        r: Math.random() * 1.7 + 0.5,
        vy: -(Math.random() * 0.17 + 0.05),
        vx: Math.random() * 0.1 - 0.05,
        a: Math.random() * 0.32 + 0.08,
        quente: Math.random() < 0.45,
        fase: Math.random() * Math.PI * 2,
      };
    }

    function medir() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const quantas = Math.min(70, Math.round((canvas.width * canvas.height) / 34000));
      motas = Array.from({ length: quantas }, () => nova(true));
    }

    function quadro(tempo) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < motas.length; i += 1) {
        const m = motas[i];
        m.y += m.vy;
        m.x += m.vx + Math.sin(tempo / 2600 + m.fase) * 0.16;
        if (m.y < -8) motas[i] = nova(false);
        const brilho = m.a * (0.65 + 0.35 * Math.sin(tempo / 1500 + m.fase));
        ctx.beginPath();
        ctx.fillStyle = m.quente
          ? `rgba(242, 148, 59, ${brilho})`
          : `rgba(247, 213, 165, ${brilho * 0.72})`;
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      requestAnimationFrame(quadro);
    }

    medir();
    window.addEventListener('resize', medir);
    requestAnimationFrame(quadro);
  }

  // ------------------------------------------------------------------ boot
  (async function abrir() {
    await carregarConfig();
    await carregarFotos();

    if (typeof io === 'function') ligarSocket();
    else ligarBusca();

    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) ligarPoeira();
    avancar();

    // tela cheia no primeiro toque: o navegador só libera com gesto
    const cheia = () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    };
    document.body.addEventListener('click', cheia, { once: true });
    document.body.addEventListener('touchstart', cheia, { once: true });
  })();
})();
