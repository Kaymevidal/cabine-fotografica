'use strict';

/**
 * Gera demo-vercel/ a partir de public/.
 *
 * O espelho da web tem três diferenças do sistema instalado, e só três:
 *   1. não existe socket.io (cada função serverless morre sozinha);
 *   2. as fontes vêm do Google em vez do disco do totem;
 *   3. o MediaPipe vem da CDN em vez de /assets/visao/ (11 MB).
 *
 * Antes isso era feito à mão e os dois lados viviam desencontrados: uma
 * correção entrava no totem e não entrava na demonstração. Agora é um
 * comando: npm run espelhar
 */

const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const de = path.join(raiz, 'public');
const para = path.join(raiz, 'demo-vercel');

const FONTES = "@import url('https://fonts.googleapis.com/css2?family=Alfa+Slab+One&family=Archivo:wght@100..900&display=swap');\n";
const CDN_VISAO = 'https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619/';

const PAGINAS = ['totem', 'cabine', 'painel'];

/** tira as linhas que só fazem sentido no servidor da casa */
function html(texto, pasta) {
  return texto
    .split('\n')
    .filter((l) => !l.includes('rel="icon"') && !l.includes('/socket.io/socket.io.js'))
    .join('\n')
    // na Vercel a página é servida pela reescrita /painel -> /painel/index.html,
    // então caminho relativo não resolve: tem de ser absoluto
    .replace(/(href|src)="([a-z0-9-]+\.(?:css|js))"/g, `$1="/${pasta}/$2"`);
}

/** troca as fontes locais pelo Google Fonts */
function css(texto) {
  const sem = texto.replace(/\n@font-face \{[^}]*\}/g, '').replace(/\n{3,}/g, '\n\n');
  return FONTES + sem;
}

let escritos = 0;
for (const pasta of PAGINAS) {
  const origem = path.join(de, pasta);
  const destino = path.join(para, pasta);
  fs.mkdirSync(destino, { recursive: true });

  for (const nome of fs.readdirSync(origem)) {
    const bruto = fs.readFileSync(path.join(origem, nome), 'utf8');
    let saida = bruto;
    if (nome.endsWith('.html')) saida = html(bruto, pasta);
    else if (nome.endsWith('.css')) saida = css(bruto);
    else if (nome === 'rosto.js') {
      saida = bruto.replace(
        "  const PASTA = '/assets/visao/';",
        '  /* nesta demonstracao o MediaPipe vem da CDN; no totem ele mora no projeto */\n'
        + `  const PASTA = '${CDN_VISAO}';`
      );
      if (saida === bruto) {
        console.error('rosto.js: nao achei a linha do PASTA — espelho abortado');
        process.exit(1);
      }
    }
    fs.writeFileSync(path.join(destino, nome), saida);
    escritos += 1;
  }
}

console.log(`espelho da web: ${escritos} arquivos em demo-vercel/`);
