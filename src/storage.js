'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require('better-sqlite3');
const config = require('./config');

/**
 * As fotos ficam em disco e os dados em SQLite, no mesmo lugar.
 * Nada é apagado automaticamente: o acervo cresce de evento em evento e o
 * telão roda todas as fotos já tiradas. Remover só pelo painel, e mesmo
 * assim a linha continua no banco marcada como oculta, para o registro do
 * consentimento não se perder.
 */

let bd = null;

function garantirPasta() {
  if (!fs.existsSync(config.PASTA_FOTOS)) {
    fs.mkdirSync(config.PASTA_FOTOS, { recursive: true });
  }
}

function abrir() {
  garantirPasta();
  bd = new Database(config.ARQUIVO_BANCO);
  bd.pragma('journal_mode = WAL');
  bd.exec(`
    CREATE TABLE IF NOT EXISTS fotos (
      id            TEXT PRIMARY KEY,
      arquivo       TEXT NOT NULL,
      efeito        TEXT,
      criada_em     TEXT NOT NULL,
      oculta        INTEGER NOT NULL DEFAULT 0,
      consentiu     INTEGER NOT NULL DEFAULT 0,
      consentida_em TEXT,
      versao_termo  TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_fotos_ordem ON fotos (oculta, criada_em);
  `);

  importarIndiceAntigo();
  return bd;
}

/** traz o indice.json das versões anteriores para dentro do banco, uma vez */
function importarIndiceAntigo() {
  const antigo = path.join(config.PASTA_FOTOS, 'indice.json');
  if (!fs.existsSync(antigo)) return;
  try {
    const lista = JSON.parse(fs.readFileSync(antigo, 'utf8'));
    const inserir = bd.prepare(`
      INSERT OR IGNORE INTO fotos (id, arquivo, efeito, criada_em, consentiu)
      VALUES (?, ?, ?, ?, 0)
    `);
    const emLote = bd.transaction((itens) => {
      for (const f of itens) {
        if (!f || !f.arquivo) continue;
        if (!fs.existsSync(path.join(config.PASTA_FOTOS, f.arquivo))) continue;
        inserir.run(f.id || crypto.randomUUID(), f.arquivo, f.efeito || null,
                    f.criadaEm || new Date().toISOString());
      }
    });
    emLote(Array.isArray(lista) ? lista : []);
    fs.renameSync(antigo, `${antigo}.importado`);
    console.log('[storage] indice.json antigo importado para o banco');
  } catch (erro) {
    console.error('[storage] não consegui importar o indice.json:', erro.message);
  }
}

const paraFora = (linha) => ({
  id: linha.id,
  arquivo: linha.arquivo,
  efeito: linha.efeito,
  criadaEm: linha.criada_em,
  url: `/fotos/${linha.arquivo}`,
});

/** todas as fotos visíveis, da mais nova para a mais velha */
function listar() {
  return bd.prepare(
    'SELECT * FROM fotos WHERE oculta = 0 ORDER BY criada_em DESC'
  ).all().map(paraFora);
}

function listarTudo() {
  return bd.prepare('SELECT * FROM fotos ORDER BY criada_em DESC').all().map(paraFora);
}

function total() {
  return bd.prepare('SELECT COUNT(*) AS n FROM fotos WHERE oculta = 0').get().n;
}

/**
 * Grava a foto do celular.
 * @param {string} dataUrl  data:image/jpeg;base64,...
 * @param {object} extras   { efeito, consentiu, versaoTermo }
 */
function salvarFoto(dataUrl, extras = {}) {
  const casa = /^data:image\/(jpeg|jpg|png);base64,(.+)$/i.exec(String(dataUrl || '').trim());
  if (!casa) {
    const erro = new Error('Imagem inválida: esperado data URL JPEG ou PNG.');
    erro.status = 400;
    throw erro;
  }

  // sem autorização de imagem a foto não entra
  if (!extras.consentiu) {
    const erro = new Error('Falta a autorização de uso de imagem.');
    erro.status = 403;
    throw erro;
  }

  const extensao = casa[1].toLowerCase() === 'png' ? 'png' : 'jpg';
  const buffer = Buffer.from(casa[2], 'base64');

  if (buffer.length > config.TAMANHO_MAX_MB * 1024 * 1024) {
    const erro = new Error(`Imagem acima de ${config.TAMANHO_MAX_MB} MB.`);
    erro.status = 413;
    throw erro;
  }
  if (buffer.length < 2048) {
    const erro = new Error('Imagem vazia ou corrompida.');
    erro.status = 400;
    throw erro;
  }

  garantirPasta();
  const id = crypto.randomUUID();
  const arquivo = `${Date.now()}-${id.slice(0, 8)}.${extensao}`;
  fs.writeFileSync(path.join(config.PASTA_FOTOS, arquivo), buffer);

  const criadaEm = new Date().toISOString();
  bd.prepare(`
    INSERT INTO fotos (id, arquivo, efeito, criada_em, oculta, consentiu, consentida_em, versao_termo)
    VALUES (?, ?, ?, ?, 0, 1, ?, ?)
  `).run(id, arquivo, String(extras.efeito || 'classico').slice(0, 40), criadaEm,
         criadaEm, String(extras.versaoTermo || config.VERSAO_TERMO));

  return { id, arquivo, efeito: extras.efeito, criadaEm, url: `/fotos/${arquivo}` };
}

/** o painel esconde a foto do telão; o arquivo e o registro continuam */
function ocultar(id) {
  const r = bd.prepare('UPDATE fotos SET oculta = 1 WHERE id = ? AND oculta = 0').run(id);
  return r.changes > 0;
}

function reexibir(id) {
  const r = bd.prepare('UPDATE fotos SET oculta = 0 WHERE id = ? AND oculta = 1').run(id);
  return r.changes > 0;
}

module.exports = { abrir, listar, listarTudo, total, salvarFoto, ocultar, reexibir };
