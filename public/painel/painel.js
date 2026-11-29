/* ===========================================================================
   Painel da casa.
   Tudo passa pela senha, que fica guardada só na aba aberta.
   =========================================================================== */
(() => {
  'use strict';

  const el = (id) => document.getElementById(id);
  const CHAVE_SENHA = 'senhaPainelJess';

  let senha = sessionStorage.getItem(CHAVE_SENHA) || '';
  let fotos = [];
  let filtro = 'telao';
  const escolhidas = new Set();
  let ajustes = {};

  /* ------------------------------------------------------------ pedidos */
  async function pedir(caminho, opcoes = {}) {
    const resposta = await fetch(caminho, {
      ...opcoes,
      headers: { 'Content-Type': 'application/json', 'x-senha': senha, ...(opcoes.headers || {}) },
    });
    if (resposta.status === 401) {
      sair('Senha incorreta.');
      throw new Error('senha');
    }
    return resposta;
  }

  function baixarCom(caminho) {
    // o download precisa da senha na URL: o navegador não manda cabeçalho aqui
    const separador = caminho.includes('?') ? '&' : '?';
    window.location.href = `${caminho}${separador}senha=${encodeURIComponent(senha)}`;
  }

  function recado(id, texto, tipo = 'ok') {
    const alvo = el(id);
    alvo.textContent = texto;
    alvo.className = `recado ${tipo}`;
    if (texto) setTimeout(() => { if (alvo.textContent === texto) alvo.textContent = ''; }, 4000);
  }

  /* ------------------------------------------------------------ entrada */
  async function entrar(novaSenha) {
    senha = novaSenha;
    try {
      const resposta = await pedir('/api/painel/fotos');
      if (!resposta.ok) throw new Error('falhou');
      sessionStorage.setItem(CHAVE_SENHA, senha);
      el('entrada').classList.add('escondido');
      el('painel').classList.remove('escondido');
      await Promise.all([carregarFotos(), carregarAjustes(), carregarResumo()]);
      ligarSocket();
    } catch (erro) {
      if (erro.message !== 'senha') el('recadoEntrada').textContent = 'Não consegui falar com o servidor.';
    }
  }

  function sair(motivo = '') {
    sessionStorage.removeItem(CHAVE_SENHA);
    senha = '';
    el('painel').classList.add('escondido');
    el('entrada').classList.remove('escondido');
    el('recadoEntrada').textContent = motivo;
  }

  el('btnEntrar').addEventListener('click', () => entrar(el('senha').value));
  el('senha').addEventListener('keydown', (e) => { if (e.key === 'Enter') entrar(el('senha').value); });
  el('btnSair').addEventListener('click', () => sair());

  /* --------------------------------------------------------------- abas */
  document.querySelectorAll('.aba').forEach((aba) => {
    aba.addEventListener('click', () => {
      document.querySelectorAll('.aba').forEach((a) => a.classList.remove('ativa'));
      document.querySelectorAll('.painel-aba').forEach((p) => p.classList.remove('ativa'));
      aba.classList.add('ativa');
      document.querySelector(`.painel-aba[data-aba="${aba.dataset.aba}"]`).classList.add('ativa');
      if (aba.dataset.aba === 'resumo') carregarResumo();
    });
  });

  /* -------------------------------------------------------------- fotos */
  async function carregarFotos() {
    const dados = await (await pedir('/api/painel/fotos')).json();
    fotos = dados.fotos || [];
    el('subTopo').textContent = `${dados.total} no telão de ${fotos.length} guardadas`;
    pintarFotos();
  }

  function visiveis() {
    if (filtro === 'telao') return fotos.filter((f) => !f.oculta);
    if (filtro === 'ocultas') return fotos.filter((f) => f.oculta);
    return fotos;
  }

  function pintarFotos() {
    const grade = el('grade');
    const lista = visiveis();
    grade.innerHTML = '';
    el('semFotos').classList.toggle('escondido', lista.length > 0);

    lista.forEach((foto) => {
      const figura = document.createElement('figure');
      figura.dataset.id = foto.id;
      if (escolhidas.has(foto.id)) figura.classList.add('marcada');
      if (foto.oculta) figura.classList.add('oculta');

      const quando = new Date(foto.criadaEm);
      const hora = quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const dia = quando.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

      const img = document.createElement('img');
      img.src = foto.url;
      img.loading = 'lazy';
      img.alt = '';

      const marca = document.createElement('span');
      marca.className = 'marca-selecao';
      marca.textContent = escolhidas.has(foto.id) ? '✓' : '';

      const legenda = document.createElement('figcaption');
      legenda.innerHTML = `<span>${dia} ${hora}</span><span>${foto.efeito || ''}</span>`;

      figura.append(img, marca, legenda);
      if (foto.oculta) {
        const selo = document.createElement('span');
        selo.className = 'selo-oculta';
        selo.textContent = 'fora';
        figura.appendChild(selo);
      }

      figura.addEventListener('click', () => {
        if (escolhidas.has(foto.id)) escolhidas.delete(foto.id);
        else escolhidas.add(foto.id);
        pintarFotos();
      });

      grade.appendChild(figura);
    });

    atualizarSelecao();
  }

  function atualizarSelecao() {
    const n = escolhidas.size;
    const conta = el('contaSelecao');
    conta.textContent = n === 0
      ? 'Toque nas fotos para escolher'
      : `${n} ${n === 1 ? 'foto escolhida' : 'fotos escolhidas'}`;
    conta.classList.toggle('tem', n > 0);
    el('acoesFotos').classList.toggle('escondido', n === 0);
    el('btnFixar').disabled = n !== 1;
    el('btnTudo').textContent = n > 0 ? 'Desmarcar' : 'Marcar tudo';
  }

  document.querySelectorAll('[data-filtro]').forEach((botao) => {
    botao.addEventListener('click', () => {
      document.querySelectorAll('[data-filtro]').forEach((b) => b.classList.remove('escolhida'));
      botao.classList.add('escolhida');
      filtro = botao.dataset.filtro;
      pintarFotos();
    });
  });

  el('btnTudo').addEventListener('click', () => {
    if (escolhidas.size > 0) escolhidas.clear();
    else visiveis().forEach((f) => escolhidas.add(f.id));
    pintarFotos();
  });

  async function lote(acao) {
    const ids = [...escolhidas];
    const resposta = await pedir('/api/painel/fotos/lote', {
      method: 'POST',
      body: JSON.stringify({ ids, acao }),
    });
    const dados = await resposta.json();
    escolhidas.clear();
    await carregarFotos();
    recado('recadoFotos',
      acao === 'devolver'
        ? `${dados.mexidas} foto(s) de volta ao telão.`
        : `${dados.mexidas} foto(s) fora do telão. Os arquivos continuam guardados.`);
  }

  el('btnTirar').addEventListener('click', () => lote('ocultar'));
  el('btnDevolver').addEventListener('click', () => lote('devolver'));
  el('btnBaixarSel').addEventListener('click', () => baixarCom(`/api/painel/zip?ids=${[...escolhidas].join(',')}`));

  el('btnFixar').addEventListener('click', async () => {
    const id = [...escolhidas][0];
    await pedir('/api/painel/telao', { method: 'POST', body: JSON.stringify({ acao: 'fixar', id }) });
    recado('recadoFotos', 'Foto presa no telão. Use "Voltar a rodar" para soltar.');
  });

  /* --------------------------------------------------------- telão vivo */
  const comandos = {
    btnPausar: ['pausar', 'Slide parado.'],
    btnSeguir: ['seguir', 'Rodando de novo.'],
    btnPular: ['pular', 'Pulou para a próxima.'],
    btnMostrarQR: ['mostrarCodigo', 'Código na tela.'],
    btnFecharQR: ['fecharCodigo', 'Código fechado.'],
    btnRecarregar: ['recarregar', 'Mandei o telão recarregar.'],
  };
  Object.entries(comandos).forEach(([id, [acao, aviso]]) => {
    el(id).addEventListener('click', async () => {
      await pedir('/api/painel/telao', { method: 'POST', body: JSON.stringify({ acao }) });
      recado('recadoTelao', aviso);
    });
  });

  /* ------------------------------------------------------------ ajustes */
  async function carregarAjustes() {
    const dados = await (await pedir('/api/painel/ajustes')).json();
    ajustes = dados.ajustes;
    marcarOpcao('opcoesTransicao', ajustes.transicao);
    marcarOpcao('opcoesOrdem', ajustes.ordem);
    el('segundosPorFoto').value = ajustes.segundosPorFoto;
    el('valorSegundos').textContent = ajustes.segundosPorFoto;
    el('segundosCortina').value = ajustes.segundosCortina;
    el('valorCortina').textContent = ajustes.segundosCortina;
    el('mostrarRecem').checked = ajustes.mostrarRecem !== false;
  }

  function marcarOpcao(grupo, valor) {
    el(grupo).querySelectorAll('.opcao').forEach((o) => {
      o.classList.toggle('escolhida', o.dataset.valor === String(valor));
    });
  }

  async function salvar(mudanca, aviso) {
    const dados = await (await pedir('/api/painel/ajustes', {
      method: 'PUT',
      body: JSON.stringify(mudanca),
    })).json();
    ajustes = dados.ajustes;
    recado('recadoSlide', aviso);
  }

  el('opcoesTransicao').addEventListener('click', (e) => {
    const alvo = e.target.closest('.opcao');
    if (!alvo) return;
    marcarOpcao('opcoesTransicao', alvo.dataset.valor);
    salvar({ transicao: alvo.dataset.valor }, 'Transição trocada no telão.');
  });

  el('opcoesOrdem').addEventListener('click', (e) => {
    const alvo = e.target.closest('.opcao');
    if (!alvo) return;
    marcarOpcao('opcoesOrdem', alvo.dataset.valor);
    salvar({ ordem: alvo.dataset.valor }, 'Ordem trocada no telão.');
  });

  el('segundosPorFoto').addEventListener('input', (e) => {
    el('valorSegundos').textContent = e.target.value;
  });
  el('segundosPorFoto').addEventListener('change', (e) => {
    salvar({ segundosPorFoto: Number(e.target.value) }, 'Tempo de cada foto atualizado.');
  });

  el('segundosCortina').addEventListener('input', (e) => {
    el('valorCortina').textContent = e.target.value;
  });
  el('segundosCortina').addEventListener('change', (e) => {
    salvar({ segundosCortina: Number(e.target.value) }, 'Tempo do código atualizado.');
  });

  el('mostrarRecem').addEventListener('change', (e) => {
    salvar({ mostrarRecem: e.target.checked }, 'Selo da foto nova atualizado.');
  });

  /* ------------------------------------------------------------- resumo */
  async function carregarResumo() {
    if (!senha) return;
    const dados = await (await pedir('/api/painel/resumo')).json();
    const r = dados.resumo;

    el('numeros').innerHTML = [
      ['Fotos guardadas', r.total],
      ['No telão agora', r.noTelao],
      ['Fora do telão', r.ocultas],
      ['Horário de pico', r.horaDePico ? `${r.horaDePico}h` : '—'],
    ].map(([rotulo, valor]) => `<div class="numero"><strong>${valor}</strong><span>${rotulo}</span></div>`).join('');

    desenharBarras('barrasDia', r.porDia.map((d) => [
      d.dia.split('-').reverse().slice(0, 2).join('/'), d.n,
    ]));
    desenharBarras('barrasEfeito', r.porEfeito.map((e) => [e.efeito, e.n]));
  }

  function desenharBarras(id, pares) {
    const maior = Math.max(1, ...pares.map(([, n]) => n));
    el(id).innerHTML = pares.length
      ? pares.map(([rotulo, n]) => `
          <div class="barra">
            <span>${rotulo}</span>
            <span class="trilho"><span class="cheio" style="width:${(n / maior) * 100}%"></span></span>
            <span class="n">${n}</span>
          </div>`).join('')
      : '<p class="vazio">Ainda sem dados.</p>';
  }

  /* ------------------------------------------------------------- acervo */
  el('btnBaixarTudo').addEventListener('click', () => baixarCom('/api/painel/zip'));
  el('btnConsentimentos').addEventListener('click', () => baixarCom('/api/painel/consentimentos.csv'));

  /* ------------------------------------------------------------- socket */
  function ligarSocket() {
    const socket = io({ query: { tela: 'painel' } });
    socket.on('foto:nova', () => carregarFotos());
  }

  if (senha) entrar(senha);
})();
