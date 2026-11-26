'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('./config');

/**
 * Guarda as fotos em disco (pasta /fotos) e os metadados num indice.json.
 * Sem banco de dados: o totem roda sozinho, sem instalar nada a mais.
 */

let indice = [];

function garantirPasta() {
  if (!fs.existsSync(config.PASTA_FOTOS)) {
    fs.mkdirSync(config.PASTA_FOTOS, { recursive: true });
  }
}

function carregar() {
  garantirPasta();
  try {
    if (fs.existsSync(config.ARQUIVO_INDICE)) {
      const dados = JSON.parse(fs.readFileSync(config.ARQUIVO_INDICE, 'utf8'));
      // descarta registro cuja imagem foi apagada na mao
      indice = (Array.isArray(dados) ? dados : []).filter((f) =>
        fs.existsSync(path.join(config.PASTA_FOTOS, f.arquivo))
      );
    }
  } catch (erro) {
    console.error('[storage] indice.json ilegivel, comecando vazio:', erro.message);
    indice = [];
  }
  salvar();
  return indice;
}

function salvar() {
  garantirPasta();
  fs.writeFileSync(config.ARQUIVO_INDICE, JSON.stringify(indice, null, 2));
}

function listar(limite = config.MAX_FOTOS_SLIDE) {
  return indice.slice(0, limite).map((f) => ({ ...f, url: `/fotos/${f.arquivo}` }));
}

function total() {
  return indice.length;
}

/**
 * Recebe o dataURL do canvas do celular e grava como JPEG.
 * @param {string} dataUrl  data:image/jpeg;base64,...
 * @param {object} extras   { efeito, apelido }
 */
function salvarFoto(dataUrl, extras = {}) {
  const casamento = /^data:image\/(jpeg|jpg|png);base64,(.+)$/i.exec(String(dataUrl || '').trim());
  if (!casamento) {
    const erro = new Error('Imagem invalida: esperado data URL JPEG ou PNG.');
    erro.status = 400;
    throw erro;
  }

  const extensao = casamento[1].toLowerCase() === 'png' ? 'png' : 'jpg';
  const buffer = Buffer.from(casamento[2], 'base64');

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

  const registro = {
    id,
    arquivo,
    efeito: String(extras.efeito || 'classico').slice(0, 40),
    apelido: String(extras.apelido || '').slice(0, 24),
    criadaEm: new Date().toISOString(),
  };

  indice.unshift(registro);
  salvar();

  return { ...registro, url: `/fotos/${arquivo}` };
}

function remover(id) {
  const posicao = indice.findIndex((f) => f.id === id);
  if (posicao < 0) return false;
  const [registro] = indice.splice(posicao, 1);
  try {
    fs.unlinkSync(path.join(config.PASTA_FOTOS, registro.arquivo));
  } catch (_) {
    /* arquivo ja nao existe, segue */
  }
  salvar();
  return true;
}

module.exports = { carregar, listar, total, salvarFoto, remover };
