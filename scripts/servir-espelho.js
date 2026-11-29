'use strict';

/**
 * Sobe demo-vercel/ na sua máquina imitando as reescritas do vercel.json,
 * para testar a versão da web sem precisar de deploy.
 *
 *   node scripts/servir-espelho.js            (porta 3200)
 *
 * Não substitui a Vercel em uma coisa: aqui o processo é um só, então o
 * estado nunca se perde. Na Vercel cada cópia da função tem a sua memória,
 * e é daí que vem a sensação de que as fotos somem. Veja /api/diag.
 */

const path = require('path');
const express = require('express');

const raiz = path.join(__dirname, '..', 'demo-vercel');
const funcao = require(path.join(raiz, 'api', 'app.js'));

const app = express();
app.use(express.json({ limit: '12mb' }));

/** adapta a assinatura da Vercel (req.query, res.status().json()) */
function rota(parametros) {
  return (req, res) => {
    req.query = { ...req.query, ...parametros(req) };
    return funcao(req, res);
  };
}

app.all('/api/config', rota(() => ({ rota: 'config' })));
app.all('/api/fotos', rota(() => ({ rota: 'fotos' })));
app.all('/api/presenca', rota(() => ({ rota: 'presenca' })));
app.all('/api/diag', rota(() => ({ rota: 'diag' })));
// o curinga nomeado ("*sub") so existe no Express 5; aqui vale os dois
app.all(/^\/api\/painel\/(.+)$/, rota((req) => ({ rota: 'painel', sub: req.params[0] })));

app.use(express.static(raiz, { extensions: ['html'] }));
app.get('/', (_req, res) => res.redirect('/totem/'));

const PORTA = Number(process.env.PORT || 3200);
app.listen(PORTA, () => {
  console.log('');
  console.log(`  espelho da web em http://localhost:${PORTA}`);
  console.log(`  totem   ->  http://localhost:${PORTA}/totem/`);
  console.log(`  cabine  ->  http://localhost:${PORTA}/cabine/`);
  console.log(`  painel  ->  http://localhost:${PORTA}/painel/`);
  console.log('');
});
