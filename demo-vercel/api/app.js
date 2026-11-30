'use strict';

/**
 * Uma função só para a API inteira.
 *
 * Na Vercel cada arquivo em /api vira uma função separada, com memória
 * própria. Se o painel guardasse os ajustes numa função e o telão lesse
 * de outra, nada bateria. Então tudo entra aqui e o vercel.json manda
 * /api/config, /api/fotos, /api/presenca, /api/diag e /api/painel/* para
 * este mesmo arquivo.
 *
 * Onde as fotos ficam é problema do armazem.js: Postgres quando existe
 * DATABASE_URL, Vercel Blob quando existe BLOB_READ_WRITE_TOKEN, memória
 * quando não existe nenhum dos dois — e nesse último caso toda resposta
 * carrega um aviso, porque memória não é armazenamento.
 */

const crypto = require('crypto');
const QRCode = require('qrcode');
const armazem = require('./armazem');

const NOME_EVENTO = 'Natal no Jess Burger';
const NOME_CASA = 'Jess Burger';
const INSTAGRAM = '@jessburgerbr';
const VERSAO_TERMO = '2026-11-1';
const SENHA = 'jess2026';

const leve = (f) => ({
  id: f.id,
  efeito: f.efeito,
  criadaEm: f.criadaEm,
  oculta: Boolean(f.oculta),
  publicar: Boolean(f.publicar),
  url: `/api/fotos?id=${encodeURIComponent(f.id)}`,
});

const autorizado = (req) =>
  (req.headers['x-senha'] || (req.query && req.query.senha) || '') === SENHA;

function corpoDe(req) {
  const c = req.body;
  if (!c) return {};
  return typeof c === 'string' ? JSON.parse(c) : c;
}

/* O aviso viaja em toda resposta de lista: o telão e o painel mostram na
   tela, para ninguém mais descobrir que perdeu foto depois do evento. */
const AVISO_MEMORIA = armazem.TIPO === 'memoria'
  ? 'As fotos nao estao sendo guardadas neste link: sem banco ligado elas '
    + 'vivem na memoria e somem a cada deploy. Use o sistema instalado no totem.'
  : null;

/* ------------------------------------------------------------------ rotas */

async function config(req, res) {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const destino = `https://${host}/cabine`;
  const qrSvg = await QRCode.toString(destino, {
    type: 'svg',
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#111111', light: '#ffffff' },
  });
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({
    nomeEvento: NOME_EVENTO,
    nomeCasa: NOME_CASA,
    instagram: INSTAGRAM,
    versaoTermo: VERSAO_TERMO,
    urlCabine: destino,
    qrSvg,
    ajustes: await armazem.ajustes(),
    avisoArmazenamento: AVISO_MEMORIA,
  });
}

async function fotos(req, res) {
  const id = (req.query && req.query.id) || '';

  if (req.method === 'GET' && id) {
    const achada = await armazem.imagem(id);
    if (!achada) return res.status(404).send('Foto nao encontrada.');
    if (achada.redirecionar) {
      // no Blob a imagem mora na CDN: melhor a tela buscar lá direto
      res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
      return res.redirect(308, achada.redirecionar);
    }
    res.setHeader('Content-Type', achada.tipo);
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    return res.status(200).send(achada.buffer);
  }

  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    const todas = await armazem.listar();
    const lista = todas.filter((f) => !f.oculta).map(leve);
    return res.status(200).json({
      total: lista.length,
      fotos: lista,
      ajustes: await armazem.ajustes(),
      avisoArmazenamento: AVISO_MEMORIA,
      // o comando vale por pouco tempo: senão uma tela que abrisse depois
      // obedeceria a uma ordem dada meia hora antes
      comando: comandoVivo(),
    });
  }

  if (req.method === 'POST') {
    res.setHeader('Cache-Control', 'no-store');
    const corpo = corpoDe(req);

    if (!corpo.consentiu) {
      return res.status(403).json({ ok: false, erro: 'Falta o aceite do termo.' });
    }

    const casa = /^data:image\/(jpeg|jpg|png);base64,(.+)$/i.exec(String(corpo.imagem || ''));
    if (!casa) return res.status(400).json({ ok: false, erro: 'Imagem invalida.' });

    const buffer = Buffer.from(casa[2], 'base64');
    if (buffer.length > 4 * 1024 * 1024) {
      return res.status(413).json({ ok: false, erro: 'Imagem muito grande.' });
    }

    const agora = new Date().toISOString();
    const foto = {
      id: crypto.randomUUID(),
      tipo: casa[1].toLowerCase() === 'png' ? 'image/png' : 'image/jpeg',
      buffer,
      efeito: String(corpo.efeito || 'natural').slice(0, 40),
      criadaEm: agora,
      oculta: false,
      consentidaEm: agora,
      publicar: Boolean(corpo.publicar),
      versaoTermo: String(corpo.versaoTermo || VERSAO_TERMO),
    };

    await armazem.inserir(foto);
    return res.status(201).json({
      ok: true,
      foto: { id: foto.id },
      guardada: armazem.TIPO !== 'memoria',
      avisoArmazenamento: AVISO_MEMORIA,
    });
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ ok: false, erro: 'Metodo nao permitido.' });
}

