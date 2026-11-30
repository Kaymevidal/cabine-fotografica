'use strict';

/**
 * Onde as fotos ficam de verdade.
 *
 * A primeira versão desta demonstração guardava tudo na memória da função.
 * Na Vercel isso não é armazenamento nenhum: a plataforma recicla e
 * multiplica cópias da função, cada uma com a sua memória. Fotos de
 * clientes sumiram por causa disso — e o teto de 12 fotos por cópia
 * apagava as mais antigas mesmo sem reciclagem.
 *
 * Três modos, escolhidos pelas variáveis de ambiente que existirem:
 *
 *   DATABASE_URL           -> Postgres (Neon, Supabase, qualquer um).
 *                             Guarda foto, ajuste e presença. É o modo bom.
 *   BLOB_READ_WRITE_TOKEN  -> Vercel Blob. Imagem na CDN, resto num JSON.
 *   nenhuma                -> memória, e quem chama avisa na tela que as
 *                             fotos NÃO estão sendo guardadas.
 *
 * Sem variável nenhuma o módulo não finge que salvou.
 */

const URL_BANCO = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';

/* Duas geracoes do Vercel Blob convivem:
   - a antiga punha BLOB_READ_WRITE_TOKEN no ambiente e o SDK exigia ele;
   - a nova so publica BLOB_STORE_ID e a funcao se autentica sozinha, sem
     token estatico nenhum.
   Reconhecer so a primeira era o que mantinha isto em "memoria" mesmo com
   o store ja conectado ao projeto. */
const TOKEN_BLOB = process.env.BLOB_READ_WRITE_TOKEN || '';
const TEM_BLOB = Boolean(TOKEN_BLOB || process.env.BLOB_STORE_ID);

const TIPO = URL_BANCO ? 'postgres' : TEM_BLOB ? 'blob' : 'memoria';

/* Sem token, o SDK resolve a credencial sozinho: passar token vazio quebra. */
const comToken = (opcoes) => (TOKEN_BLOB ? { ...opcoes, token: TOKEN_BLOB } : opcoes);

/* Store privado e o certo aqui: foto de cliente nao deve ficar numa URL
   publica que qualquer um abre. O consentimento que a pessoa assinou fala
   em telao e, se ela marcar, Instagram — nao em link aberto na internet.
   Quem tiver um store publico pode trocar com BLOB_ACESSO=public. */
const ACESSO = process.env.BLOB_ACESSO === 'public' ? 'public' : 'private';

const AJUSTES_PADRAO = {
  // fade corte deslizar empurrar zoom cortina cartao estouro subir
  transicao: 'fade',
  segundosPorFoto: 6,
  ordem: 'recentes',
  segundosCortina: 25,
  mostrarRecem: true,
};

const VALIDADE_PRESENCA = 15000;

/* Sem banco a lista tem de caber na memória de uma cópia da função. Com
   banco não há teto: apagar foto de cliente para caber num limite é
   justamente o que não pode acontecer. */
const LIMITE_MEMORIA = 12;

/* ========================================================== postgres */

let pg = null;
let preparado = null;

/* Neon e Supabase exigem TLS e entregam certificado da cadeia deles; em
   serverless não há CA local para validar, então basta cifrar. Um Postgres
   na própria máquina normalmente nem fala TLS, e aí pedir SSL derruba a
   conexão com "the server does not support SSL connections". */
const LOCAL = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(URL_BANCO)
  || /[?&]sslmode=disable/.test(URL_BANCO);

function cliente() {
  if (!pg) pg = require('pg');
  return new pg.Client({
    connectionString: URL_BANCO,
    ssl: LOCAL ? false : { rejectUnauthorized: false },
  });
}

