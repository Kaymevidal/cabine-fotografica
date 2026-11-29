const { chromium } = require('playwright');

const BASE = 'http://localhost:3100';
const SENHA = 'jess2026';
const api = async (caminho, opcoes = {}) => {
  const r = await fetch(`${BASE}${caminho}`, {
    ...opcoes,
    headers: { 'Content-Type': 'application/json', 'x-senha': SENHA, ...(opcoes.headers || {}) },
  });
  return r.json();
};

const passos = [];
const ok = (nome, certo, detalhe = '') => {
  passos.push({ nome, certo, detalhe });
  console.log(`${certo ? 'OK  ' : 'FALHOU '} ${nome}${detalhe ? ' — ' + detalhe : ''}`);
};

(async () => {
  const navegador = await chromium.launch({});
  const ctx = await navegador.newContext({ viewport: { width: 1280, height: 900 } });
  const painel = await ctx.newPage();
  painel.on('pageerror', (e) => ok('erro de javascript no painel', false, e.message));

  await painel.goto(`${BASE}/painel/`);
  await painel.fill('#senha', SENHA);
  await painel.click('#formEntrada button[type=submit]');
  await painel.waitForSelector('#app.no-ar');
  ok('painel abriu com a senha', true);

  // ------------------------------------------------ 1. barra escondida
  ok('barra de salvar comeca escondida',
    await painel.locator('#barraSalvar').isHidden());

  // ------------------------------------------------ 2. mexer na transicao
  const antesAjustes = await api('/api/painel/ajustes');
  // escolhe uma transicao diferente da que esta salva, senao nao ha mudanca
  const TRANSICOES = ['fade', 'corte', 'deslizar', 'empurrar', 'zoom', 'cortina', 'cartao', 'estouro', 'subir'];
  const alvoTransicao = TRANSICOES.find((t) => t !== antesAjustes.ajustes.transicao);
  const outraTransicao = TRANSICOES.find((t) => t !== antesAjustes.ajustes.transicao && t !== alvoTransicao);
  await painel.click('[data-vai="slide"]');
  await painel.click(`#opcTransicao .escolha[data-valor="${alvoTransicao}"]`);
  await painel.waitForSelector('#barraSalvar:not(.sumiu)');
  ok('barra aparece ao trocar a transicao',
    (await painel.locator('#quantasMudancas').textContent()).includes('1 alteração'));

  const durante = await api('/api/painel/ajustes');
  ok('servidor NAO mudou antes de salvar',
    durante.ajustes.transicao === antesAjustes.ajustes.transicao,
    `servidor segue em "${durante.ajustes.transicao}"`);

  // ------------------------------------------------ 3. tirar uma foto
  const antesFotos = await api('/api/painel/fotos');
  const visiveisAntes = antesFotos.fotos.filter((f) => !f.oculta).length;
  await painel.click('[data-vai="fotos"]');
  await painel.click('#grade figure');
  await painel.click('#btnTirar');
  await painel.waitForFunction(() =>
    document.getElementById('quantasMudancas').textContent.includes('2 alterações'));
  ok('duas pendencias somadas (transicao + foto)', true);

  const fotosDurante = await api('/api/painel/fotos');
  const visiveisDurante = fotosDurante.fotos.filter((f) => !f.oculta).length;
  ok('foto NAO saiu do telao antes de salvar', visiveisDurante === visiveisAntes,
    `${visiveisDurante} visivel(eis), eram ${visiveisAntes}`);

  // ------------------------------------------------ 4. salvar
  await painel.click('#btnSalvar');
  await painel.waitForFunction(() =>
    document.getElementById('recadoSalvar').textContent.includes('sincronizado'), { timeout: 8000 });

  const depois = await api('/api/painel/ajustes');
  ok('transicao salva no servidor', depois.ajustes.transicao === alvoTransicao,
    `${depois.ajustes.transicao} (queria ${alvoTransicao})`);

  const fotosDepois = await api('/api/painel/fotos');
  const visiveisDepois = fotosDepois.fotos.filter((f) => !f.oculta).length;
  ok('foto saiu do telao no servidor', visiveisDepois === visiveisAntes - 1,
    `${visiveisDepois} visivel(eis), eram ${visiveisAntes}`);

  ok('barra sumiu depois de salvar',
    await painel.locator('#barraSalvar').isHidden());

  // ------------------------------------------------ 5. devolver a foto
  await painel.click('[data-filtro="fora"]');
  await painel.waitForSelector('#grade figure');
  const quantasFora = await painel.locator('#grade figure').count();
  const noTelaoAntesDeDevolver = visiveisDepois;
  await painel.click('#btnTudo');
  await painel.click('#btnDevolver');
  await painel.waitForSelector('#barraSalvar:not(.sumiu)');
  ok(`devolver marcou ${quantasFora} foto(s) como pendente`,
    (await painel.locator('#grade figure.pendente').count()) === quantasFora);

  await painel.click('#btnSalvar');
  await painel.waitForFunction(() =>
    document.getElementById('recadoSalvar').textContent.includes('sincronizado'), { timeout: 8000 });
  const voltaram = await api('/api/painel/fotos');
  const noTelaoAgora = voltaram.fotos.filter((f) => !f.oculta).length;
  ok('fotos voltaram ao telao', noTelaoAgora === noTelaoAntesDeDevolver + quantasFora,
    `${noTelaoAgora} no telao, eram ${noTelaoAntesDeDevolver} + ${quantasFora} devolvidas`);

  // ------------------------------------------------ 6. descartar
  await painel.click('[data-vai="slide"]');
  await painel.click(`#opcTransicao .escolha[data-valor="${outraTransicao}"]`);
  await painel.waitForSelector('#barraSalvar:not(.sumiu)');
  await painel.click('#btnDescartar');
  await painel.waitForSelector('#barraSalvar', { state: 'hidden' });
  const naoMudou = await api('/api/painel/ajustes');
  ok('descartar nao escreve no servidor', naoMudou.ajustes.transicao === alvoTransicao,
    naoMudou.ajustes.transicao);
  ok('controle volta ao valor salvo',
    await painel.locator(`#opcTransicao .escolha[data-valor="${alvoTransicao}"]`).evaluate(
      (n) => n.classList.contains('marcada')));

  // ------------------------------------------------ 7. presenca do totem
  const totem = await ctx.newPage();
  totem.on('pageerror', (e) => ok('erro de javascript no totem', false, e.message));
  await totem.goto(`${BASE}/totem/`);
  await totem.waitForTimeout(2500);
  const presenca = await api('/api/presenca', { method: 'POST', body: JSON.stringify({}) });
  ok('servidor conta o totem como ligado', presenca.telas >= 1, `telas=${presenca.telas}`);

  await painel.waitForFunction(
    () => document.getElementById('pulsoBarra').textContent.includes('telão ligado'),
    { timeout: 12000 },
  ).then(() => ok('painel mostra "telão ligado"', true))
   .catch(async () => ok('painel mostra "telão ligado"', false,
     await painel.locator('#pulsoBarra').textContent()));

  // ------------------------------------------------ 8. aviso de fora do ar
  const avisoVisivel = await totem.locator('#aviso.no-ar').count();
  ok('totem nao acusa "sem conexao" com o servidor de pe', avisoVisivel === 0);

  await navegador.close();
  const falhas = passos.filter((p) => !p.certo);
  console.log(`\n${passos.length - falhas.length}/${passos.length} passaram`);
  process.exit(falhas.length ? 1 : 0);
})();