/* O comando do painel é efêmero por natureza: vale quinze segundos e não
   merece uma ida ao banco. Fica na memória da cópia mesmo — se a tela cair
   noutra cópia, o relógio de dois segundos resolve. */
const chaveComando = Symbol.for('natal.jess.comando');
if (!globalThis[chaveComando]) globalThis[chaveComando] = { atual: null };
const comandoVivo = () => {
  const c = globalThis[chaveComando].atual;
  return c && Date.now() - c.em < 15000 ? c : null;
};

async function presenca(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const { id, tela } = corpoDe(req);
  await armazem.baterPonto(id, tela);
  return res.status(200).json({ ok: true, telas: await armazem.telasVivas() });
}

/* Diagnóstico honesto: onde as fotos estão indo e se chegaram lá. */
async function diag(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const saude = await armazem.saude();
  // /api/diag?prova=1 grava de verdade e le de volta
  if (req.query && req.query.prova) saude.prova_de_escrita = await armazem.provaDeEscrita();
  return res.status(200).json(saude);
}

async function painel(req, res, sub) {
  if (!autorizado(req)) return res.status(401).json({ ok: false, erro: 'Senha incorreta.' });
  res.setHeader('Cache-Control', 'no-store');

  if (sub === 'fotos' && req.method === 'GET') {
    const todas = await armazem.listar();
    return res.status(200).json({
      total: todas.filter((f) => !f.oculta).length,
      fotos: todas.map(leve),
      telas: await armazem.telasVivas(),
      avisoArmazenamento: AVISO_MEMORIA,
    });
  }

  if (sub === 'ajustes' && req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      ajustes: await armazem.ajustes(),
      nomeCasa: NOME_CASA,
      telas: await armazem.telasVivas(),
      avisoArmazenamento: AVISO_MEMORIA,
    });
  }

  if (sub === 'ajustes' && req.method === 'PUT') {
    const ajustes = await armazem.guardarAjustes(corpoDe(req));
    return res.status(200).json({ ok: true, ajustes });
  }

  /* Salvar: o painel manda num pedido só tudo o que a pessoa mexeu, e o
     telão sincroniza de uma vez em vez de piscar a cada clique. */
  if (sub === 'aplicar' && req.method === 'POST') {
    const { ajustes: novos, ocultar = [], devolver = [] } = corpoDe(req);
    const r = await armazem.aplicar({ ajustes: novos, ocultar, devolver });
    globalThis[chaveComando].atual = { acao: 'sincronizar', em: Date.now() };
    return res.status(200).json({
      ok: true,
      ajustes: r.ajustes,
      tirou: r.tirou,
      voltou: r.voltou,
      telas: await armazem.telasVivas(),
    });
  }

  if (sub === 'fotos/lote' && req.method === 'POST') {
    const { ids = [], acao } = corpoDe(req);
    const r = await armazem.aplicar(
      acao === 'devolver' ? { devolver: ids } : { ocultar: ids }
    );
    return res.status(200).json({ ok: true, mexidas: r.tirou + r.voltou });
  }

  if (sub === 'telao' && req.method === 'POST') {
    const { acao, id } = corpoDe(req);
    globalThis[chaveComando].atual = { acao, id, em: Date.now() };
    return res.status(200).json({ ok: true });
  }

  if (sub === 'resumo' && req.method === 'GET') {
    const lista = await armazem.listar();
    const porDia = {};
    const porEfeito = {};
    const porHora = {};
    lista.forEach((f) => {
      const d = new Date(f.criadaEm);
      const dia = f.criadaEm.slice(0, 10);
      porDia[dia] = (porDia[dia] || 0) + 1;
      porEfeito[f.efeito] = (porEfeito[f.efeito] || 0) + 1;
      const h = String(d.getHours()).padStart(2, '0');
      porHora[h] = (porHora[h] || 0) + 1;
    });
    const ordenado = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]);
    return res.status(200).json({
      ok: true,
      resumo: {
        total: lista.length,
        noTelao: lista.filter((f) => !f.oculta).length,
        ocultas: lista.filter((f) => f.oculta).length,
        porDia: Object.entries(porDia).sort().map(([dia, n]) => ({ dia, n })),
        porEfeito: ordenado(porEfeito).map(([efeito, n]) => ({ efeito, n })),
        horaDePico: ordenado(porHora)[0] ? ordenado(porHora)[0][0] : null,
      },
    });
  }

  if (sub === 'consentimentos.csv' && req.method === 'GET') {
    const lista = await armazem.listar();
    const linhas = [['id', 'tirada_em', 'aceitou_termo', 'aceito_em', 'versao_do_termo',
      'no_telao', 'pode_publicar']];
    lista.forEach((f) => {
      linhas.push([f.id, f.criadaEm, 'sim', f.consentidaEm || '', f.versaoTermo || '',
        f.oculta ? 'nao' : 'sim', f.publicar ? 'sim' : 'nao']);
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="autorizacoes.csv"');
    return res.status(200).send(linhas.map((l) => l.join(',')).join('\n'));
  }

  /* Baixar as fotos. Antes isto respondia 501 — so existia no sistema
     instalado, onde as fotos ficam em disco. Agora que elas ficam num
     store de verdade, o zip e montado aqui e vai saindo enquanto e
     montado, sem juntar tudo na memoria da funcao antes. */
  if (sub === 'zip' && req.method === 'GET') {
    const pedidos = String((req.query && req.query.ids) || '').split(',').filter(Boolean);
    const todas = await armazem.listar();
    const escolhidas = pedidos.length
      ? todas.filter((f) => pedidos.includes(f.id))
      : todas;

    if (!escolhidas.length) {
      return res.status(404).json({ ok: false, erro: 'Nenhuma foto para baixar.' });
    }

    const archiver = require('archiver');
    const dia = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition',
      `attachment; filename="fotos-${NOME_CASA.toLowerCase().replace(/\s+/g, '-')}-${dia}.zip"`);

    const zip = archiver('zip', { zlib: { level: 1 } });   // JPEG ja vem comprimido
    zip.on('error', (erro) => {
      console.error('[painel] zip falhou:', erro.message);
      res.destroy();
    });
    zip.pipe(res);

    for (const foto of escolhidas) {
      const bytes = await armazem.bytesDaFoto(foto.id);
      if (!bytes) continue;
      const extensao = bytes.tipo === 'image/png' ? 'png' : 'jpg';
      const quando = foto.criadaEm.slice(0, 19).replace(/[:T]/g, '-');
      const marca = foto.publicar ? 'pode-publicar' : 'so-telao';
      zip.append(bytes.buffer, {
        name: `${quando}_${foto.efeito || 'natural'}_${marca}_${foto.id.slice(0, 8)}.${extensao}`,
      });
    }
    await zip.finalize();
    return undefined;
  }

  return res.status(404).json({ ok: false, erro: 'Rota nao encontrada.' });
}

/* ---------------------------------------------------------------- entrada */

module.exports = async (req, res) => {
  const rota = (req.query && req.query.rota) || 'fotos';
  try {
    if (rota === 'config') return await config(req, res);
    if (rota === 'presenca') return await presenca(req, res);
    if (rota === 'diag') return await diag(req, res);
    if (rota === 'painel') {
      const sub = String((req.query && req.query.sub) || '').replace(/^\/+/, '');
      return await painel(req, res, sub);
    }
    return await fotos(req, res);
  } catch (erro) {
    console.error('[api]', rota, erro.message);
    return res.status(500).json({ ok: false, erro: erro.message });
  }
};
