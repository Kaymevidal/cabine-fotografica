const { chromium } = require('playwright');
const BASE = 'http://localhost:3200';
const SENHA = 'jess2026';
const ok = (n, c, d = '') => { console.log(`${c ? 'OK  ' : 'FALHOU '} ${n}${d ? ' — ' + d : ''}`); if (!c) global.falhou = true; };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const api = async (c, o = {}) => (await fetch(`${BASE}${c}`, {
  ...o, headers: { 'Content-Type': 'application/json', 'x-senha': SENHA, ...(o.headers || {}) },
})).json();

/* um jpeg 2x2 de verdade, para a foto existir no acervo */
const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNCwsLDBkSEw8UHRofGh0dHCQsJCIkIyEdHSstKSs0NTg4PiU6QUE0OTH/wAALCAACAAIBAREA/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=';

(async () => {
  const nav = await chromium.launch({});
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } });

  // --------------------------------------------------- semear duas fotos
  for (const efeito of ['gorro', 'rena']) {
    await api('/api/fotos', {
      method: 'POST',
      body: JSON.stringify({ imagem: JPEG, efeito, consentiu: true, publicar: efeito === 'gorro' }),
    });
  }
  const semeadas = await api('/api/painel/fotos');
  ok('duas fotos no acervo do espelho', semeadas.fotos.length === 2, `${semeadas.fotos.length}`);

  // --------------------------------------------------- totem (sem socket)
  const totem = await ctx.newPage();
  totem.on('pageerror', (e) => ok('erro de javascript no totem', false, e.message));
  await totem.goto(`${BASE}/totem/`);
  await espera(3000);
  ok('totem do espelho nao usa socket',
    (await totem.evaluate(() => typeof io)) === 'undefined');
  ok('totem nao acusa falta de conexao', (await totem.locator('#aviso').evaluate(
    (n) => n.classList.contains('no-ar'))) === false);

  const presenca = await api('/api/presenca', { method: 'POST', body: JSON.stringify({}) });
  ok('totem bate ponto no espelho', presenca.telas >= 1, `telas=${presenca.telas}`);

  // --------------------------------------------------- painel: salvar
  const painel = await ctx.newPage();
  painel.on('pageerror', (e) => ok('erro de javascript no painel', false, e.message));
  await painel.goto(`${BASE}/painel/`);
  await painel.fill('#senha', SENHA);
  await painel.click('#formEntrada button[type=submit]');
  await painel.waitForSelector('#app.no-ar');
  await painel.waitForFunction(
    () => document.getElementById('pulsoBarra').textContent.includes('telão ligado'),
    { timeout: 12000 },
  ).then(() => ok('painel do espelho mostra "telão ligado"', true))
   .catch(async () => ok('painel do espelho mostra "telão ligado"', false,
     await painel.locator('#pulsoBarra').textContent()));

  ok('painel mostra o direito de imagem por foto',
    (await painel.locator('#grade .direito.pode').count()) === 1
    && (await painel.locator('#grade .direito.naopode').count()) === 1);

  // tira uma foto e troca a transicao, de uma vez
  await painel.click('#grade figure');
  await painel.click('#btnTirar');
  await painel.click('[data-vai="slide"]');
  await painel.click('#opcTransicao .escolha[data-valor="cortina"]');
  await painel.waitForFunction(() =>
    document.getElementById('quantasMudancas').textContent.includes('2 alterações'));
  const antes = await api('/api/painel/ajustes');
  ok('espelho nao escreve antes do Salvar',
    antes.ajustes.transicao === 'fade' && antes.fotos === undefined, antes.ajustes.transicao);

  await painel.click('#btnSalvar');
  await painel.waitForFunction(() =>
    document.getElementById('recadoSalvar').textContent.includes('sincronizado'), { timeout: 8000 });
  const depois = await api('/api/painel/ajustes');
  ok('transicao salva no espelho', depois.ajustes.transicao === 'cortina', depois.ajustes.transicao);
  const acervo = await api('/api/painel/fotos');
  ok('foto saiu do telao no espelho',
    acervo.fotos.filter((f) => !f.oculta).length === 1);

  // --------------------------------------------------- o totem obedeceu?
  await espera(3500);
  const noTelao = await totem.evaluate(() => document.getElementById('conta').textContent);
  ok('totem atualizou a contagem sozinho', /1/.test(noTelao), `conta="${noTelao}"`);

  await nav.close();
  process.exit(global.falhou ? 1 : 0);
})();
