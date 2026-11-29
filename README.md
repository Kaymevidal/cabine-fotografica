# Natal no Jess Burger — cabine de fotos para totem

Sistema para totem de evento: o telão mostra um QR Code, a pessoa lê com o celular,
tira uma foto com efeito de Natal e a foto entra na hora no slide do totem.
No final, ela compartilha no Instagram pelo próprio celular.

```
   TOTEM (telão)                           CELULAR DA PESSOA
   ┌─────────────────────┐                 ┌──────────────┐
   │  slide das fotos    │   lê o QR  ──>  │  cabine      │
   │                     │                 │  8 efeitos   │
   │  [QR]  Toque para   │  <── socket ──  │  10 adesivos │
   │        tirar a sua  │   foto nova     │  compartilha │
   └─────────────────────┘                 └──────────────┘
```

## O que já funciona

- **Telão do totem**: as fotos da noite passam em slide dentro de uma moldura de
  latão, com poeira lenta atravessando a luz. Embaixo, um botão **"Tire a sua"**.
  Ao tocar, o QR Code toma a tela por 25 segundos e o slide volta sozinho — ou
  volta na hora, assim que a foto daquela pessoa chega.
- **Foto nova fura a fila**: assim que alguém envia, a foto aparece na hora no
  telão com o selo "acabou de chegar" e fica alguns segundos a mais na tela.
- **Cabine no celular**: câmera ao vivo com o efeito já aplicado na prévia,
  contagem 3-2-1, flash, conferir antes de enviar.
- **12 efeitos**, cinco deles seguindo o rosto pelo FaceMesh do MediaPipe:
  Papai Noel (gorro e barba), só o gorro, Rena, Óculos de neve e o Abraço do
  Nino — um urso polar nosso, desenhado do zero, com cachecol nas listras da
  casa. O modelo fica em `public/assets/visao`, então roda sem internet.
- **Autorização de imagem** antes da foto: sem o aceite o envio é recusado pelo
  servidor, e o consentimento fica gravado no banco com data e versão do termo.
- **Identidade visual**: carvão, brasa, mel e o creme do pão — a direção vem da
  chapa, não do Natal de plástico; o verde entra com conta-gotas. Tipografia Alfa
  Slab One (placa de menu) e Archivo. As fontes ficam no próprio projeto
  (`public/assets/fontes`), então o totem não depende da internet da casa para
  renderizar certo.
- **10 adesivos** que a pessoa arrasta com o dedo, gira e redimensiona com dois
  dedos, e tira tocando duas vezes.
- **Compartilhar no Instagram** pelo menu nativo do celular (Web Share API), com
  download automático como alternativa.
- **Painel de moderação** com senha para tirar foto imprópria do telão na hora.
- **Acervo que não se apaga**: as fotos ficam na pasta `fotos/` e os dados em
  SQLite (`fotos/natal.db`). O telão roda todas as fotos já tiradas, de todos os
  eventos. O painel tira a foto do telão sem apagar o arquivo nem o
  consentimento.

## Rodando

```bash
npm install
cp .env.example .env     # ajuste o nome do evento e a senha do painel
npm start
```

No Windows, dá para pular o terminal: dê dois cliques em **`iniciar-totem.bat`**.
Ele instala as dependências na primeira vez, sobe o servidor e abre o Chrome em
tela cheia já no totem.

| Tela | Endereço | Onde abrir |
| --- | --- | --- |
| Totem | `http://localhost:3000/totem/` | no PC ligado ao telão, em tela cheia (F11) |
| Cabine | `http://SEU-IP:3000/cabine` | é o que vai dentro do QR Code |
| Painel | `http://localhost:3000/painel/` | no celular de quem estiver cuidando |

O QR Code é gerado sozinho com o IP da máquina na rede. Se for usar um domínio ou
túnel, preencha `PUBLIC_URL` no `.env`.

## Rodando com Docker

O `npm install` acontece dentro do container — a máquina do totem não precisa
ter Node nem npm, só o Docker.

```bash
docker compose up -d --build
```

No Windows, dê dois cliques em **`iniciar-docker.bat`**.

**Um ajuste obrigatório antes de subir:** o container não enxerga o IP do PC, então
o QR Code sairia errado. Abra o `docker-compose.yml` e troque o `PUBLIC_URL` pelo
IP da máquina do totem na rede:

```yaml
PUBLIC_URL: "http://192.168.0.100:3000"
```

Descubra o IP com `ipconfig` (procure "Endereço IPv4").

A pasta `fotos/` fica montada no PC, então as fotos da noite não se perdem se o
container reiniciar. Comandos do dia a dia:

```bash
docker compose logs -f     # acompanhar
docker compose restart     # reiniciar
docker compose down        # parar
```

O build precisa de internet na primeira vez, para baixar a imagem do Node e as
dependências. Depois disso roda offline.

## HTTPS — leia antes do evento

**O navegador do celular só libera a câmera em `localhost` ou em `https`.**
Em `http://192.168.x.x` a câmera não abre. Há duas saídas:

**1. Certificado local (rede da Jess Burger, sem internet)**

```bash
npm run certificado      # precisa do OpenSSL instalado
```

O script cria `certs/` com o certificado do IP da máquina e o servidor passa a
subir em HTTPS sozinho. Depois coloque no `.env`:

```
PUBLIC_URL=https://192.168.0.XX:3000
```

No primeiro acesso o celular avisa que o certificado não é conhecido — a pessoa
toca em "Avançado" e "Continuar". É normal em rede local, mas atrapalha no corre
do evento: teste antes com dois ou três celulares diferentes.

**2. Túnel https (precisa de internet no local)**

```bash
cloudflared tunnel --url http://localhost:3000
```

Pegue o endereço `https://...trycloudflare.com` que aparecer e coloque em
`PUBLIC_URL`. É o caminho mais tranquilo: nenhum aviso de certificado no celular.

Se nada disso der certo na hora, o sistema ainda funciona: a cabine detecta que a
câmera foi bloqueada e oferece o botão **"Usar a câmera do celular"**, que abre o
aplicativo nativo. A pessoa tira a foto lá e os efeitos são aplicados aqui.

## Configuração (`.env`)

| Variável | Para que serve |
| --- | --- |
| `PORT` | porta do servidor (padrão 3000) |
| `PUBLIC_URL` | endereço que vai no QR Code; vazio = IP da rede local |
| `NOME_EVENTO` | título que aparece no totem e no celular |
| `SENHA_PAINEL` | senha do `/painel` |
| `INSTAGRAM` | perfil impresso na foto e sugerido no story |
| `SEGUNDOS_POR_FOTO` | tempo de cada foto na tela |

## Estrutura

```
server.js                 Express + Socket.IO, API e HTTPS opcional
src/config.js             .env, IP da rede e padrões
src/storage.js            fotos em disco + indice.json
src/qr.js                 QR Code em SVG
scripts/certificado.js    certificado autoassinado para a rede local
public/totem/             tela do telão
public/cabine/            tela do celular (efeitos.js tem os efeitos)
public/painel/            painel da casa
fotos/                    as fotos da noite (fora do Git)
```

## API

| Método | Rota | O que faz |
| --- | --- | --- |
| `GET` | `/api/config` | nome do evento, QR em SVG e os ajustes do slide |
| `GET` | `/api/fotos` | o acervo inteiro, na ordem escolhida no painel |
| `POST` | `/api/fotos` | recebe `{ imagem, efeito, consentiu, versaoTermo }` e avisa o totem |

As rotas abaixo pedem a senha no header `x-senha` (ou `?senha=` nos downloads,
porque o navegador não manda header quando baixa arquivo).

| Método | Rota | O que faz |
| --- | --- | --- |
| `GET` | `/api/painel/fotos` | acervo completo, com a marca de quem está fora do telão |
| `POST` | `/api/painel/fotos/lote` | `{ ids, acao }` — `ocultar` ou `devolver` |
| `GET` | `/api/painel/zip` | baixa tudo, ou só `?ids=a,b,c` |
| `GET` | `/api/painel/consentimentos.csv` | planilha das autorizações de imagem |
| `GET`/`PUT` | `/api/painel/ajustes` | transição, tempo, ordem, tempo do código, selo |
| `POST` | `/api/painel/telao` | `pausar`, `seguir`, `pular`, `fixar`, `mostrarCodigo`, `fecharCodigo`, `recarregar` |
| `GET` | `/api/painel/resumo` | total, por dia, por efeito, horário de pico |

Eventos de socket: `foto:nova`, `foto:removida`, `fotos:devolvidas`,
`ajustes:mudou` e `telao:comando`.

## Painel da casa

Fica em `/painel`, protegido pela senha do `.env` (`SENHA_PAINEL`). Foi desenhado
para ser usado no celular, de pé, no meio do salão. Cinco abas:

- **Fotos** — o acervo todo. Toque nas fotos para escolher, e então baixe as
  escolhidas num zip, fixe uma no telão, tire do telão ou devolva. Tirar do telão
  nunca apaga o arquivo: só esconde a foto do slide.
- **Telão ao vivo** — pausar, seguir, pular, mostrar ou fechar o código e mandar o
  telão recarregar, sem tocar no computador do totem.
- **Slide** — transição (dissolve, corte seco, deslizar, empurrar, zoom lento),
  segundos por foto, ordem, quanto tempo o código fica na tela e o selo da foto
  recém-chegada. Muda no telão no mesmo instante.
- **Resumo** — total, quantas estão no telão, horário de pico, fotos por dia e
  efeitos mais usados.
- **Acervo** — baixa todas as fotos num zip e a planilha de autorizações.

## Checklist do dia do evento

1. Subir o servidor e deixar o totem em tela cheia (F11), com o PC sem suspender.
2. Ler o QR com dois celulares diferentes, um Android e um iPhone.
3. Abrir o `/painel` no celular de quem estiver na porta.
4. Deixar a pasta `fotos/` numa partição com espaço — cada foto tem cerca de 300 KB.
5. No fim da noite, baixar o zip pelo painel — as fotos ficam no banco para sempre,
   mas uma cópia fora do totem não custa nada.

## Aviso aos convidados

A foto entra num telão público. Vale deixar uma plaquinha no totem dizendo que as
fotos aparecem no telão durante o evento e são apagadas depois — e alguém de olho
no painel.

---

Feito por [KVM System](https://kvmsystem.com.br) · MIT