const ESQUEMA = `
  CREATE TABLE IF NOT EXISTS fotos (
    id            TEXT PRIMARY KEY,
    tipo          TEXT NOT NULL,
    imagem        BYTEA NOT NULL,
    efeito        TEXT NOT NULL DEFAULT 'natural',
    criada_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
    oculta        BOOLEAN NOT NULL DEFAULT false,
    publicar      BOOLEAN NOT NULL DEFAULT false,
    consentida_em TIMESTAMPTZ,
    versao_termo  TEXT
  );
  CREATE INDEX IF NOT EXISTS fotos_criada_em ON fotos (criada_em DESC);
  CREATE TABLE IF NOT EXISTS ajustes (
    chave TEXT PRIMARY KEY,
    valor JSONB NOT NULL
  );
  CREATE TABLE IF NOT EXISTS presencas (
    id        TEXT PRIMARY KEY,
    tela      TEXT NOT NULL,
    vista_em  TIMESTAMPTZ NOT NULL DEFAULT now()
  );
`;

/** roda uma consulta numa conexão própria; em serverless isso é o normal */
async function sql(texto, valores = []) {
  const c = cliente();
  await c.connect();
  try {
    return await c.query(texto, valores);
  } finally {
    await c.end().catch(() => {});
  }
}

/** cria as tabelas na primeira chamada da cópia da função */
function preparar() {
  if (!preparado) {
    preparado = sql(ESQUEMA).catch((erro) => {
      preparado = null;              // deixa tentar de novo no próximo pedido
      throw erro;
    });
  }
  return preparado;
}

/* ============================================================== blob */

let blobSdk = null;
const cacheBlob = { em: 0, estado: null, url: '' };
const CAMINHO_ESTADO = 'estado.json';

function sdk() {
  if (!blobSdk) blobSdk = require('@vercel/blob');
  return blobSdk;
}

async function lerBlob({ fresco = false } = {}) {
  if (!fresco && cacheBlob.estado && Date.now() - cacheBlob.em < 1000) return cacheBlob.estado;
  const vazio = { ajustes: { ...AJUSTES_PADRAO }, fotos: [], presencas: {} };
  try {
    /* get() em vez de fetch na URL: num store privado a URL sozinha nao
       abre, e useCache: false garante a lista de agora, nao a de ha pouco. */
    const r = await sdk().get(CAMINHO_ESTADO, comToken({ access: ACESSO, useCache: false }));
    /* 304 vem sem corpo (stream nulo): nada mudou desde a ultima leitura.
       Sem este desvio a leitura estourava com "reading 'stream' of null". */
    if (!r || !r.stream) {
      if (cacheBlob.estado) { cacheBlob.em = Date.now(); return cacheBlob.estado; }
      cacheBlob.estado = vazio;
      cacheBlob.em = Date.now();
      return vazio;
    }
    const texto = await new Response(r.stream).text();
    const lido = JSON.parse(texto);
    cacheBlob.estado = {
      ajustes: { ...AJUSTES_PADRAO, ...(lido.ajustes || {}) },
      fotos: Array.isArray(lido.fotos) ? lido.fotos : [],
      presencas: lido.presencas || {},
    };
    cacheBlob.em = Date.now();
    return cacheBlob.estado;
  } catch (erro) {
    // ainda nao existe estado.json: acervo vazio, nao e erro
    if (/not ?found/i.test(erro.message || '')) {
      cacheBlob.estado = vazio;
      cacheBlob.em = Date.now();
      return vazio;
    }
    if (cacheBlob.estado) return cacheBlob.estado;   // nao apaga a galeria por uma leitura ruim
    throw erro;
  }
}

async function gravarBlob(estado) {
  const { url } = await sdk().put(CAMINHO_ESTADO, JSON.stringify(estado), comToken({
    access: ACESSO,
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 0,
  }));
  cacheBlob.url = url;
  cacheBlob.estado = estado;
  cacheBlob.em = Date.now();
}

/* ============================================================ memória */

const chaveMemoria = Symbol.for('natal.jess.estado');
if (!globalThis[chaveMemoria]) {
  globalThis[chaveMemoria] = {
    ajustes: { ...AJUSTES_PADRAO },
    fotos: [],
    presencas: {},
  };
}
const memoria = globalThis[chaveMemoria];

