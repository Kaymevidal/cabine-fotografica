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
  PASTA_FOTOS: path.join(__dirname, '..', 'fotos'),
  ARQUIVO_BANCO: path.join(__dirname, '..', 'fotos', 'natal.db'),
  VERSAO_TERMO: process.env.VERSAO_TERMO || '2026-11-1',
  TAMANHO_MAX_MB: 12,
};

module.exports = config;
