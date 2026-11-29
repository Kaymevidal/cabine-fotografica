const { chromium } = require('playwright');
const { execSync, spawn } = require('child_process');

const BASE = 'http://localhost:3100';
const ok = (n, c, d = '') => console.log(`${c ? 'OK  ' : 'FALHOU '} ${n}${d ? ' — ' + d : ''}`);
const avisando = (p) => p.locator('#aviso').evaluate((n) => n.classList.contains('no-ar'));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const nav = await chromium.launch({});
  const totem = await nav.newPage();
  await totem.goto(`${BASE}/totem/`);
  await espera(2000);
  ok('com o servidor de pe, sem aviso', (await avisando(totem)) === false);

  // mata o servidor
  // mata pelo PID que esta ouvindo a porta: um pkill por padrao de linha
  // de comando acaba acertando o proprio processo do teste
  const pid = execSync("lsof -ti tcp:3100 -sTCP:LISTEN | head -1").toString().trim();
  if (!pid) { console.log('FALHOU  nao achei o servidor na porta 3100'); process.exit(1); }
  execSync(`kill ${pid}`);
  await espera(1800);
  const logo = await avisando(totem);
  ok('1,8s depois da queda ainda nao acusa (nao pisca)', logo === false,
    logo ? 'avisou cedo demais' : '');

  await espera(5000);
  const depois = await avisando(totem);
  ok('~7s depois da queda o aviso sobe', depois === true,
    depois ? '' : 'queda real passou despercebida');

  // levanta de novo
  const servidor = spawn('node', ['server.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: '3100' },
    stdio: 'ignore',
    detached: true,
  });
  servidor.unref();
  await espera(6000);
  const voltou = await avisando(totem);
  ok('aviso some quando o servidor volta', voltou === false,
    voltou ? 'ficou preso no aviso' : '');

  await nav.close();
  process.exit(0);
})();
