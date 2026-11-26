#!/usr/bin/env node
'use strict';

/**
 * Gera um certificado autoassinado para o IP da maquina, para o celular
 * liberar a camera na rede local (https).
 * Uso: npm run certificado
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const config = require('../src/config');

const pasta = path.join(__dirname, '..', 'certs');
fs.mkdirSync(pasta, { recursive: true });

const chave = path.join(pasta, 'chave.pem');
const cert = path.join(pasta, 'cert.pem');
const conf = path.join(pasta, 'openssl.cnf');

fs.writeFileSync(conf, `[req]
distinguished_name = dn
x509_extensions = v3
prompt = no

[dn]
CN = ${config.IP_REDE}
O = Natal no Jess Burger

[v3]
subjectAltName = @nomes
basicConstraints = critical,CA:FALSE
keyUsage = digitalSignature,keyEncipherment
extendedKeyUsage = serverAuth

[nomes]
IP.1 = ${config.IP_REDE}
IP.2 = 127.0.0.1
DNS.1 = localhost
`);

try {
  execFileSync('openssl', [
    'req', '-x509', '-nodes', '-newkey', 'rsa:2048',
    '-days', '825',
    '-keyout', chave,
    '-out', cert,
    '-config', conf,
  ], { stdio: 'inherit' });
} catch (erro) {
  console.error('\nFalhou ao chamar o openssl. Instale o OpenSSL e rode de novo.');
  process.exit(1);
}

console.log('');
console.log('Certificado criado em certs/.');
console.log(`Agora o endereco do QR Code e: https://${config.IP_REDE}:${config.PORT}/cabine`);
console.log('');
console.log('Coloque no .env:');
console.log(`  PUBLIC_URL=https://${config.IP_REDE}:${config.PORT}`);
console.log('');
console.log('No primeiro acesso o celular avisa que o certificado nao e conhecido.');
console.log('Toque em "Avancado" e depois em "Continuar" — e normal em rede local.');