/* =========================================================== fachada */

const semBytes = (f) => ({
  id: f.id,
  efeito: f.efeito,
  criadaEm: f.criadaEm,
  oculta: Boolean(f.oculta),
  publicar: Boolean(f.publicar),
  consentidaEm: f.consentidaEm || null,
  versaoTermo: f.versaoTermo || null,
});

async function listar() {
  if (TIPO === 'postgres') {
    await preparar();
    const { rows } = await sql(
      `SELECT id, efeito, criada_em, oculta, publicar, consentida_em, versao_termo
         FROM fotos ORDER BY criada_em DESC`
    );
    return rows.map((l) => ({
      id: l.id,
      efeito: l.efeito,
      criadaEm: new Date(l.criada_em).toISOString(),
      oculta: l.oculta,
      publicar: l.publicar,
      consentidaEm: l.consentida_em ? new Date(l.consentida_em).toISOString() : null,
      versaoTermo: l.versao_termo,
    }));
  }
  if (TIPO === 'blob') return (await lerBlob()).fotos.map(semBytes);
  return memoria.fotos.map(semBytes);
}

async function inserir(foto) {
  if (TIPO === 'postgres') {
    await preparar();
    await sql(
      `INSERT INTO fotos (id, tipo, imagem, efeito, criada_em, oculta, publicar,
                          consentida_em, versao_termo)
       VALUES ($1,$2,$3,$4,$5,false,$6,$7,$8)`,
      [foto.id, foto.tipo, foto.buffer, foto.efeito, foto.criadaEm,
        foto.publicar, foto.consentidaEm, foto.versaoTermo],
    );
    return;
  }
  if (TIPO === 'blob') {
    const extensao = foto.tipo === 'image/png' ? 'png' : 'jpg';
    const caminho = `fotos/${foto.id}.${extensao}`;
    const { url } = await sdk().put(caminho, foto.buffer, comToken({
      access: ACESSO,
      addRandomSuffix: false,
      contentType: foto.tipo,
    }));
    // relê na hora de gravar: duas pessoas tirando foto ao mesmo tempo é o
    // caso normal numa fila de totem, e a segunda não pode apagar a primeira
    const estado = await lerBlob({ fresco: true });
    estado.fotos.unshift({ ...semBytes(foto), url, caminho, tipo: foto.tipo });
    await gravarBlob(estado);
    return;
  }
  memoria.fotos.unshift({ ...foto });
  if (memoria.fotos.length > LIMITE_MEMORIA) memoria.fotos.length = LIMITE_MEMORIA;
}

/** devolve { buffer, tipo } ou null; no Blob devolve { redirecionar } */
async function imagem(id) {
  if (TIPO === 'postgres') {
    await preparar();
    const { rows } = await sql('SELECT tipo, imagem FROM fotos WHERE id = $1', [id]);
    if (!rows.length) return null;
    return { buffer: rows[0].imagem, tipo: rows[0].tipo };
  }
  if (TIPO === 'blob') {
    const achada = (await lerBlob()).fotos.find((f) => f.id === id);
    if (!achada) return null;
    // store publico: deixa a tela buscar na CDN, sem passar pela funcao
    if (ACESSO === 'public') return { redirecionar: achada.url };
    const r = await sdk().get(achada.caminho || achada.url,
      comToken({ access: ACESSO, useCache: false }));
    if (!r || !r.stream) return null;
    const bytes = Buffer.from(await new Response(r.stream).arrayBuffer());
    return { buffer: bytes, tipo: achada.tipo || 'image/jpeg' };
  }
  const f = memoria.fotos.find((x) => x.id === id);
  return f ? { buffer: f.buffer, tipo: f.tipo } : null;
}

