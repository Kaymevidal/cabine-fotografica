'use strict';

/**
 * Uma função só para a API inteira.
 *
 * Na Vercel cada arquivo em /api vira uma função separada, com memória
 * própria. Se o painel guardasse os ajustes numa função e o telão lesse
 * de outra, nada bateria. Então tudo entra aqui e o vercel.json manda
 * /api/config, /api/fotos e /api/painel/* para este mesmo arquivo.
 *
 * Isto é a demonstração na web: as fotos ficam na memória e somem quando
 * a função esfria. No sistema instalado na casa, elas ficam em SQLite no
 * disco do totem e o aviso de foto nova vai por WebSocket.
 */

const crypto = require('crypto');
const QRCode = require('qrcode');

const NOME_EVENTO = 'Natal no Jess Burger';
const NOME_CASA = 'Jess Burger';
const INSTAGRAM = '@jessburgerbr';
const VERSAO_TERMO = '2026-11-1';
const SENHA = 'jess2026';
const LIMITE = 12;

const chave = Symbol.for('natal.jess.estado');
if (!globalThis[chave]) {
  globalThis[chave] = {
    fotos: [],
    ajustes: {
      // fade corte deslizar empurrar zoom cortina cartao estouro subir
      transicao: 'fade',
      segundosPorFoto: 6,
      ordem: 'recentes',
      segundosCortina: 25,
      mostrarRecem: true,
    },
    comando: null,
  };
}
const estado = globalThis[chave];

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
    ajustes: estado.ajustes,
  });
}

function fotos(req, res) {
  const id = (req.query && req.query.id) || '';

  if (req.method === 'GET' && id) {
    const foto = estado.fotos.find((f) => f.id === id);
    if (!foto) return res.status(404).send('Foto nao encontrada.');
    res.setHeader('Content-Type', foto.tipo);
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    return res.status(200).send(foto.buffer);
  }

  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    const lista = estado.fotos.filter((f) => !f.oculta).map(leve);
    return res.status(200).json({
      total: lista.length,
      fotos: lista,
      ajustes: estado.ajustes,
      // o comando vale por pouco tempo: senão uma tela que abrisse depois
      // obedeceria a uma ordem dada meia hora antes
      comando: estado.comando && Date.now() - estado.comando.em < 15000
        ? estado.comando
        : null,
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

    const foto = {
      id: crypto.randomUUID(),
      tipo: casa[1].toLowerCase() === 'png' ? 'image/png' : 'image/jpeg',
      buffer,
      efeito: String(corpo.efeito || 'natural').slice(0, 40),
      criadaEm: new Date().toISOString(),
      oculta: false,
      consentida: new Date().toISOString(),
      publicar: Boolean(corpo.publicar),
      versaoTermo: String(corpo.versaoTermo || VERSAO_TERMO),
    };
    estado.fotos.unshift(foto);
    if (estado.fotos.length > LIMITE) estado.fotos.length = LIMITE;
    return res.status(201).json({ ok: true, foto: { id: foto.id } });
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ ok: false, erro: 'Metodo nao permitido.' });
}

function painel(req, res, sub) {
  if (!autorizado(req)) return res.status(401).json({ ok: false, erro: 'Senha incorreta.' });
  res.setHeader('Cache-Control', 'no-store');

  if (sub === 'fotos' && req.method === 'GET') {
    const lista = estado.fotos.map(leve);
    return res.status(200).json({ total: lista.filter((f) => !f.oculta).length, fotos: lista });
  }

  if (sub === 'ajustes' && req.method === 'GET') {
    return res.status(200).json({ ok: true, ajustes: estado.ajustes, nomeCasa: NOME_CASA });
  }

  if (sub === 'ajustes' && req.method === 'PUT') {
    const novos = corpoDe(req);
    Object.keys(estado.ajustes).forEach((k) => {
      if (novos[k] !== undefined) estado.ajustes[k] = novos[k];
    });
    return res.status(200).json({ ok: true, ajustes: estado.ajustes });
  }

  if (sub === 'fotos/lote' && req.method === 'POST') {
    const { ids = [], acao } = corpoDe(req);
    let mexidas = 0;
    estado.fotos.forEach((f) => {
      if (!ids.includes(f.id)) return;
      f.oculta = acao !== 'devolver';
      mexidas += 1;
    });
    return res.status(200).json({ ok: true, mexidas });
  }

  if (sub === 'telao' && req.method === 'POST') {
    const { acao, id } = corpoDe(req);
    estado.comando = { acao, id, em: Date.now() };
    return res.status(200).json({ ok: true });
  }

  if (sub === 'resumo' && req.method === 'GET') {
    const porDia = {};
    const porEfeito = {};
    const porHora = {};
    estado.fotos.forEach((f) => {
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
        total: estado.fotos.length,
        noTelao: estado.fotos.filter((f) => !f.oculta).length,
        ocultas: estado.fotos.filter((f) => f.oculta).length,
        porDia: Object.entries(porDia).sort().map(([dia, n]) => ({ dia, n })),
        porEfeito: ordenado(porEfeito).map(([efeito, n]) => ({ efeito, n })),
        horaDePico: ordenado(porHora)[0] ? ordenado(porHora)[0][0] : null,
      },
    });
  }

  if (sub === 'consentimentos.csv' && req.method === 'GET') {
    const linhas = [['id', 'tirada_em', 'aceitou_termo', 'aceito_em', 'versao_do_termo', 'no_telao', 'pode_publicar']];
    estado.fotos.forEach((f) => {
      linhas.push([f.id, f.criadaEm, 'sim', f.consentida, f.versaoTermo,
        f.oculta ? 'nao' : 'sim', f.publicar ? 'sim' : 'nao']);
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="autorizacoes.csv"');
    return res.status(200).send(linhas.map((l) => l.join(',')).join('\n'));
  }

  if (sub === 'zip') {
    return res.status(501).json({
      ok: false,
      erro: 'O download em lote existe no sistema instalado, onde as fotos ficam em disco.',
    });
  }

  return res.status(404).json({ ok: false, erro: 'Rota nao encontrada.' });
}

/* ---------------------------------------------------------------- entrada */

module.exports = async (req, res) => {
  const rota = (req.query && req.query.rota) || 'fotos';
  try {
    if (rota === 'config') return await config(req, res);
    if (rota === 'painel') {
      const sub = String((req.query && req.query.sub) || '').replace(/^\/+/, '');
      return painel(req, res, sub);
    }
    return fotos(req, res);
  } catch (erro) {
    return res.status(500).json({ ok: false, erro: erro.message });
  }
};
