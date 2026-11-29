'use strict';

/* O SQLite de fabrica do Node ainda e marcado como experimental e imprime
   um aviso toda vez que sobe. Na maquina do totem isso e a primeira coisa
   que o dono da casa le numa janela preta, e nao quer dizer nada para ele.
   O aviso some; qualquer outro continua aparecendo. */
process.removeAllListeners('warning');
process.on('warning', (aviso) => {
  if (aviso.name === 'ExperimentalWarning' && /SQLite/i.test(aviso.message)) return;
  console.warn(aviso.stack || String(aviso));
});

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const express = require('express');
const archiver = require('archiver');
const { Server } = require('socket.io');

const config = require('./src/config');
const storage = require('./src/storage');
const { qrDaCabine } = require('./src/qr');

const app = express();

/**
 * O navegador so libera a camera em contexto seguro: localhost ou https.
 * Se existirem certs/chave.pem e certs/cert.pem, o servidor sobe em HTTPS.
 * Gere os arquivos com: npm run certificado
 */
const PASTA_CERTS = path.join(__dirname, 'certs');
const CAMINHO_CHAVE = path.join(PASTA_CERTS, 'chave.pem');
const CAMINHO_CERT = path.join(PASTA_CERTS, 'cert.pem');
const temCertificado = fs.existsSync(CAMINHO_CHAVE) && fs.existsSync(CAMINHO_CERT);

const servidor = temCertificado
  ? https.createServer(
      { key: fs.readFileSync(CAMINHO_CHAVE), cert: fs.readFileSync(CAMINHO_CERT) },
      app
    )
  : http.createServer(app);
/* serveClient: false — o cliente do socket.io vai em
   public/assets/socket.io.js, servido como qualquer outro arquivo
   nosso. Dentro de um executavel empacotado nao existe node_modules
   em disco para a biblioteca ler o proprio cliente de la. */
const io = new Server(servidor, { cors: { origin: '*' }, serveClient: false });

storage.abrir();

app.disable('x-powered-by');
app.use(express.json({ limit: `${config.TAMANHO_MAX_MB + 4}mb` }));

// ---------------------------------------------------------------- estaticos
app.use('/fotos', express.static(config.PASTA_FOTOS, { maxAge: '7d', index: false }));
app.use('/assets', express.static(path.join(config.RAIZ_APP, 'public', 'assets'), { maxAge: '1d' }));
app.use('/totem', express.static(path.join(config.RAIZ_APP, 'public', 'totem')));
app.use('/cabine', express.static(path.join(config.RAIZ_APP, 'public', 'cabine')));
app.use('/painel', express.static(path.join(config.RAIZ_APP, 'public', 'painel')));

app.get('/favicon.ico', (_req, res) =>
  res.sendFile(path.join(config.RAIZ_APP, 'public', 'assets', 'favicon.png'))
);

// totem e a tela principal: quem abre a raiz cai nele
app.get('/', (_req, res) => res.redirect('/totem/'));

// ---------------------------------------------------------------------- api
app.get('/api/config', async (_req, res) => {
  const qr = await qrDaCabine();
  res.json({
    nomeEvento: config.NOME_EVENTO,
    nomeCasa: config.NOME_CASA,
    instagram: config.INSTAGRAM,
    versaoTermo: config.VERSAO_TERMO,
    urlCabine: qr.destino,
    qrSvg: qr.svg,
    ajustes: storage.ajustes(),
  });
});

// o telão roda o acervo inteiro, não só as fotos do dia
app.get('/api/fotos', (_req, res) => {
  res.json({ total: storage.total(), fotos: storage.listar() });
});

app.post('/api/fotos', (req, res) => {
  try {
    const { imagem, efeito, consentiu, publicar, versaoTermo } = req.body || {};
    const foto = storage.salvarFoto(imagem, { efeito, consentiu, publicar, versaoTermo });
    io.emit('foto:nova', foto);           // o totem ja coloca na frente do slide
    console.log(`[foto] ${foto.arquivo} (efeito: ${foto.efeito})`);
    res.status(201).json({ ok: true, foto });
  } catch (erro) {
    console.error('[foto] falhou:', erro.message);
    res.status(erro.status || 500).json({ ok: false, erro: erro.message });
  }
});

