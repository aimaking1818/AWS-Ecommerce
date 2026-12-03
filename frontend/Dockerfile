FROM node:24-alpine AS build
WORKDIR /app
COPY . .
RUN --mount=type=cache,target=/root/.npm --mount=type=secret,id=npm_ca \
    if [ -r /run/secrets/npm_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/npm_ca; fi; \
    npm ci --workspace @cloudcommerce/frontend && npm run build --workspace @cloudcommerce/frontend

FROM nginx:1.28-alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist/ /usr/share/nginx/html/
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s --retries=3 CMD wget -Y off -q -O /dev/null http://127.0.0.1/ || exit 1
