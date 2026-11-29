'use strict';

const os = require('os');
const path = require('path');
const fs = require('fs');

// .env simples, sem dependencia externa
(function carregarEnv() {
  const arquivo = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(arquivo)) return;
  for (const linha of fs.readFileSync(arquivo, 'utf8').split('\n')) {
    const limpa = linha.trim();
    if (!limpa || limpa.startsWith('#')) continue;
    const i = limpa.indexOf('=');
    if (i < 0) continue;
    const chave = limpa.slice(0, i).trim();
    const valor = limpa.slice(i + 1).trim().replace(/^["']|["']$/g, '');
    if (!(chave in process.env)) process.env[chave] = valor;
  }
})();

function ipDaRede() {
  const redes = os.networkInterfaces();
  const candidatos = [];
  for (const nome of Object.keys(redes)) {
    for (const rede of redes[nome] || []) {
      if (rede.family !== 'IPv4' || rede.internal) continue;
      candidatos.push(rede.address);
    }
  }
  // IP de rede local tem prioridade (192.168.x, 10.x, 172.16-31.x)
  const local = candidatos.find((ip) => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip));
  return local || candidatos[0] || '127.0.0.1';
}

const PORT = Number(process.env.PORT || 3000);
const IP_REDE = ipDaRede();

/* Onde ficam as fotos e o banco.
 *
 * Empacotado, a pasta nasce ao lado do executavel: a pessoa ve "Fotos
 * Natal" na mesma pasta do programa, abre e os arquivos estao la. Rodando
 * pelo codigo, nasce na raiz do projeto. PASTA_DADOS manda em tudo, para
 * quem quiser guardar noutro disco.
 */
/* Empacotado (um .exe), os arquivos do site e a pasta de dados ficam ao
 * lado do executavel, nao dentro do bundle. Rodando pelo codigo, ficam na
 * raiz do projeto, como sempre. */
function empacotado() {
  // pkg marca process.pkg; o SEA do proprio Node responde por node:sea
  if (process.pkg) return true;
  try { return require('node:sea').isSea(); } catch (_) { return false; }
}
const RAIZ = process.env.RAIZ_NATAL
  || (empacotado() ? path.dirname(process.execPath) : path.join(__dirname, '..'));
const PASTA_DADOS = process.env.PASTA_DADOS || path.join(RAIZ, 'Fotos Natal');

const config = {
  PORT,
  IP_REDE,
  PUBLIC_URL: (process.env.PUBLIC_URL || '').replace(/\/$/, '') || `http://${IP_REDE}:${PORT}`,
  NOME_EVENTO: process.env.NOME_EVENTO || 'Natal no Jess Burger',
  // o nome da casa aparece no painel; o do evento, no telão
  NOME_CASA: process.env.NOME_CASA || 'Jess Burger',
  INSTAGRAM: process.env.INSTAGRAM || '@jessburgerbr',
  SENHA_PAINEL: process.env.SENHA_PAINEL || 'jess2026',
  SEGUNDOS_POR_FOTO: Number(process.env.SEGUNDOS_POR_FOTO || 6),
  PASTA_FOTOS: PASTA_DADOS,
  ARQUIVO_BANCO: path.join(PASTA_DADOS, 'natal.db'),
  PASTA_ANTIGA: path.join(RAIZ, 'fotos'),
  RAIZ_APP: RAIZ,
  EMPACOTADO: empacotado(),
  VERSAO_TERMO: process.env.VERSAO_TERMO || '2026-11-1',
  TAMANHO_MAX_MB: 12,
};

module.exports = config;
