# Testes

Precisam do Playwright e de um servidor de pé. Instale uma vez:

```
npm install --no-save playwright
npx playwright install chromium
```

## Sistema instalado (com WebSocket)

```
PORT=3100 npm start      # numa janela
npm run teste            # noutra
```

- `salvar.js` — o painel não escreve no telão antes do Salvar; o Salvar
  aplica fotos e ajustes de uma vez; Descartar não deixa rastro; o painel
  mostra quantos telões estão ligados.
- `queda.js` — derruba o servidor de propósito: o aviso de "sem conexão"
  não pode piscar numa falha curta, tem de subir numa queda real e sumir
  sozinho quando o servidor volta.

## Espelho da web (sem WebSocket, como na Vercel)

```
npm run espelhar
PORT=3200 node scripts/servir-espelho.js
npm run teste:espelho
```
