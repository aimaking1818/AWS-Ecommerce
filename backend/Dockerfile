FROM node:24-alpine AS build
WORKDIR /app
COPY . .
RUN --mount=type=cache,target=/root/.npm --mount=type=secret,id=npm_ca \
    if [ -r /run/secrets/npm_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/npm_ca; fi; \
    npm ci --omit=dev --workspace @cloudcommerce/backend && \
    mkdir -p /runtime/backend /runtime/scripts && \
    cp -r node_modules package.json database shared workers /runtime/ && \
    cp -r backend/package.json backend/src /runtime/backend/ && \
    cp -r scripts/db.js scripts/aws /runtime/scripts/ && chmod -R a+rX /runtime

FROM node:24-alpine
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build /runtime/ ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=4s --start-period=10s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:3000/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","backend/src/server.js"]
