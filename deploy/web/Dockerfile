# Website service on Railway (ieee-sooners-web). Build context: the repository root.
# Stage 1 prerenders the static site with Vinext; stage 2 serves dist/client with Caddy.
# The API (server/) is a separate Railway service with its own build. See docs/BACKEND.md.

# Base images are pinned by digest as well as tag, so a re-pushed tag can't change what ships.
# Dependabot (.github/dependabot.yml) proposes updates for both.
FROM node:22.23.4-bookworm-slim@sha256:5ec23b7c622b00547753bc6ffd78085dd868a68aeb41c8e0a1418f033e13d96d AS build
WORKDIR /app

# Railway passes service variables to declared build args. The site embeds the API
# address at build time, so a change to it needs a redeploy of this service.
# Never declare an ARG for a secret: build args end up in the image history.
ARG NEXT_PUBLIC_API_URL=""
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

FROM caddy:2.11.8-alpine@sha256:f6228111e5fafa1a5238258d0858e103f10599b8d1659a146e7726681a002bb9
COPY deploy/web/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist/client /srv
# Run as an unprivileged user. Caddy keeps its state in /config and /data (XDG paths in the image).
RUN addgroup -S caddy && adduser -S -D -H -G caddy caddy && chown -R caddy:caddy /config /data
USER caddy
# Railway sets PORT; the Caddyfile listens on it (8080 when run elsewhere, since a non-root
# user can't bind ports below 1024). It also reads NEXT_PUBLIC_API_URL at runtime for the CSP.
EXPOSE 8080
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