// -------------------------------------------------------- moderacao (painel)
function exigirSenha(req, res, next) {
  const enviada = req.get('x-senha') || req.query.senha || '';
  if (enviada !== config.SENHA_PAINEL) {
    return res.status(401).json({ ok: false, erro: 'Senha incorreta.' });
  }
  next();
}

// ------------------------------------------------------ presenca das telas
/* O painel precisa dizer ao dono se o telao esta realmente rodando.
   O socket so avisa no instante em que alguem conecta ou cai: um painel
   aberto depois do totem, ou a demonstracao na web que nao tem socket,
   ficavam com "sem telao" para sempre, como se tudo estivesse fora do ar.
   Agora cada tela bate ponto por HTTP e o painel conta quem bateu nos
   ultimos quinze segundos. Vale no servidor da casa e vale na web. */
const VALIDADE_PRESENCA = 15000;
const presencas = new Map();

function telasVivas() {
  const corte = Date.now() - VALIDADE_PRESENCA;
  let n = 0;
  for (const [id, ponto] of presencas) {
    if (ponto.em < corte) presencas.delete(id);
    else if (ponto.tela === "totem") n += 1;
  }
  return n;
}

app.post('/api/presenca', (req, res) => {
  const { id, tela } = req.body || {};
  if (id) presencas.set(String(id), { tela: tela || 'desconhecida', em: Date.now() });
  res.json({ ok: true, telas: telasVivas() });
});

app.get('/api/painel/fotos', exigirSenha, (_req, res) => {
  res.json({ total: storage.total(), fotos: storage.listarTudo(), telas: telasVivas() });
});

// o painel tira do telão, não apaga: o arquivo e o consentimento continuam
app.delete('/api/painel/fotos/:id', exigirSenha, (req, res) => {
  const ocultou = storage.ocultar(req.params.id);
  if (!ocultou) return res.status(404).json({ ok: false, erro: 'Foto nao encontrada.' });
  io.emit('foto:removida', { id: req.params.id });
  console.log(`[painel] foto ${req.params.id} saiu do telao (arquivo mantido)`);
  res.json({ ok: true });
});


// ------------------------------------------------------- ajustes do slide
app.get('/api/painel/ajustes', exigirSenha, (_req, res) => {
  res.json({
    ok: true,
    ajustes: storage.ajustes(),
    nomeCasa: config.NOME_CASA,
    telas: telasVivas(),
  });
});

app.put('/api/painel/ajustes', exigirSenha, (req, res) => {
  const ajustes = storage.guardarAjustes(req.body || {});
  io.emit('ajustes:mudou', ajustes);          // o telão obedece na hora
  console.log('[painel] ajustes:', JSON.stringify(ajustes));
  res.json({ ok: true, ajustes });
});

/* ------------------------------------------------------------- salvar
   O painel junta tudo o que a pessoa mexeu — fotos tiradas, fotos
   devolvidas, transicao, tempo, ordem — e manda num pedido so quando ela
   clica em Salvar. Antes cada clique ia direto para o telao, que piscava
   no meio do evento a cada ajuste. Agora o telao recebe o pacote inteiro
   de uma vez e sincroniza. */