/** sempre bytes, qualquer que seja o armazenamento — usado pelo zip */
async function bytesDaFoto(id) {
  const achada = await imagem(id);
  if (!achada) return null;
  if (achada.buffer) return { buffer: achada.buffer, tipo: achada.tipo };
  // store publico: a imagem mora numa URL aberta, entao basta buscar
  const r = await fetch(achada.redirecionar);
  if (!r.ok) return null;
  return { buffer: Buffer.from(await r.arrayBuffer()), tipo: 'image/jpeg' };
}

async function ajustes() {
  if (TIPO === 'postgres') {
    await preparar();
    const { rows } = await sql('SELECT chave, valor FROM ajustes');
    const guardados = {};
    rows.forEach((l) => { guardados[l.chave] = l.valor; });
    return { ...AJUSTES_PADRAO, ...guardados };
  }
  if (TIPO === 'blob') return (await lerBlob()).ajustes;
  return memoria.ajustes;
}

async function guardarAjustes(parcial) {
  const limpos = {};
  Object.keys(AJUSTES_PADRAO).forEach((k) => {
    if (parcial[k] !== undefined) limpos[k] = parcial[k];
  });
  if (!Object.keys(limpos).length) return ajustes();

  if (TIPO === 'postgres') {
    await preparar();
    for (const [chave, valor] of Object.entries(limpos)) {
      await sql(
        `INSERT INTO ajustes (chave, valor) VALUES ($1, $2::jsonb)
         ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`,
        [chave, JSON.stringify(valor)],
      );
    }
    return ajustes();
  }
  if (TIPO === 'blob') {
    const estado = await lerBlob({ fresco: true });
    Object.assign(estado.ajustes, limpos);
    await gravarBlob(estado);
    return estado.ajustes;
  }
  Object.assign(memoria.ajustes, limpos);
  return memoria.ajustes;
}

/** o Salvar do painel: fotos e ajustes de uma vez */
async function aplicar({ ajustes: novos, ocultar = [], devolver = [] }) {
  let tirou = 0;
  let voltou = 0;

  if (TIPO === 'postgres') {
    await preparar();
    if (devolver.length) {
      const r = await sql('UPDATE fotos SET oculta = false WHERE id = ANY($1) AND oculta', [devolver]);
      voltou = r.rowCount;
    }
    if (ocultar.length) {
      const r = await sql('UPDATE fotos SET oculta = true WHERE id = ANY($1) AND NOT oculta', [ocultar]);
      tirou = r.rowCount;
    }
  } else if (TIPO === 'blob') {
    const estado = await lerBlob({ fresco: true });
    estado.fotos.forEach((f) => {
      if (devolver.includes(f.id) && f.oculta) { f.oculta = false; voltou += 1; }
      if (ocultar.includes(f.id) && !f.oculta) { f.oculta = true; tirou += 1; }
    });
    if (novos && Object.keys(novos).length) {
      Object.keys(AJUSTES_PADRAO).forEach((k) => {
        if (novos[k] !== undefined) estado.ajustes[k] = novos[k];
      });
    }
    await gravarBlob(estado);
    return { tirou, voltou, ajustes: estado.ajustes };
  } else {
    memoria.fotos.forEach((f) => {
      if (devolver.includes(f.id) && f.oculta) { f.oculta = false; voltou += 1; }
      if (ocultar.includes(f.id) && !f.oculta) { f.oculta = true; tirou += 1; }
    });
  }

  const finais = novos && Object.keys(novos).length
    ? await guardarAjustes(novos)
    : await ajustes();
  return { tirou, voltou, ajustes: finais };
}

/* ---------------------------------------------------------- presença */

async function baterPonto(id, tela) {
  if (!id) return;
  if (TIPO === 'postgres') {
    await preparar();
    await sql(
      `INSERT INTO presencas (id, tela, vista_em) VALUES ($1, $2, now())
       ON CONFLICT (id) DO UPDATE SET tela = EXCLUDED.tela, vista_em = now()`,
      [String(id), String(tela || 'desconhecida')],
    );
    return;
  }
  const alvo = TIPO === 'blob' ? (await lerBlob({ fresco: true })) : memoria;
  alvo.presencas[String(id)] = { tela: tela || 'desconhecida', em: Date.now() };
  if (TIPO === 'blob') await gravarBlob(alvo);
}

