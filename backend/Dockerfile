# Build context: the repository root. One image per service, picked with --build-arg APP.
ARG NODE_IMAGE=node:26-alpine

FROM ${NODE_IMAGE} AS base
COPY --from=ghcr.io/pnpm/pnpm:12-alpine /opt/pnpm /opt/pnpm
RUN for bin in pnpm pnpx; do ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin"; done

FROM base AS build
ARG APP
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY backend ./backend
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm install --store-dir /var/cache/pnpm --frozen-lockfile --filter "@remcheck/${APP}..." --filter .
RUN pnpm exec tsc -b "backend/apps/${APP}"
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm --filter "@remcheck/${APP}" --prod deploy --store-dir /var/cache/pnpm /out

FROM ${NODE_IMAGE}
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out ./
# A fresh named volume mounted here takes this owner, so the service can write photos.
RUN mkdir -p /data/photos && chown node:node /data/photos
USER node
CMD ["node", "dist/main.js"]