app.post('/api/painel/aplicar', exigirSenha, (req, res) => {
  const { ajustes: novos, ocultar = [], devolver = [] } = req.body || {};
  const voltou = [];
  const tirou = [];

  for (const id of devolver) if (storage.reexibir(id)) voltou.push(id);
  for (const id of ocultar) if (storage.ocultar(id)) tirou.push(id);

  const mexeuAjustes = Boolean(novos && Object.keys(novos).length);
  const ajustes = mexeuAjustes ? storage.guardarAjustes(novos) : storage.ajustes();

  if (voltou.length) io.emit('fotos:devolvidas', { ids: voltou });
  tirou.forEach((id) => io.emit('foto:removida', { id }));
  if (mexeuAjustes) io.emit('ajustes:mudou', ajustes);
  io.emit('telao:comando', { acao: 'sincronizar' });

  console.log('[painel] salvou: ' + tirou.length + ' fora do telao, '
    + voltou.length + ' de volta' + (mexeuAjustes ? ', ajustes novos' : ''));
  res.json({
    ok: true, ajustes, tirou: tirou.length, voltou: voltou.length, telas: telasVivas(),
  });
});

// ------------------------------------------------- esconder/devolver em lote
app.post('/api/painel/fotos/lote', exigirSenha, (req, res) => {
  const { ids, acao } = req.body || {};
  if (!Array.isArray(ids) || !ids.length) {
    return res.status(400).json({ ok: false, erro: 'Nenhuma foto escolhida.' });
  }
  const mexidas = [];
  for (const id of ids) {
    const mudou = acao === 'devolver' ? storage.reexibir(id) : storage.ocultar(id);
    if (mudou) mexidas.push(id);
  }
  if (acao === 'devolver') io.emit('fotos:devolvidas', { ids: mexidas });
  else mexidas.forEach((id) => io.emit('foto:removida', { id }));
  console.log(`[painel] ${acao === 'devolver' ? 'devolveu' : 'tirou'} ${mexidas.length} foto(s)`);
  res.json({ ok: true, mexidas: mexidas.length });
});

// -------------------------------------------------- baixar as escolhidas
app.get('/api/painel/zip', exigirSenha, (req, res) => {
  const ids = String(req.query.ids || '').split(',').filter(Boolean);
  const arquivos = (ids.length
    ? ids.map(storage.caminhoDe)
    : storage.listarTudo().map((f) => storage.caminhoDe(f.id))
  ).filter(Boolean);

  if (!arquivos.length) return res.status(404).send('Nenhuma foto para baixar.');

  const nome = `fotos-jess-burger-${new Date().toISOString().slice(0, 10)}.zip`;
  res.attachment(nome);
  const zip = archiver('zip', { zlib: { level: 6 } });
  zip.on('error', (erro) => {
    console.error('[painel] zip falhou:', erro.message);
    res.destroy();
  });
  zip.pipe(res);
  arquivos.forEach((a) => zip.file(a.caminho, { name: a.nome }));
  zip.finalize();
  console.log(`[painel] zip com ${arquivos.length} foto(s)`);
});

// ------------------------------------------- registro dos consentimentos
app.get('/api/painel/consentimentos.csv', exigirSenha, (_req, res) => {
  const linhas = storage.consentimentos();
  const cabecalho = 'id,arquivo,tirada_em,aceitou_termo,aceito_em,versao_do_termo,no_telao,pode_publicar';
  const corpo = linhas.map((l) => [
    l.id, l.arquivo, l.criada_em, l.consentiu ? 'sim' : 'nao',
    l.consentida_em || '', l.versao_termo || '', l.oculta ? 'nao' : 'sim',
    l.publicar ? 'sim' : 'nao',
  ].join(','));
  res.attachment(`consentimentos-${new Date().toISOString().slice(0, 10)}.csv`);
  res.type('text/csv').send([cabecalho, ...corpo].join('\n'));
});

// ------------------------------------------------- resumo de uso da casa
app.get('/api/painel/resumo', exigirSenha, (_req, res) => {
  res.json({ ok: true, resumo: storage.resumo() });
});

// ------------------------------------------------- controle do telão ao vivo
const ACOES = ['pausar', 'seguir', 'pular', 'mostrarCodigo', 'fecharCodigo',
  'recarregar', 'sincronizar'];