async function telasVivas() {
  if (TIPO === 'postgres') {
    await preparar();
    const { rows } = await sql(
      `WITH limpeza AS (
         DELETE FROM presencas WHERE vista_em < now() - interval '15 seconds'
       )
       SELECT count(*)::int AS n FROM presencas
        WHERE tela = 'totem' AND vista_em >= now() - interval '15 seconds'`,
    );
    return rows[0] ? rows[0].n : 0;
  }
  const alvo = TIPO === 'blob' ? (await lerBlob()) : memoria;
  const corte = Date.now() - VALIDADE_PRESENCA;
  let n = 0;
  for (const id of Object.keys(alvo.presencas)) {
    const ponto = alvo.presencas[id];
    if (ponto.em < corte) delete alvo.presencas[id];
    else if (ponto.tela === 'totem') n += 1;
  }
  return n;
}

/* ------------------------------------------------------- diagnóstico */

async function saude() {
  const base = {
    armazenamento: TIPO,
    acesso: TIPO === 'blob' ? ACESSO : undefined,
    guarda_de_verdade: TIPO !== 'memoria',
    /* Só os NOMES das variáveis que a função enxerga — nunca os valores.
       Serve para descobrir, de fora, se o token do armazenamento chegou
       mesmo e com que nome, em vez de ficar adivinhando pelo painel. */
    variaveis_vistas: Object.keys(process.env)
      .filter((k) => /BLOB|POSTGRES|DATABASE|NEON|SUPABASE/i.test(k))
      .sort(),
  };
  if (TIPO === 'memoria') {
    base.aviso = 'As fotos NAO estao sendo guardadas: vivem na memoria da funcao '
      + 'e somem a cada deploy ou reciclagem. Ligue um Postgres (DATABASE_URL) '
      + 'ou um Blob store (BLOB_READ_WRITE_TOKEN) ao projeto.';
    return base;
  }
  try {
    const lista = await listar();
    base.fotos_guardadas = lista.length;
    base.ok = true;
  } catch (erro) {
    base.ok = false;
    base.erro = erro.message;
  }
  return base;
}

/* Existir variavel nao prova que grava. Isto grava um arquivinho, le de
   volta e compara: e a unica resposta honesta para "esta guardando?". */
async function provaDeEscrita() {
  if (TIPO === 'memoria') return { ok: false, motivo: 'sem armazenamento ligado' };
  const marca = `prova-${Date.now()}`;
  try {
    if (TIPO === 'blob') {
      await sdk().put('prova.txt', marca, comToken({
        access: ACESSO,
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: 'text/plain',
        cacheControlMaxAge: 0,
      }));
      const r = await sdk().get('prova.txt', comToken({ access: ACESSO, useCache: false }));
      const lido = r && r.stream ? await new Response(r.stream).text() : '(sem corpo)';
      return { ok: lido === marca, acesso: ACESSO, escrito: marca, lido };
    }
    await preparar();
    await sql('INSERT INTO ajustes (chave, valor) VALUES ($1, $2::jsonb) '
      + 'ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor',
    ['prova', JSON.stringify(marca)]);
    const { rows } = await sql("SELECT valor FROM ajustes WHERE chave = 'prova'");
    return { ok: rows.length > 0 && rows[0].valor === marca, escrito: marca };
  } catch (erro) {
    return { ok: false, erro: erro.message };
  }
}

module.exports = {
  TIPO,
  bytesDaFoto,
  provaDeEscrita,
  AJUSTES_PADRAO,
  listar,
  inserir,
  imagem,
  ajustes,
  guardarAjustes,
  aplicar,
  baterPonto,
  telasVivas,
  saude,
};
