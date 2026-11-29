/* Aponte para qualquer Postgres: Neon, Supabase, ou um na sua maquina.
   O teste APAGA as tabelas antes de rodar, entao nunca use um banco com
   foto de cliente dentro. */
process.env.DATABASE_URL = process.env.DATABASE_URL
  || 'postgresql://teste@localhost:5433/natal';
const armazem = require(require('path').join(__dirname, '../demo-vercel/api/armazem.js'));
const ok = (n, c, d = '') => { console.log(`${c ? 'OK  ' : 'FALHOU '} ${n}${d ? ' — ' + d : ''}`); if (!c) global.ruim = true; };

(async () => {
  ok('escolheu postgres', armazem.TIPO === 'postgres', armazem.TIPO);

  // comeca do zero: o teste roda quantas vezes quiser no mesmo banco
  const pg = require('pg');
  const limpeza = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: false });
  await limpeza.connect();
  await limpeza.query('DROP TABLE IF EXISTS fotos, ajustes, presencas');
  await limpeza.end();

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
  ok('nenhuma veio com os bytes na lista', lista.every((f) => f.buffer === undefined));
  ok('direito de imagem preservado',
    lista.filter((f) => f.publicar).length === 2);

  const img = await armazem.imagem(ids[0]);
  ok('imagem volta igual', img && img.buffer.toString() === 'imagem-gorro',
    img ? img.buffer.toString() : 'nada');

  // ajustes
  const a0 = await armazem.ajustes();
  ok('ajustes comecam no padrao', a0.transicao === 'fade' && a0.segundosPorFoto === 6);
  await armazem.guardarAjustes({ transicao: 'cortina', segundosPorFoto: 9, lixo: 'ignora' });
  const a1 = await armazem.ajustes();
  ok('ajustes gravados', a1.transicao === 'cortina' && a1.segundosPorFoto === 9);
  ok('chave desconhecida ignorada', a1.lixo === undefined);

  // aplicar
  const r = await armazem.aplicar({ ocultar: [ids[0], ids[1]], ajustes: { ordem: 'aleatoria' } });
  ok('aplicar escondeu duas', r.tirou === 2, `tirou=${r.tirou}`);
  ok('aplicar salvou o ajuste junto', r.ajustes.ordem === 'aleatoria');
  const lista2 = await armazem.listar();
  ok('duas ocultas no banco', lista2.filter((f) => f.oculta).length === 2);

  const r2 = await armazem.aplicar({ devolver: [ids[0]] });
  ok('aplicar devolveu uma', r2.voltou === 1 && r2.tirou === 0);
  ok('idempotente: devolver de novo nao conta',
    (await armazem.aplicar({ devolver: [ids[0]] })).voltou === 0);

  // presenca
  ok('sem ponto batido, zero telas', (await armazem.telasVivas()) === 0);
  await armazem.baterPonto('tela-1', 'totem');
  await armazem.baterPonto('tela-2', 'painel');
  ok('conta so o totem', (await armazem.telasVivas()) === 1);
  await armazem.baterPonto('tela-3', 'totem');
  ok('dois totens', (await armazem.telasVivas()) === 2);

  // sobrevive a "reciclagem": modulo novo, mesmo banco
  delete require.cache[require.resolve(require('path').join(__dirname, '../demo-vercel/api/armazem.js'))];
  const outro = require(require('path').join(__dirname, '../demo-vercel/api/armazem.js'));
  const depois = await outro.listar();
  ok('fotos sobrevivem a uma copia nova da funcao', depois.length === 3, `${depois.length}`);
  ok('ajustes sobrevivem tambem', (await outro.ajustes()).transicao === 'cortina');

  const saude = await outro.saude();
  ok('diag confirma que guarda de verdade',
    saude.guarda_de_verdade === true && saude.fotos_guardadas === 3,
    JSON.stringify(saude));

  process.exit(global.ruim ? 1 : 0);
})().catch((e) => { console.error('ESTOUROU', e); process.exit(1); });