app.post('/api/painel/telao', exigirSenha, (req, res) => {
  const { acao, id } = req.body || {};
  if (acao === 'fixar') {
    io.emit('telao:comando', { acao: 'fixar', id });
  } else if (ACOES.includes(acao)) {
    io.emit('telao:comando', { acao });
  } else {
    return res.status(400).json({ ok: false, erro: 'Ação desconhecida.' });
  }
  console.log(`[painel] telão: ${acao}${id ? ' ' + id : ''}`);
  res.json({ ok: true });
});

// ------------------------------------------------------------------- socket
/* A contagem de telas nao vem mais daqui. Conectar e cair sao dois
   instantes; o que o dono precisa saber e se o telao esta de pe agora.
   Quem responde isso e o ponto batido em /api/presenca, que o totem manda
   de cinco em cinco segundos tenha socket ou nao. */
io.on('connection', (socket) => {
  const tela = socket.handshake.query.tela || 'desconhecida';
  console.log(`[socket] ${tela} conectou (${io.engine.clientsCount} online)`);
  socket.on('disconnect', () => {
    console.log(`[socket] ${tela} saiu (${io.engine.clientsCount} online)`);
  });
});

app.use((_req, res) => res.status(404).send('Pagina nao encontrada.'));

/* Porta ocupada e o erro mais provavel na casa: alguem ja abriu o
   programa e clicou de novo. Sem isto, a janela preta cospe uma pilha de
   stack trace que nao ajuda ninguem. */
servidor.on('error', (erro) => {
  if (erro.code === 'EADDRINUSE') {
    console.log('');
    console.log(`  O programa ja esta aberto (porta ${config.PORT} em uso).`);
    console.log('  Procure a outra janela preta, ou feche-a e abra de novo.');
    console.log('');
    console.log(`  Telao   ->  http://localhost:${config.PORT}/totem/`);
    console.log(`  Painel  ->  http://localhost:${config.PORT}/painel/`);
    console.log('');
  } else {
    console.log('');
    console.log(`  Nao consegui subir o sistema: ${erro.message}`);
    console.log('');
  }
  if (config.EMPACOTADO) {
    console.log('  Feche esta janela quando terminar de ler.');
    setTimeout(() => process.exit(1), 60000);
  } else {
    process.exit(1);
  }
});

servidor.listen(config.PORT, '0.0.0.0', () => {
  const esquema = temCertificado ? 'https' : 'http';
  console.log('');
  console.log(`  ${config.NOME_EVENTO}`);
  console.log('  --------------------------------------------------');
  console.log(`  Totem   ->  ${esquema}://localhost:${config.PORT}/totem/`);
  console.log(`  Cabine  ->  ${config.PUBLIC_URL}/cabine   (vai dentro do QR Code)`);
  console.log(`  Painel  ->  ${esquema}://localhost:${config.PORT}/painel/`);
  console.log(`  Fotos   ->  ${storage.total()} no slide`);
  if (!temCertificado && !/^https:/.test(config.PUBLIC_URL)) {
    console.log('');
    console.log('  AVISO: sem HTTPS o celular nao libera a camera pela rede local.');
    console.log('         Rode "npm run certificado" ou use um tunel https.');
  }
  console.log('');

  /* Empacotado, o programa e o totem: abrir o navegador no telao e parte
     de "dar dois cliques e funcionar". Rodando pelo codigo nao abre nada,
     para nao atrapalhar quem esta desenvolvendo. */
  if (config.EMPACOTADO && !process.env.NAO_ABRIR) abrirNoNavegador(
    `${esquema}://localhost:${config.PORT}/totem/`
  );
});

function abrirNoNavegador(endereco) {
  const { spawn } = require('child_process');
  const comando = process.platform === 'win32'
    ? ['cmd', ['/c', 'start', '""', endereco]]
    : process.platform === 'darwin'
      ? ['open', [endereco]]
      : ['xdg-open', [endereco]];
  try {
    spawn(comando[0], comando[1], { detached: true, stdio: 'ignore' }).unref();
  } catch (_) {
    console.log(`  (abra o telao no navegador: ${endereco})`);
  }
}
