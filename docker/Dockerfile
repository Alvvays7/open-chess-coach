FROM node:22-slim AS build-step

COPY ./ /app/
WORKDIR /app
# npm ci installs exactly what package-lock.json lists.
RUN npm ci && npm run build

FROM nginx:mainline-alpine-slim

COPY --from=build-step /app/out /usr/share/nginx/html
COPY ./docker/nginx.default.conf /etc/nginx/conf.d/default.conf
