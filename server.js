'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const express = require('express');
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
const io = new Server(servidor, { cors: { origin: '*' } });

storage.abrir();

app.disable('x-powered-by');
app.use(express.json({ limit: `${config.TAMANHO_MAX_MB + 4}mb` }));

// ---------------------------------------------------------------- estaticos
app.use('/fotos', express.static(config.PASTA_FOTOS, { maxAge: '7d', index: false }));
app.use('/assets', express.static(path.join(__dirname, 'public', 'assets'), { maxAge: '1d' }));
app.use('/totem', express.static(path.join(__dirname, 'public', 'totem')));
app.use('/cabine', express.static(path.join(__dirname, 'public', 'cabine')));
app.use('/painel', express.static(path.join(__dirname, 'public', 'painel')));

app.get('/favicon.ico', (_req, res) =>
  res.sendFile(path.join(__dirname, 'public', 'assets', 'favicon.png'))
);

// totem e a tela principal: quem abre a raiz cai nele
app.get('/', (_req, res) => res.redirect('/totem/'));

// ---------------------------------------------------------------------- api
app.get('/api/config', async (_req, res) => {
  const qr = await qrDaCabine();
  res.json({
    nomeEvento: config.NOME_EVENTO,
    instagram: config.INSTAGRAM,
    segundosPorFoto: config.SEGUNDOS_POR_FOTO,
    versaoTermo: config.VERSAO_TERMO,
    urlCabine: qr.destino,
    qrSvg: qr.svg,
  });
});

// o telão roda o acervo inteiro, não só as fotos do dia
app.get('/api/fotos', (_req, res) => {
  res.json({ total: storage.total(), fotos: storage.listar() });
});

app.post('/api/fotos', (req, res) => {
  try {
    const { imagem, efeito, consentiu, versaoTermo } = req.body || {};
    const foto = storage.salvarFoto(imagem, { efeito, consentiu, versaoTermo });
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

app.get('/api/painel/fotos', exigirSenha, (_req, res) => {
  res.json({ total: storage.total(), fotos: storage.listarTudo() });
});

// o painel tira do telão, não apaga: o arquivo e o consentimento continuam
app.delete('/api/painel/fotos/:id', exigirSenha, (req, res) => {
  const ocultou = storage.ocultar(req.params.id);
  if (!ocultou) return res.status(404).json({ ok: false, erro: 'Foto nao encontrada.' });
  io.emit('foto:removida', { id: req.params.id });
  console.log(`[painel] foto ${req.params.id} saiu do telao (arquivo mantido)`);
  res.json({ ok: true });
});

// ------------------------------------------------------------------- socket
io.on('connection', (socket) => {
  const tela = socket.handshake.query.tela || 'desconhecida';
  console.log(`[socket] ${tela} conectou (${io.engine.clientsCount} online)`);
  socket.on('disconnect', () => {
    console.log(`[socket] ${tela} saiu (${io.engine.clientsCount} online)`);
  });
});

app.use((_req, res) => res.status(404).send('Pagina nao encontrada.'));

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
});
