/* Exercita o caminho do Vercel Blob com um dublê: um "blob store" em
   memória servido por um HTTP local, para o código rodar igualzinho
   (put, list, fetch da URL) sem precisar de uma conta. */
const http = require('http');
const Module = require('module');

const loja = new Map();                    // pathname -> { corpo, tipo }
let baseUrl = '';
/* O store do Kayo foi criado com acesso privado, que e o certo para foto
   de cliente. O dublê recusa acesso errado do mesmo jeito que o servico. */
const ACESSO = 'private';

const servidor = http.createServer((req, res) => {
  const caminho = decodeURIComponent(req.url.split('?')[0].replace(/^\//, ''));
  const item = loja.get(caminho);
  if (!item) { res.writeHead(404); return res.end('nao achei'); }
  res.writeHead(200, { 'Content-Type': item.tipo });
  res.end(item.corpo);
});

const falso = {
  async put(pathname, corpo, opcoes = {}) {
    if (opcoes.access !== ACESSO) {
      throw new Error(`Cannot use ${opcoes.access} access on a ${ACESSO} store.`);
    }
    if (loja.has(pathname) && !opcoes.allowOverwrite) {
      throw new Error(`blob ja existe: ${pathname}`);
    }
    loja.set(pathname, {
      corpo: Buffer.isBuffer(corpo) ? corpo : Buffer.from(String(corpo)),
      tipo: opcoes.contentType || 'application/octet-stream',
    });
    return { url: `${baseUrl}/${pathname}`, pathname };
  },

  /* num store privado a URL sozinha nao abre: o SDK le por aqui */
  async get(caminhoOuUrl, opcoes = {}) {
    if (opcoes.access !== ACESSO) {
      throw new Error(`Cannot use ${opcoes.access} access on a ${ACESSO} store.`);
    }
    const caminho = caminhoOuUrl.startsWith('http')
      ? decodeURIComponent(new URL(caminhoOuUrl).pathname.replace(/^\//, ''))
      : caminhoOuUrl;
    const item = loja.get(caminho);
    if (!item) throw new Error(`Vercel Blob: The requested blob was not found`);
    return {
      statusCode: 200,
      stream: new Blob([item.corpo]).stream(),
      blob: { url: `${baseUrl}/${caminho}`, pathname: caminho, contentType: item.tipo },
    };
  },

  async list({ prefix = '', limit = 1000 } = {}) {
    const blobs = [...loja.keys()]
      .filter((p) => p.startsWith(prefix))
      .slice(0, limit)
      .map((p) => ({ pathname: p, url: `${baseUrl}/${p}` }));
    return { blobs };
  },
};

const carregar = Module._load;
Module._load = function (pedido, pai, ehPrincipal) {
  if (pedido === '@vercel/blob') return falso;
  return carregar.apply(this, [pedido, pai, ehPrincipal]);
};

const ok = (n, c, d = '') => { console.log(`${c ? 'OK  ' : 'FALHOU '} ${n}${d ? ' — ' + d : ''}`); if (!c) global.ruim = true; };

servidor.listen(0, async () => {
  baseUrl = `http://localhost:${servidor.address().port}`;
  // a geracao nova nao usa token: so o id do store
  delete process.env.BLOB_READ_WRITE_TOKEN;
  process.env.BLOB_STORE_ID = 'store_fingido';
  delete process.env.DATABASE_URL;
  delete process.env.POSTGRES_URL;

  const armazem = require(require('path').join(__dirname, '../demo-vercel/api/armazem.js'));
  ok('escolheu blob', armazem.TIPO === 'blob', armazem.TIPO);

  ok('acervo comeca vazio', (await armazem.listar()).length === 0);
  const padrao = await armazem.ajustes();
  ok('ajustes comecam no padrao', padrao.transicao === 'fade');

  const ids = [];
  for (const [efeito, publicar] of [['gorro', true], ['rena', false], ['nino', true]]) {
    const id = require('crypto').randomUUID();
    ids.push(id);
    await armazem.inserir({
      id, tipo: 'image/jpeg', buffer: Buffer.from(`imagem-${efeito}`),
      efeito, criadaEm: new Date().toISOString(), publicar,
      consentidaEm: new Date().toISOString(), versaoTermo: '2026-11-1',
    });
  }
  const lista = await armazem.listar();
  ok('tres fotos gravadas', lista.length === 3, `${lista.length}`);
  ok('a mais nova vem primeiro', lista[0].efeito === 'nino', lista[0].efeito);
  ok('direito de imagem preservado', lista.filter((f) => f.publicar).length === 2);
  ok('nenhuma veio com bytes na lista', lista.every((f) => f.buffer === undefined));

  const img = await armazem.imagem(ids[0]);
  ok('imagem privada volta pela funcao, nao por URL aberta',
    Boolean(img && img.buffer && !img.redirecionar));
  ok('a imagem volta igual', img.buffer.toString() === 'imagem-gorro', img.buffer.toString());

  await armazem.guardarAjustes({ transicao: 'cortina', segundosPorFoto: 9, lixo: 'ignora' });
  const a1 = await armazem.ajustes();
  ok('ajustes gravados', a1.transicao === 'cortina' && a1.segundosPorFoto === 9);
  ok('chave desconhecida ignorada', a1.lixo === undefined);

  const r = await armazem.aplicar({ ocultar: [ids[0], ids[1]], ajustes: { ordem: 'aleatoria' } });
  ok('aplicar escondeu duas', r.tirou === 2, `tirou=${r.tirou}`);
  ok('aplicar salvou o ajuste junto', r.ajustes.ordem === 'aleatoria');
  const r2 = await armazem.aplicar({ devolver: [ids[0]] });
  ok('aplicar devolveu uma', r2.voltou === 1 && r2.tirou === 0);
  ok('idempotente', (await armazem.aplicar({ devolver: [ids[0]] })).voltou === 0);

  await armazem.baterPonto('t1', 'totem');
  await armazem.baterPonto('p1', 'painel');
  ok('conta so o totem', (await armazem.telasVivas()) === 1);

  // sobrevive a uma copia nova da funcao: mesmo "store", modulo zerado
  delete require.cache[require.resolve(require('path').join(__dirname, '../demo-vercel/api/armazem.js'))];
  const outro = require(require('path').join(__dirname, '../demo-vercel/api/armazem.js'));
  const depois = await outro.listar();
  ok('fotos sobrevivem a reciclagem da funcao', depois.length === 3, `${depois.length}`);
  ok('ajustes sobrevivem tambem', (await outro.ajustes()).transicao === 'cortina');

  const saude = await outro.saude();
  ok('diag confirma que guarda de verdade',
    saude.guarda_de_verdade === true && saude.fotos_guardadas === 3, JSON.stringify(saude));

  const prova = await outro.provaDeEscrita();
  ok('prova de escrita faz ida e volta', prova.ok === true, JSON.stringify(prova));

  servidor.close();
  process.exit(global.ruim ? 1 : 0);
});
