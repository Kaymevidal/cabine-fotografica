/* ===========================================================================
   Painel administrativo — mesma versão para qualquer estabelecimento.
   A senha fica só na aba aberta; nada é guardado no aparelho.
   =========================================================================== */
(() => {
  'use strict';

  const el = (id) => document.getElementById(id);
  const CHAVE = 'senhaPainel';

  let senha = sessionStorage.getItem(CHAVE) || '';
  let fotos = [];
  let filtro = 'telao';
  let ajustes = {};
  const escolhidas = new Set();

  /* ---------------------------------------------------------- pedidos */
  async function pedir(caminho, opcoes = {}) {
    const r = await fetch(caminho, {
      ...opcoes,
      headers: { 'Content-Type': 'application/json', 'x-senha': senha, ...(opcoes.headers || {}) },
    });
    if (r.status === 401) { sair('Senha incorreta.'); throw new Error('senha'); }
    if (!r.ok) throw new Error(`falhou ${r.status}`);
    return r;
  }

  // download precisa da senha na URL: o navegador não manda cabeçalho aqui
  function baixar(caminho) {
    const sep = caminho.includes('?') ? '&' : '?';
    window.location.href = `${caminho}${sep}senha=${encodeURIComponent(senha)}`;
  }

  function recado(id, texto, ruim = false) {
    const alvo = el(id);
    alvo.textContent = texto;
    alvo.classList.toggle('ruim', ruim);
    if (texto) setTimeout(() => { if (alvo.textContent === texto) alvo.textContent = ''; }, 4000);
  }

  /* ---------------------------------------------------------- entrada */
  async function entrar(tentativa) {
    senha = tentativa;
    try {
      await carregarAjustes();                 // primeira chamada: valida a senha
      sessionStorage.setItem(CHAVE, senha);
      el('telaEntrada').classList.add('sumiu');
      el('app').classList.add('no-ar');
      await Promise.all([carregarFotos(), carregarResumo()]);
      ligarSocket();
      ligarRelogio();
    } catch (erro) {
      if (erro.message !== 'senha') el('recadoEntrada').textContent = 'Não consegui falar com o servidor.';
    }
  }

  function sair(motivo = '') {
    clearInterval(relogio);
    sessionStorage.removeItem(CHAVE);
    senha = '';
    el('app').classList.remove('no-ar');
    el('telaEntrada').classList.remove('sumiu');
    el('recadoEntrada').textContent = motivo;
  }

  el('formEntrada').addEventListener('submit', (e) => {
    e.preventDefault();
    entrar(el('senha').value);
  });
  el('btnSair').addEventListener('click', () => sair());
  el('btnSairAcervo').addEventListener('click', () => sair());

  /* -------------------------------------------------------- navegação */
  document.querySelectorAll('[data-vai]').forEach((botao) => {
    botao.addEventListener('click', () => {
      document.querySelectorAll('[data-vai]').forEach((b) => b.classList.remove('aqui'));
      document.querySelectorAll('.secao').forEach((s) => s.classList.remove('aqui'));
      botao.classList.add('aqui');
      document.querySelector(`.secao[data-secao="${botao.dataset.vai}"]`).classList.add('aqui');
      window.scrollTo(0, 0);
      if (botao.dataset.vai === 'resumo') carregarResumo();
    });
  });

  function nomeDaCasa(nome) {
    if (!nome) return;
    el('casaTopo').textContent = nome;
    el('casaBarra').textContent = nome;
    document.title = `Painel — ${nome}`;
  }

  function telasLigadas(n) {
    const texto = n === 0 ? 'sem telão' : n === 1 ? '1 telão ligado' : `${n} telões ligados`;
    ['pulso', 'pulsoBarra'].forEach((id) => {
      el(id).textContent = texto;
      el(id).classList.toggle('vivo', n > 0);
    });
  }

  /* ------------------------------------------------------------ fotos */
  async function carregarFotos() {
    const dados = await (await pedir('/api/painel/fotos')).json();
    fotos = dados.fotos || [];
    // a releitura automática não pode desmarcar o que a pessoa escolheu,
    // nem manter escolhida uma foto que sumiu do acervo
    const vivas = new Set(fotos.map((f) => f.id));
    [...escolhidas].forEach((id) => { if (!vivas.has(id)) escolhidas.delete(id); });
    pintar();
  }

  const visiveis = () => (
    filtro === 'telao' ? fotos.filter((f) => !f.oculta)
      : filtro === 'fora' ? fotos.filter((f) => f.oculta)
        : fotos
  );

  function pintar() {
    const grade = el('grade');
    const lista = visiveis();
    grade.textContent = '';
    el('semFotos').classList.toggle('sumiu', lista.length > 0);

    lista.forEach((foto) => {
      const fig = document.createElement('figure');
      fig.dataset.id = foto.id;
      fig.classList.toggle('marcada', escolhidas.has(foto.id));
      fig.classList.toggle('fora', Boolean(foto.oculta));

      const quando = new Date(foto.criadaEm);
      const img = document.createElement('img');
      img.src = foto.url;
      img.loading = 'lazy';
      img.alt = '';

      const visto = document.createElement('span');
      visto.className = 'visto';
      visto.textContent = '✓';

      const legenda = document.createElement('figcaption');
      const data = document.createElement('span');
      data.textContent = quando.toLocaleString('pt-BR',
        { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
      const efeito = document.createElement('span');
      efeito.className = 'efeito';
      efeito.textContent = foto.efeito || '';
      legenda.append(data, efeito);

      /* a resposta que o dono precisa antes de postar: esta foto pode ir
         para o Instagram? Fica embaixo da imagem, não escondida num menu. */
      const direito = document.createElement('p');
      direito.className = `direito ${foto.publicar ? 'pode' : 'naopode'}`;
      direito.textContent = foto.publicar ? 'Pode publicar' : 'Só no telão';

      fig.append(img, visto, legenda, direito);

      if (foto.oculta) {
        const tag = document.createElement('span');
        tag.className = 'etiqueta';
        tag.textContent = 'fora';
        fig.appendChild(tag);
      }

      fig.addEventListener('click', () => {
        if (escolhidas.has(foto.id)) escolhidas.delete(foto.id);
        else escolhidas.add(foto.id);
        pintar();
      });

      grade.appendChild(fig);
    });

    contar();
  }

  function contar() {
    const n = escolhidas.size;
    const q = el('quantas');
    q.textContent = n === 0
      ? 'Toque nas fotos para escolher'
      : `${n} ${n === 1 ? 'foto escolhida' : 'fotos escolhidas'}`;
    q.classList.toggle('tem', n > 0);
    el('acoes').classList.toggle('sumiu', n === 0);
    el('btnFixar').disabled = n !== 1;
    el('btnTudo').textContent = n > 0 ? 'Desmarcar' : 'Marcar tudo';
  }

  document.querySelectorAll('[data-filtro]').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('[data-filtro]').forEach((o) => o.classList.remove('marcada'));
      b.classList.add('marcada');
      filtro = b.dataset.filtro;
      pintar();
    });
  });

  el('btnTudo').addEventListener('click', () => {
    if (escolhidas.size > 0) escolhidas.clear();
    else visiveis().forEach((f) => escolhidas.add(f.id));
    pintar();
  });

  async function lote(acao) {
    const dados = await (await pedir('/api/painel/fotos/lote', {
      method: 'POST',
      body: JSON.stringify({ ids: [...escolhidas], acao }),
    })).json();
    escolhidas.clear();
    await carregarFotos();
    recado('recadoFotos', acao === 'devolver'
      ? `${dados.mexidas} de volta ao telão.`
      : `${dados.mexidas} fora do telão. Os arquivos continuam guardados.`);
  }

  el('btnTirar').addEventListener('click', () => lote('ocultar'));
  el('btnDevolver').addEventListener('click', () => lote('devolver'));
  el('btnBaixarSel').addEventListener('click', () => baixar(`/api/painel/zip?ids=${[...escolhidas].join(',')}`));

  el('btnFixar').addEventListener('click', async () => {
    await pedir('/api/painel/telao', {
      method: 'POST',
      body: JSON.stringify({ acao: 'fixar', id: [...escolhidas][0] }),
    });
    recado('recadoFotos', 'Presa no telão. Use "Voltar a rodar" para soltar.');
  });

  /* ------------------------------------------------------- telão vivo */
  const COMANDOS = {
    btnPausar: ['pausar', 'Slide parado.'],
    btnSeguir: ['seguir', 'Rodando de novo.'],
    btnPular: ['pular', 'Pulou para a próxima.'],
    btnMostrarQR: ['mostrarCodigo', 'Código na tela.'],
    btnFecharQR: ['fecharCodigo', 'Código fechado.'],
    btnRecarregar: ['recarregar', 'Mandei recarregar.'],
  };
  Object.entries(COMANDOS).forEach(([id, [acao, aviso]]) => {
    el(id).addEventListener('click', async () => {
      await pedir('/api/painel/telao', { method: 'POST', body: JSON.stringify({ acao }) });
      recado('recadoTelao', aviso);
    });
  });

  /* ---------------------------------------------------------- ajustes */
  async function carregarAjustes() {
    const dados = await (await pedir('/api/painel/ajustes')).json();
    ajustes = dados.ajustes;
    nomeDaCasa(dados.nomeCasa);
    marcar('opcTransicao', ajustes.transicao);
    marcar('opcOrdem', ajustes.ordem);
    el('segundosPorFoto').value = ajustes.segundosPorFoto;
    el('vSegundos').textContent = ajustes.segundosPorFoto;
    el('segundosCortina').value = ajustes.segundosCortina;
    el('vCortina').textContent = ajustes.segundosCortina;
    el('mostrarRecem').checked = ajustes.mostrarRecem !== false;
  }

  function marcar(grupo, valor) {
    el(grupo).querySelectorAll('.escolha').forEach((o) => {
      o.classList.toggle('marcada', o.dataset.valor === String(valor));
    });
  }

  async function salvar(mudanca, aviso) {
    const dados = await (await pedir('/api/painel/ajustes', {
      method: 'PUT', body: JSON.stringify(mudanca),
    })).json();
    ajustes = dados.ajustes;
    recado('recadoSlide', aviso);
  }

  [['opcTransicao', 'transicao', 'Transição trocada no telão.'],
   ['opcOrdem', 'ordem', 'Ordem trocada no telão.']].forEach(([grupo, chave, aviso]) => {
    el(grupo).addEventListener('click', (e) => {
      const alvo = e.target.closest('.escolha');
      if (!alvo) return;
      marcar(grupo, alvo.dataset.valor);
      salvar({ [chave]: alvo.dataset.valor }, aviso);
    });
  });

  [['segundosPorFoto', 'vSegundos', 'segundosPorFoto', 'Tempo de cada foto atualizado.'],
   ['segundosCortina', 'vCortina', 'segundosCortina', 'Tempo do código atualizado.']]
    .forEach(([campo, mostrador, chave, aviso]) => {
      el(campo).addEventListener('input', (e) => { el(mostrador).textContent = e.target.value; });
      el(campo).addEventListener('change', (e) => salvar({ [chave]: Number(e.target.value) }, aviso));
    });

  el('mostrarRecem').addEventListener('change', (e) =>
    salvar({ mostrarRecem: e.target.checked }, 'Selo atualizado.'));

  /* ----------------------------------------------------------- resumo */
  async function carregarResumo() {
    if (!senha) return;
    const { resumo: r } = await (await pedir('/api/painel/resumo')).json();

    el('numeros').textContent = '';
    [['Fotos guardadas', r.total],
     ['No telão agora', r.noTelao],
     ['Fora do telão', r.ocultas],
     ['Horário de pico', r.horaDePico ? `${r.horaDePico}h` : '—']]
      .forEach(([rotulo, valor]) => {
        const caixa = document.createElement('div');
        caixa.className = 'numero';
        const n = document.createElement('strong');
        n.textContent = valor;
        const t = document.createElement('span');
        t.textContent = rotulo;
        caixa.append(n, t);
        el('numeros').appendChild(caixa);
      });

    barras('barrasDia', r.porDia.map((d) => [d.dia.split('-').reverse().slice(0, 2).join('/'), d.n]));
    barras('barrasEfeito', r.porEfeito.map((e) => [e.efeito, e.n]));
  }

  function barras(id, pares) {
    const alvo = el(id);
    alvo.textContent = '';
    if (!pares.length) {
      const vazio = document.createElement('p');
      vazio.className = 'nada';
      vazio.textContent = 'Ainda sem dados.';
      alvo.appendChild(vazio);
      return;
    }
    const maior = Math.max(...pares.map(([, n]) => n));
    pares.forEach(([rotulo, n]) => {
      const linha = document.createElement('div');
      linha.className = 'barra';
      const nome = document.createElement('span');
      nome.textContent = rotulo;
      const trilho = document.createElement('span');
      trilho.className = 'trilho';
      const cheio = document.createElement('span');
      cheio.className = 'cheio';
      cheio.style.width = `${(n / maior) * 100}%`;
      trilho.appendChild(cheio);
      const valor = document.createElement('span');
      valor.className = 'n';
      valor.textContent = n;
      linha.append(nome, trilho, valor);
      alvo.appendChild(linha);
    });
  }

  /* ----------------------------------------------------------- acervo */
  el('btnBaixarTudo').addEventListener('click', () => baixar('/api/painel/zip'));
  el('btnConsentimentos').addEventListener('click', () => baixar('/api/painel/consentimentos.csv'));

  /* Releitura de cinco em cinco segundos.

     Com o WebSocket a foto nova já chega sozinha, mas dois painéis abertos
     ao mesmo tempo (o dono no caixa, alguém da equipe no salão) não se
     enxergam, e na demonstração web não há socket nenhum. Então o painel
     relê o acervo no relógio: o que um esconde some da tela do outro em até
     cinco segundos. */
  const RELEITURA = 5000;
  let relogio = null;

  function ligarRelogio() {
    clearInterval(relogio);
    relogio = setInterval(async () => {
      if (!senha || document.hidden) return;
      try {
        await carregarFotos();
        if (el('app').querySelector('.secao[data-secao="resumo"]').classList.contains('aqui')) {
          await carregarResumo();
        }
      } catch (_) { /* fora do ar: tenta de novo no próximo tique */ }
    }, RELEITURA);
  }

  /* ----------------------------------------------------------- socket */
  function ligarSocket() {
    if (typeof io !== 'function') return;
    const socket = io({ query: { tela: 'painel' } });
    socket.on('foto:nova', () => carregarFotos());
    socket.on('telas:mudou', (n) => telasLigadas(n));
  }

  if (senha) entrar(senha);
})();
