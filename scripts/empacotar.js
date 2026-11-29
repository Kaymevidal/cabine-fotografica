'use strict';

/**
 * Monta o programa do totem: um executável que a pessoa abre com dois
 * cliques, sem instalar Node, sem terminal, sem "npm install".
 *
 *   npm run empacotar            -> Windows (o totem)
 *   npm run empacotar -- --aqui  -> este sistema, para testar
 *
 * Em duas etapas: o esbuild junta o servidor inteiro num arquivo só, e o
 * pkg costura esse arquivo dentro de um binário do Node. Sai um .exe de
 * verdade. A pasta "public" fica ao lado, de propósito: dá para trocar as
 * cores e os textos da casa sem recompilar nada.
 *
 * Nada de módulo nativo no caminho — é por isso que o banco usa o SQLite
 * de fábrica do Node (src/sqlite.js) em vez do better-sqlite3.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const raiz = path.join(__dirname, '..');
const trabalho = path.join(raiz, 'build');
const paraWindows = !process.argv.includes('--aqui');
const NOME = 'Natal Jess Burger';
const alvo = paraWindows ? 'node22-win-x64' : 'node22-linux-x64';
const destino = path.join(raiz, 'dist', paraWindows ? NOME : `${NOME} (teste local)`);
const nomeSaida = paraWindows ? `${NOME}.exe` : NOME;

const passo = (t) => console.log(`\n== ${t}`);
const mb = (b) => (b / 1024 / 1024).toFixed(0);

/* ------------------------------------------------ 1. juntar o código */
passo('juntando o servidor num arquivo só');
fs.rmSync(trabalho, { recursive: true, force: true });
fs.mkdirSync(trabalho, { recursive: true });
require('esbuild').buildSync({
  entryPoints: [path.join(raiz, 'server.js')],
  outfile: path.join(trabalho, 'servidor.js'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  // bufferutil e utf-8-validate são aceleradores nativos e opcionais do
  // socket.io; sem eles tudo roda em JavaScript puro
  external: ['bufferutil', 'utf-8-validate', 'node:sqlite'],
  banner: { js: '/* Natal no Jess Burger — totem. Gerado por scripts/empacotar.js */' },
  logLevel: 'warning',
});
console.log(`   servidor.js: ${(fs.statSync(path.join(trabalho, 'servidor.js')).size / 1024 / 1024).toFixed(1)} MB`);

/* --------------------------------------------- 2. costurar no binário */
passo(`gerando o executável (${alvo})`);
fs.rmSync(destino, { recursive: true, force: true });
fs.mkdirSync(destino, { recursive: true });
execFileSync(process.execPath, [
  require.resolve('@yao-pkg/pkg/lib-es5/bin.js'),
  path.join(trabalho, 'servidor.js'),
  '--targets', alvo,
  '--output', path.join(destino, nomeSaida),
], { stdio: ['ignore', 'inherit', 'pipe'] });
fs.chmodSync(path.join(destino, nomeSaida), 0o755);
console.log(`   ${nomeSaida}: ${mb(fs.statSync(path.join(destino, nomeSaida)).size)} MB`);

/* -------------------------------------------------- 3. o resto da pasta */
passo('copiando o site e escrevendo o leia-me');
fs.cpSync(path.join(raiz, 'public'), path.join(destino, 'public'), { recursive: true });

fs.writeFileSync(path.join(destino, 'LEIA-ME.txt'), [
  'NATAL NO JESS BURGER — TOTEM',
  '============================',
  '',
  'COMO USAR',
  '',
  `1. De dois cliques em "${nomeSaida}".`,
  '2. Abre uma janela preta com os enderecos. NAO FECHE essa janela:',
  '   e ela que segura o sistema no ar.',
  '3. O telao abre sozinho no navegador.',
  '',
  'Na primeira vez o Windows pode perguntar se libera o programa na rede.',
  'Libere: e o que deixa o celular da pessoa chegar na cabine pelo Wi-Fi.',
  '',
  'ONDE FICAM AS FOTOS',
  '',
  'Numa pasta chamada "Fotos Natal", aqui do lado do programa. Dentro dela',
  'ficam as imagens e o arquivo natal.db, que e o banco de dados.',
  'Para guardar copia de seguranca, copie a pasta "Fotos Natal" inteira.',
  '',
  'Nada vai para a internet. As fotos ficam so neste computador.',
  '',
  'ENDERECOS',
  '',
  '  Telao   ->  http://localhost:3000/totem/',
  '  Painel  ->  http://localhost:3000/painel/',
  '',
  'O painel tambem abre no celular pelo Wi-Fi da casa. O endereco com o',
  'numero da rede aparece na janela preta quando o programa sobe.',
  'A senha do painel esta no arquivo .env, ou vale a padrao.',
  '',
  'TROCAR AS CORES OU OS TEXTOS',
  '',
  'Estao na pasta "public", em arquivos de texto comuns. Edite e abra o',
  'programa de novo.',
  '',
  'SE A CAMERA NAO ABRIR NO CELULAR',
  '',
  'O navegador so libera camera em https. No proprio computador funciona',
  'sempre; pela rede local precisa de certificado ou de um tunel https.',
  '',
].join('\n'));

const todos = fs.readdirSync(destino, { recursive: true })
  .map((f) => path.join(destino, f))
  .filter((f) => fs.statSync(f).isFile());

passo('pronto');
console.log(`   ${destino}`);
console.log(`   ${todos.length} arquivos, ${mb(todos.reduce((s, f) => s + fs.statSync(f).size, 0))} MB`);
