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
    qrFixo: pegar('qrFixo'),
    tvEvento: pegar('tvEvento'),
    tvEndereco: pegar('tvEndereco'),
    assinatura: pegar('assinatura'),
    endereco: pegar('endereco'),
    cortina: pegar('cortina'),
    trilhoBarra: pegar('trilhoBarra'),
    trilhoTv: pegar('trilhoTv'),
    vaziaApoio: pegar('vaziaApoio'),
    btnConvite: pegar('btnConvite'),
    btnVoltar: pegar('btnVoltar'),
    btnVazia: pegar('btnVazia'),
    aviso: pegar('aviso'),
  };

  let fotos = [];
  let posicao = 0;
  let camada = 'A';
  let timerSlide = null;
  let furaFila = null;
  let quantidade = 0;
  const vistas = new Set();

  // o que o painel manda: transição, ritmo, ordem e o controle ao vivo
  let ajustes = {
    transicao: 'fade',
    segundosPorFoto: 6,
    ordem: 'recentes',
    segundosCortina: 25,
    mostrarRecem: true,
  };
  let pausado = false;
  let fixada = null;

  // --------------------------------------------------------------- contador
  // o contador saiu do telão; a conta continua só para a lógica interna
  /* O rodape do telao mostrava um travessao fixo: o elemento existia, era
     lido para a lista, e nunca recebia texto nenhum. Num telao de salao
     isso fica a noite inteira na tela. */
  function atualizarConta(valor) {
    quantidade = Math.max(0, valor);
    if (!el.conta) return;
    el.conta.textContent = quantidade === 0
      ? 'a primeira foto pode ser a sua'
      : quantidade === 1
        ? '1 foto no telão'
        : `${quantidade} fotos no telão`;
  }

  // ----------------------------------------------------------------- slide
  const TRANSICOES = ['fade', 'corte', 'deslizar', 'empurrar', 'zoom',
    'cortina', 'cartao', 'estouro', 'subir'];

  function pendurar(foto, recemChegada) {
    const entra = camada === 'A' ? el.retratoB : el.retratoA;
    const sai = camada === 'A' ? el.retratoA : el.retratoB;
    const modo = TRANSICOES.includes(ajustes.transicao) ? ajustes.transicao : 'fade';

    const img = new Image();
    img.onload = () => {
      entra.style.backgroundImage = `url("${foto.url}")`;

      // zera as classes das duas camadas antes de montar a transição nova
      [entra, sai].forEach((camadaEl) => {
        camadaEl.className = 'retrato';
      });
      entra.classList.add(`t-${modo}`);
      sai.classList.add(`t-${modo}`);
      void entra.offsetWidth;

      entra.classList.add('no-ar');
      if (sai.style.backgroundImage) {
        if (modo === 'empurrar') sai.classList.add('saindo');
        else if (modo === 'subir') sai.classList.add('saindo-cima');
      }

      camada = camada === 'A' ? 'B' : 'A';

      el.recem.classList.toggle('no-ar', Boolean(recemChegada) && ajustes.mostrarRecem !== false);
      el.vazia.classList.add('fora');
    };
    img.onerror = () => avancar();            // foto some: segue a fila
    img.src = foto.url;
  }

  /** ordena a fila do jeito que o painel pediu */
  function ordenar() {
    if (ajustes.ordem === 'antigas') {
      fotos.sort((a, b) => String(a.criadaEm).localeCompare(String(b.criadaEm)));
    } else if (ajustes.ordem === 'aleatoria') {
      for (let i = fotos.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [fotos[i], fotos[j]] = [fotos[j], fotos[i]];
      }
    } else {
      fotos.sort((a, b) => String(b.criadaEm).localeCompare(String(a.criadaEm)));
    }
  }

  function avancar() {
    clearTimeout(timerSlide);

    if (pausado) return;

    if (fixada) {
      const presa = fotos.find((f) => f.id === fixada);
      if (presa) return pendurar(presa, false);
      fixada = null;
    }

    if (furaFila) {
      const foto = furaFila;
      furaFila = null;
      pendurar(foto, true);
      timerSlide = setTimeout(avancar, (ajustes.segundosPorFoto + 4) * 1000);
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
    timerSlide = setTimeout(avancar, ajustes.segundosPorFoto * 1000);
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
    const segundos = ajustes.segundosCortina || 25;
    barra.style.transition = `transform ${segundos}s linear`;
    barra.style.transform = 'scaleX(0)';

    clearTimeout(timerCortina);
    timerCortina = setTimeout(fecharCortina, segundos * 1000);
  }

  function fecharCortina() {
    clearTimeout(timerCortina);
    el.cortina.classList.remove('aberta');
    el.cortina.setAttribute('aria-hidden', 'true');
  }

  const cortinaAberta = () => el.cortina.classList.contains('aberta');

  el.btnConvite.addEventListener('click', abrirCortina);
  // o botão da tela vazia é refeito quando o formato muda, então o clique
  // é ouvido no pai, que não se refaz
  el.vazia.addEventListener('click', (evento) => {
    if (evento.target.closest('#btnVazia')) abrirCortina();
  });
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

  /* ----------------------------------------------------------- formato
     Totem em pé: a pessoa toca em "Tire a sua" e o código abre.
     Televisão deitada: ninguém alcança a tela, então o código fica sempre
     visível num trilho ao lado da foto.
     Dá para forçar um dos dois com ?modo=tv ou ?modo=totem.              */
  function ajustarFormato() {
    const pedido = new URLSearchParams(location.search).get('modo');
    const deitada = window.innerWidth / window.innerHeight > 1.1;
    const tv = pedido === 'tv' || (pedido !== 'totem' && deitada);
    document.body.classList.toggle('tv', tv);
    el.trilhoTv?.setAttribute('aria-hidden', String(!tv));
    if (el.vaziaApoio) {
      el.vaziaApoio.innerHTML = tv
        ? 'Aponte a câmera do celular para o código ao lado.'
        : 'Toque em <button type="button" class="vazia-link" id="btnVazia">Tire a sua</button> para abrir o código.';
    }
    return tv;
  }

  ajustarFormato();
  window.addEventListener('resize', ajustarFormato);

  async function carregarConfig() {
    try {
      const dados = await (await fetch('/api/config')).json();
      if (dados.ajustes) ajustes = { ...ajustes, ...dados.ajustes };
      const endereco = dados.urlCabine.replace(/^https?:\/\//, '');
      el.qr.innerHTML = dados.qrSvg;
      el.qrFixo.innerHTML = dados.qrSvg;
      el.endereco.textContent = endereco;
      el.tvEndereco.textContent = endereco;
      el.tvEvento.textContent = dados.nomeEvento;
      el.assinatura.textContent = dados.nomeEvento;
      document.title = dados.nomeEvento;
    } catch (_) {
      el.endereco.textContent = 'servidor fora do ar';
      el.tvEndereco.textContent = 'servidor fora do ar';
    }
  }

  /* ------------------------------------------------------- estar no ar
     O aviso de "sem conexao" aparecia na primeira resposta perdida. Uma
     consulta lenta num telao que pergunta de dois em dois segundos e
     normal, e o cartaz piscando no meio do salao passa a impressao de que
     o sistema vive caindo. Agora precisam falhar tres seguidas — seis
     segundos de silencio de verdade — e a primeira resposta boa limpa a
     conta. */
  const FALHAS_PARA_AVISAR = 3;
  const CARENCIA_QUEDA = 4000;
  let falhas = 0;
  let relogioQueda = null;

  function deuCerto() {
    falhas = 0;
    clearTimeout(relogioQueda);
    relogioQueda = null;
    el.aviso.classList.remove("no-ar");
  }

  function falhou() {
    falhas += 1;
    if (falhas >= FALHAS_PARA_AVISAR) el.aviso.classList.add("no-ar");
  }

  /* Com WebSocket a queda e um evento unico, nao uma sequencia de respostas
     perdidas: contar tres nunca chegaria a avisar. Mas a propria socket.io
     reconecta sozinha em menos de um segundo na maioria das quedas, e o
     cartaz piscando a cada reconexao e justamente o que dava a impressao de
     sistema caindo. Entao espera quatro segundos: se voltar, ninguem no
     salao viu nada; se nao voltar, o aviso sobe. */
  function avisarSeNaoVoltar() {
    if (relogioQueda) return;
    relogioQueda = setTimeout(() => {
      relogioQueda = null;
      el.aviso.classList.add("no-ar");
    }, CARENCIA_QUEDA);
  }

  /* O painel mostra ao dono se o telao esta rodando. Para isso o telao
     bate ponto: um identificador fixo desta aba, de cinco em cinco
     segundos. Serve igual no servidor da casa e na web. */
  const EU = (() => {
    let id = sessionStorage.getItem("idTela");
    if (!id) {
      id = "tela-" + Math.random().toString(36).slice(2, 10);
      sessionStorage.setItem("idTela", id);
    }
    return id;
  })();

  function baterPonto() {
    fetch("/api/presenca", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: EU, tela: "totem" }),
      keepalive: true,
    }).catch(() => {});
  }

  function ligarPonto() {
    baterPonto();
    setInterval(baterPonto, 5000);
  }

  async function carregarFotos() {
    try {
      const dados = await (await fetch('/api/fotos', { cache: 'no-store' })).json();
      fotos = dados.fotos || [];
      fotos.forEach((f) => vistas.add(f.id));
      ordenar();
      atualizarConta(dados.total || 0);
      deuCerto();
      return true;
    } catch (_) {
      falhou();
      return false;
    }
  }

  /** servidor do totem: a foto chega por WebSocket */
  function ligarSocket() {
    const socket = io({ query: { tela: 'totem' } });
    socket.on('connect', () => deuCerto());
    socket.on('disconnect', () => avisarSeNaoVoltar());
    socket.on('foto:nova', chegou);
    socket.on('foto:removida', ({ id }) => {
      fotos = fotos.filter((f) => f.id !== id);
      if (furaFila && furaFila.id === id) furaFila = null;
      if (fixada === id) fixada = null;
      atualizarConta(quantidade - 1);
    });

    socket.on('fotos:devolvidas', async () => {
      await carregarFotos();
      avancar();
    });

    socket.on('ajustes:mudou', (novos) => {
      const ordemAntiga = ajustes.ordem;
      ajustes = { ...ajustes, ...novos };
      if (ajustes.ordem !== ordemAntiga) { ordenar(); posicao = 0; }
      avancar();
    });

    socket.on('telao:comando', obedecer);
  }

  /** os comandos do painel, venham pelo socket ou pela busca */
  function obedecer({ acao, id }) {
    {
      if (acao === 'pausar') {
        pausado = true;
        clearTimeout(timerSlide);
        document.getElementById('moldura').classList.add('pausado');
      } else if (acao === 'seguir') {
        pausado = false;
        fixada = null;
        document.getElementById('moldura').classList.remove('pausado');
        avancar();
      } else if (acao === 'pular') {
        pausado = false;
        fixada = null;
        document.getElementById('moldura').classList.remove('pausado');
        avancar();
      } else if (acao === 'fixar') {
        fixada = id;
        pausado = false;
        document.getElementById('moldura').classList.remove('pausado');
        clearTimeout(timerSlide);
        const presa = fotos.find((f) => f.id === id);
        if (presa) pendurar(presa, false);
      } else if (acao === 'mostrarCodigo') {
        abrirCortina();
      } else if (acao === 'fecharCodigo') {
        fecharCortina();
      } else if (acao === 'recarregar') {
        location.reload();
      } else if (acao === 'sincronizar') {
        /* O dono clicou em Salvar no painel: pega acervo e ajustes agora,
           sem esperar o proximo tique nem recarregar a pagina. */
        sincronizarAgora();
      }
    }
  }

  /* Demonstração na web: sem conexão aberta, então pergunta de dois em dois.
     O que o socket empurraria — foto nova, ajuste trocado, comando do painel —
     vem pendurado na mesma resposta. */
  let ultimoComando = 0;

  /* Uma passada completa: acervo, ajustes e comando do painel. Roda no
     relogio e tambem na hora em que o painel manda "sincronizar", para que
     o Salvar apareca no telao sem esperar o proximo tique. */
  async function sincronizarAgora() {
    try {
      const dados = await (await fetch('/api/fotos', { cache: 'no-store' })).json();
      deuCerto();

      if (dados.ajustes) {
        const ordemAntiga = ajustes.ordem;
        ajustes = { ...ajustes, ...dados.ajustes };
        if (ajustes.ordem !== ordemAntiga) { ordenar(); posicao = 0; }
      }

      const lista = dados.fotos || [];

      lista.slice().reverse().forEach((f) => {
        if (!vistas.has(f.id)) chegou(f);
      });

      /* O painel esconde fotos, então a busca também tira: sem isto uma
         foto retirada continuava rodando no telão até alguém recarregar. */
      const noAr = new Set(lista.map((f) => f.id));
      const sobraram = fotos.filter((f) => noAr.has(f.id));
      if (sobraram.length !== fotos.length) {
        fotos = sobraram;
        [...vistas].forEach((id) => { if (!noAr.has(id)) vistas.delete(id); });
        if (furaFila && !noAr.has(furaFila.id)) furaFila = null;
        if (fixada && !noAr.has(fixada)) fixada = null;
        if (posicao > fotos.length) posicao = 0;
        avancar();
      }

      if ((dados.total || 0) !== quantidade) atualizarConta(dados.total || 0);

      if (dados.comando && dados.comando.em > ultimoComando) {
        ultimoComando = dados.comando.em;
        obedecer(dados.comando);
      }
    } catch (_) {
      falhou();
    }
  }

  /** demonstracao na web: sem conexao aberta, pergunta de dois em dois */
  function ligarBusca() {
    setInterval(sincronizarAgora, 2000);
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

    ligarPonto();

    avancar();

    // tela cheia no primeiro toque: o navegador só libera com gesto
    const cheia = () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    };
    document.body.addEventListener('click', cheia, { once: true });
    document.body.addEventListener('touchstart', cheia, { once: true });
  })();
})();
