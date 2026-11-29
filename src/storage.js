'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require('./sqlite');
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

/**
 * Quem ja rodava a versao antiga tem tudo em "fotos/". A pasta passou a
 * se chamar "Fotos Natal" e fica junto do executavel; mover o conteudo e
 * obrigacao do programa, nao tarefa do dono da casa. Copia em vez de
 * mover: se algo der errado no meio, o original continua la.
 */
function trazerDaPastaAntiga() {
  const antiga = config.PASTA_ANTIGA;
  const nova = config.PASTA_FOTOS;
  if (!antiga || antiga === nova) return;
  if (!fs.existsSync(path.join(antiga, 'natal.db'))) return;
  if (fs.existsSync(path.join(nova, 'natal.db'))) return;   // ja migrado

  let copiados = 0;
  for (const nome of fs.readdirSync(antiga)) {
    const origem = path.join(antiga, nome);
    if (!fs.statSync(origem).isFile()) continue;
    fs.copyFileSync(origem, path.join(nova, nome));
    copiados += 1;
  }
  console.log(`[banco] ${copiados} arquivo(s) trazidos de "fotos" para "${path.basename(nova)}"`);
  console.log('[banco] a pasta antiga continua ali; apague quando quiser');
}

function abrir() {
  garantirPasta();
  trazerDaPastaAntiga();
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
      versao_termo  TEXT,
      publicar      INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_fotos_ordem ON fotos (oculta, criada_em);

    CREATE TABLE IF NOT EXISTS ajustes (
      chave TEXT PRIMARY KEY,
      valor TEXT NOT NULL
    );
  `);

  // banco de uma versão anterior ganha a coluna nova sem perder registro
  const colunas = bd.prepare('PRAGMA table_info(fotos)').all().map((c) => c.name);
  if (!colunas.includes('publicar')) {
    bd.exec('ALTER TABLE fotos ADD COLUMN publicar INTEGER NOT NULL DEFAULT 0');
  }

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
  ).all().map((l) => ({ ...paraFora(l), publicar: Boolean(l.publicar) }));
}

/** o acervo inteiro para o painel, com a marca de quem está fora do telão */
function listarTudo() {
  return bd.prepare('SELECT * FROM fotos ORDER BY criada_em DESC').all()
    .map((l) => ({
      ...paraFora(l),
      oculta: Boolean(l.oculta),
      publicar: Boolean(l.publicar),
    }));
}

function total() {
  return bd.prepare('SELECT COUNT(*) AS n FROM fotos WHERE oculta = 0').get().n;
}

/**
 * Grava a foto do celular.
 * @param {string} dataUrl  data:image/jpeg;base64,...
 * @param {object} extras   { efeito, consentiu, publicar, versaoTermo }
 *
 * São duas decisões separadas: `consentiu` é o termo de privacidade, sem o
 * qual a foto não entra; `publicar` é a autorização para a casa usar a
 * imagem no Instagram, que a pessoa pode recusar e ainda assim participar.
 */
function salvarFoto(dataUrl, extras = {}) {
  const casa = /^data:image\/(jpeg|jpg|png);base64,(.+)$/i.exec(String(dataUrl || '').trim());
  if (!casa) {
    const erro = new Error('Imagem inválida: esperado data URL JPEG ou PNG.');
    erro.status = 400;
    throw erro;
  }

  // sem aceitar o termo a foto não entra; publicar é decisão à parte
  if (!extras.consentiu) {
    const erro = new Error('Falta o aceite do termo.');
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
    INSERT INTO fotos (id, arquivo, efeito, criada_em, oculta, consentiu, consentida_em, versao_termo, publicar)
    VALUES (?, ?, ?, ?, 0, 1, ?, ?, ?)
  `).run(id, arquivo, String(extras.efeito || 'natural').slice(0, 40), criadaEm,
         criadaEm, String(extras.versaoTermo || config.VERSAO_TERMO),
         extras.publicar ? 1 : 0);

  return {
    id,
    arquivo,
    efeito: extras.efeito,
    criadaEm,
    publicar: Boolean(extras.publicar),
    url: `/fotos/${arquivo}`,
  };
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

/* ------------------------------------------------------------- ajustes --
   O que o painel muda e o telão obedece. Fica no banco para sobreviver a
   reinício da máquina no meio do evento.
   ----------------------------------------------------------------------- */

const AJUSTES_PADRAO = {
  // fade | corte | deslizar | empurrar | zoom | cortina | cartao | estouro | subir
  transicao: 'fade',
  segundosPorFoto: 6,
  ordem: 'recentes',        // recentes | antigas | aleatoria
  segundosCortina: 25,      // quanto tempo o QR fica na tela
  mostrarRecem: true,       // o selo "entrou agora"
};

function ajustes() {
  const linhas = bd.prepare('SELECT chave, valor FROM ajustes').all();
  const salvos = {};
  for (const l of linhas) {
    try { salvos[l.chave] = JSON.parse(l.valor); } catch (_) { salvos[l.chave] = l.valor; }
  }
  return { ...AJUSTES_PADRAO, ...salvos };
}

function guardarAjustes(novos = {}) {
  const inserir = bd.prepare(
    'INSERT INTO ajustes (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor'
  );
  const emLote = bd.transaction((itens) => {
    for (const [chave, valor] of itens) {
      if (!(chave in AJUSTES_PADRAO)) continue;        // só o que o telão entende
      inserir.run(chave, JSON.stringify(valor));
    }
  });
  emLote(Object.entries(novos));
  return ajustes();
}

/** caminho do arquivo no disco, para o download em lote */
function caminhoDe(id) {
  const linha = bd.prepare('SELECT arquivo FROM fotos WHERE id = ?').get(id);
  if (!linha) return null;
  const caminho = path.join(config.PASTA_FOTOS, linha.arquivo);
  return fs.existsSync(caminho) ? { caminho, nome: linha.arquivo } : null;
}

/** o que a casa precisa guardar como registro: quem autorizou e quando */
function consentimentos() {
  return bd.prepare(`
    SELECT id, arquivo, criada_em, consentiu, consentida_em, versao_termo, oculta, publicar
    FROM fotos ORDER BY criada_em DESC
  `).all();
}

/** números simples para a casa saber se valeu a pena */
function resumo() {
  const porDia = bd.prepare(`
    SELECT substr(criada_em, 1, 10) AS dia, COUNT(*) AS n
    FROM fotos GROUP BY dia ORDER BY dia DESC LIMIT 14
  `).all();
  const porEfeito = bd.prepare(`
    SELECT COALESCE(efeito, 'sem efeito') AS efeito, COUNT(*) AS n
    FROM fotos GROUP BY efeito ORDER BY n DESC
  `).all();
  const porHora = bd.prepare(`
    SELECT substr(criada_em, 12, 2) AS hora, COUNT(*) AS n
    FROM fotos GROUP BY hora ORDER BY n DESC LIMIT 1
  `).get();
  return {
    total: bd.prepare('SELECT COUNT(*) AS n FROM fotos').get().n,
    noTelao: total(),
    ocultas: bd.prepare('SELECT COUNT(*) AS n FROM fotos WHERE oculta = 1').get().n,
    porDia,
    porEfeito,
    horaDePico: porHora ? porHora.hora : null,
  };
}

module.exports = {
  abrir, listar, listarTudo, total, salvarFoto, ocultar, reexibir,
  ajustes, guardarAjustes, caminhoDe, consentimentos, resumo,
};
