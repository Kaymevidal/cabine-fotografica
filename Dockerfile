# ---------------------------------------------------------------------------
# Natal no Jess Burger — imagem unica, o npm install acontece aqui dentro.
# Quem roda o container nao precisa ter Node nem npm na maquina.
# ---------------------------------------------------------------------------
FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

# as dependencias entram numa camada propria: so reinstala quando mudam
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# o resto do sistema
COPY server.js ./
COPY src ./src
COPY scripts ./scripts
COPY public ./public

# as fotos da noite ficam aqui (montado como volume no compose)
RUN mkdir -p /app/fotos
VOLUME ["/app/fotos"]

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=4s --start-period=8s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/fotos >/dev/null 2>&1 || exit 1

CMD ["node", "server.js"]
