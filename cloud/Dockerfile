FROM node:24-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM rust:1.93-slim-bookworm AS server
WORKDIR /server
COPY server/Cargo.toml server/Cargo.lock ./
COPY server/src ./src
RUN cargo build --release --locked

FROM debian:bookworm-slim
COPY --from=server /server/target/release/cloud /usr/local/bin/cloud
COPY --from=web /web/dist /srv/web
ENV BIND_ADDR=0.0.0.0:8080 WEB_DIR=/srv/web
USER 65534:65534
EXPOSE 8080
ENTRYPOINT ["cloud"]
