/* ===========================================================================
   Painel administrativo — mesma versão para qualquer estabelecimento.
   A senha fica só na aba aberta; nada é guardado no aparelho.

   Nada vai para o telão no clique. O painel junta o que a pessoa mexeu num
   rascunho e manda tudo de uma vez quando ela aperta Salvar: num evento
   cheio, cada clique indo direto fazia o telão piscar no meio do salão.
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

  /* O que está mexido e ainda não foi salvo. */
  const rascunho = {
    ajustes: {},
    ocultar: new Set(),
    devolver: new Set(),
  };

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

  /* Quantos telões estão de pé agora. O número vem do ponto que cada tela
     bate em /api/presenca, não de quem está com socket aberto: um painel
     aberto depois do totem mostrava "sem telão" para sempre. */
  function telasLigadas(n) {
    if (typeof n !== 'number') return;
    const texto = n === 0 ? 'sem telão' : n === 1 ? '1 telão ligado' : `${n} telões ligados`;
    ['pulso', 'pulsoBarra'].forEach((id) => {
      el(id).textContent = texto;
      el(id).classList.toggle('vivo', n > 0);
    });
  }

  /* O servidor avisa quando nao esta guardando as fotos de verdade. Isso
     vai para a tela: ninguem mais descobre que perdeu foto depois. */
  function alertaArmazenamento(texto) {
    const faixa = el('alertaArmazenamento');
    if (!faixa) return;
    faixa.textContent = texto || '';
    faixa.classList.toggle('sumiu', !texto);
  }

  /* ----------------------------------------------------------- salvar */
  function pendencias() {
    return Object.keys(rascunho.ajustes).length + rascunho.ocultar.size + rascunho.devolver.size;
  }

  /* Como a foto vai ficar depois de salvar, não como está no servidor. */
  function ocultaDepois(foto) {
    if (rascunho.ocultar.has(foto.id)) return true;
    if (rascunho.devolver.has(foto.id)) return false;
    return Boolean(foto.oculta);
  }

  const pendente = (foto) => rascunho.ocultar.has(foto.id) || rascunho.devolver.has(foto.id);

  function pintarSalvar() {
    const n = pendencias();
    el('barraSalvar').classList.toggle('sumiu', n === 0);
    el('quantasMudancas').textContent = n === 1
      ? '1 alteração para salvar'
      : `${n} alterações para salvar`;
  }

  function limparRascunho() {
    rascunho.ajustes = {};
    rascunho.ocultar.clear();
    rascunho.devolver.clear();
  }

  async function salvarTudo() {
    if (!pendencias()) return;
    const botao = el('btnSalvar');
    const rotulo = botao.textContent;
    botao.disabled = true;
    botao.textContent = 'Salvando…';
    try {
      const dados = await (await pedir('/api/painel/aplicar', {
        method: 'POST',
        body: JSON.stringify({
          ajustes: rascunho.ajustes,
          ocultar: [...rascunho.ocultar],
          devolver: [...rascunho.devolver],
        }),
      })).json();

      ajustes = dados.ajustes;
      limparRascunho();
      mostrarAjustes();
      await carregarFotos();
      telasLigadas(dados.telas);

      botao.textContent = 'Salvo';
      const partes = [];
      if (dados.tirou) partes.push(`${dados.tirou} fora do telão`);
      if (dados.voltou) partes.push(`${dados.voltou} de volta`);
      recado('recadoSalvar', partes.length
        ? `Telão sincronizado — ${partes.join(', ')}.`
        : 'Telão sincronizado.');
      setTimeout(() => { botao.textContent = rotulo; botao.disabled = false; }, 1600);
    } catch (erro) {
      botao.textContent = rotulo;
      botao.disabled = false;
      if (erro.message !== 'senha') {
        recado('recadoSalvar', 'Não consegui salvar. O telão continua como estava.', true);
      }
    }
  }

  el('btnSalvar').addEventListener('click', salvarTudo);

  el('btnDescartar').addEventListener('click', () => {
    limparRascunho();
    mostrarAjustes();
    pintar();
    recado('recadoSalvar', 'Alterações descartadas.');
  });

  // sair da página com coisa pendente é perder trabalho sem perceber
  window.addEventListener('beforeunload', (e) => {
    if (pendencias()) { e.preventDefault(); e.returnValue = ''; }
  });

  /* ------------------------------------------------------------ fotos */
  async function carregarFotos() {
    const dados = await (await pedir('/api/painel/fotos')).json();
    fotos = dados.fotos || [];
    telasLigadas(dados.telas);
    alertaArmazenamento(dados.avisoArmazenamento);
    // a releitura automática não pode desmarcar o que a pessoa escolheu,
    // nem manter escolhida uma foto que sumiu do acervo
    const vivas = new Set(fotos.map((f) => f.id));
    [...escolhidas].forEach((id) => { if (!vivas.has(id)) escolhidas.delete(id); });
    [rascunho.ocultar, rascunho.devolver].forEach((conjunto) => {
      [...conjunto].forEach((id) => { if (!vivas.has(id)) conjunto.delete(id); });
    });
    pintar();
  }

  /* O filtro segue o que está salvo no servidor, não o rascunho: se
     seguisse o rascunho, a foto que você acabou de marcar para devolver
     desapareceria da aba "Fora" no mesmo clique, sem jeito de conferir nem
     de desmarcar. Ela fica onde está, com a etiqueta do que vai acontecer,
     e só troca de aba depois de salvar. */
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
      const fora = ocultaDepois(foto);
      const fig = document.createElement('figure');
      fig.dataset.id = foto.id;
      fig.classList.toggle('marcada', escolhidas.has(foto.id));
      fig.classList.toggle('fora', fora);
      fig.classList.toggle('pendente', pendente(foto));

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

      if (fora || pendente(foto)) {
        const tag = document.createElement('span');
        tag.className = 'etiqueta';
        tag.textContent = pendente(foto) ? (fora ? 'sai ao salvar' : 'volta ao salvar') : 'fora';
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
    pintarSalvar();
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

  /* Tirar e devolver entram no rascunho. A foto já aparece na tela como vai
     ficar, com a etiqueta dizendo o que acontece quando salvar. */
  function marcarLote(acao) {
    const querOculta = acao !== 'devolver';
    const alvo = querOculta ? rascunho.ocultar : rascunho.devolver;
    const oposto = querOculta ? rascunho.devolver : rascunho.ocultar;
    let mexidas = 0;

    escolhidas.forEach((id) => {
      const foto = fotos.find((f) => f.id === id);
      if (!foto) return;
      oposto.delete(id);
      if (Boolean(foto.oculta) === querOculta) {
        alvo.delete(id);                 // volta ao que o servidor já tem
      } else {
        alvo.add(id);
        mexidas += 1;
      }
    });

    escolhidas.clear();
    pintar();
    const quantas = mexidas === 1 ? '1 foto marcada' : `${mexidas} fotos marcadas`;
    recado('recadoFotos', mexidas === 0
      ? 'Essas fotos já estavam assim.'
      : querOculta
        ? `${quantas} para sair do telão. Clique em Salvar.`
        : `${quantas} para voltar ao telão. Clique em Salvar.`);
  }

  el('btnTirar').addEventListener('click', () => marcarLote('ocultar'));
  el('btnDevolver').addEventListener('click', () => marcarLote('devolver'));
  el('btnBaixarSel').addEventListener('click', () => baixar(`/api/painel/zip?ids=${[...escolhidas].join(',')}`));

  /* Prender uma foto é comando ao vivo, não ajuste: vale na hora. */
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
    telasLigadas(dados.telas);
    alertaArmazenamento(dados.avisoArmazenamento);
    mostrarAjustes();
  }

  /** põe nos controles o valor salvo, com o rascunho em cima */
  function mostrarAjustes() {
    const v = { ...ajustes, ...rascunho.ajustes };
    marcar('opcTransicao', v.transicao);
    marcar('opcOrdem', v.ordem);
    el('segundosPorFoto').value = v.segundosPorFoto;
    el('vSegundos').textContent = v.segundosPorFoto;
    el('segundosCortina').value = v.segundosCortina;
    el('vCortina').textContent = v.segundosCortina;
    el('mostrarRecem').checked = v.mostrarRecem !== false;
    pintarSalvar();
  }

  function marcar(grupo, valor) {
    el(grupo).querySelectorAll('.escolha').forEach((o) => {
      o.classList.toggle('marcada', o.dataset.valor === String(valor));
    });
  }

  /** anota no rascunho; se voltar ao valor salvo, deixa de ser mudança */
  function anotar(chave, valor) {
    if (ajustes[chave] === valor) delete rascunho.ajustes[chave];
    else rascunho.ajustes[chave] = valor;
    pintarSalvar();
  }

  [['opcTransicao', 'transicao'], ['opcOrdem', 'ordem']].forEach(([grupo, chave]) => {
    el(grupo).addEventListener('click', (e) => {
      const alvo = e.target.closest('.escolha');
      if (!alvo) return;
      marcar(grupo, alvo.dataset.valor);
      anotar(chave, alvo.dataset.valor);
    });
  });

  [['segundosPorFoto', 'vSegundos'], ['segundosCortina', 'vCortina']]
    .forEach(([campo, mostrador]) => {
      el(campo).addEventListener('input', (e) => {
        el(mostrador).textContent = e.target.value;
        anotar(campo, Number(e.target.value));
      });
    });

  el('mostrarRecem').addEventListener('change', (e) => anotar('mostrarRecem', e.target.checked));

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
     cinco segundos. A mesma resposta traz quantos telões estão de pé. */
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
  }

  if (senha) entrar(senha);
})();
