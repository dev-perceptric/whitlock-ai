# Postgres 16 (Alpine, same as before) with the pgvector extension added for Vault vector search.
# Keeping the Alpine base means the existing data folder works as is: no dump and restore.
FROM postgres:16-alpine
ARG PGVECTOR_VERSION=v0.8.0
RUN apk add --no-cache --virtual .build git build-base \
 && git clone --depth 1 --branch "$PGVECTOR_VERSION" https://github.com/pgvector/pgvector.git /tmp/pgvector \
 && cd /tmp/pgvector \
 && make with_llvm=no OPTFLAGS="" \
 && make with_llvm=no install \
 && cd / && rm -rf /tmp/pgvector \
 && apk del .build
