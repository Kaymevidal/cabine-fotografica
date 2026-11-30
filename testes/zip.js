/* zip do painel contra o espelho rodando com armazenamento em memoria */
const { execSync } = require('child_process');
const BASE = 'http://localhost:3200';
const SENHA = 'jess2026';
const ok = (n, c, d = '') => { console.log(`${c ? 'OK  ' : 'FALHOU '} ${n}${d ? ' — ' + d : ''}`); if (!c) global.ruim = true; };

(async () => {
  const fs = require('fs');
  const jpeg = fs.readFileSync(require('path').join(__dirname, 'exemplo.jpg'));
  const imagem = `data:image/jpeg;base64,${jpeg.toString('base64')}`;

  const ids = [];
  for (const [efeito, publicar] of [['gorro', true], ['rena', false], ['nino', true]]) {
    const r = await (await fetch(`${BASE}/api/fotos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imagem, efeito, consentiu: true, publicar }),
    })).json();
    ids.push(r.foto.id);
  }
  ok('tres fotos no acervo', ids.length === 3);

  // zip de tudo
  const r = await fetch(`${BASE}/api/painel/zip?senha=${SENHA}`);
  ok('zip responde 200', r.status === 200, String(r.status));
  ok('vem como anexo zip',
    /application\/zip/.test(r.headers.get('content-type') || ''),
    r.headers.get('content-type'));
  ok('nome do arquivo tem a casa e a data',
    /filename="fotos-jess-burger-\d{4}-\d{2}-\d{2}\.zip"/.test(r.headers.get('content-disposition') || ''),
    r.headers.get('content-disposition'));

  const bytes = Buffer.from(await r.arrayBuffer());
  fs.writeFileSync('/tmp/baixado.zip', bytes);
  ok('arquivo tem tamanho de verdade', bytes.length > 50000, `${bytes.length} bytes`);

  const lista = execSync('unzip -l /tmp/baixado.zip').toString();
  ok('zip valido com tres fotos', (lista.match(/\.jpg/g) || []).length === 3, lista.split('\n').length + ' linhas');
  ok('o nome do arquivo diz se pode publicar',
    /pode-publicar/.test(lista) && /so-telao/.test(lista));
  ok('o nome traz data e efeito', /gorro/.test(lista) && /2026-/.test(lista));

  execSync('cd /tmp && rm -rf zipaberto && mkdir zipaberto && unzip -q baixado.zip -d zipaberto');
  const extraidos = fs.readdirSync('/tmp/zipaberto');
  const primeiro = fs.readFileSync(`/tmp/zipaberto/${extraidos[0]}`);
  ok('a foto extraida e identica a original', primeiro.equals(jpeg),
    `${primeiro.length} vs ${jpeg.length} bytes`);

  // zip de uma escolhida so
  const r2 = await fetch(`${BASE}/api/painel/zip?senha=${SENHA}&ids=${ids[0]}`);
  const b2 = Buffer.from(await r2.arrayBuffer());
  fs.writeFileSync('/tmp/uma.zip', b2);
  const lista2 = execSync('unzip -l /tmp/uma.zip').toString();
  ok('zip de uma foto so traz uma', (lista2.match(/\.jpg/g) || []).length === 1);

  // sem senha
  const r3 = await fetch(`${BASE}/api/painel/zip`);
  ok('sem senha nao baixa', r3.status === 401, String(r3.status));

  // registro de autorizacoes continua
  const r4 = await fetch(`${BASE}/api/painel/consentimentos.csv?senha=${SENHA}`);
  const csv = await r4.text();
  const linhas = csv.trim().split('\n');
  ok('csv de autorizacoes responde', r4.status === 200 && linhas.length >= 4,
    `${linhas.length} linhas`);
  ok('csv tem a coluna que diz se pode publicar',
    linhas[0].includes('pode_publicar') && /sim|nao/.test(linhas[1]));

  process.exit(global.ruim ? 1 : 0);
})();
