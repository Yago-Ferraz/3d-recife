#!/usr/bin/env bash
# Importa os limites de bairro. Usado no join espacial e para recortar a área
# de desenvolvimento.
set -euo pipefail

ORIGEM="${ORIGEM:-/dados/brutos/bairros-do-recife.geojson}"
TABELA="staging_bairros"
PG="PG:host=${POSTGRES_HOST} dbname=${POSTGRES_DB} user=${POSTGRES_USER} password=${POSTGRES_PASSWORD}"

echo "==> Importando ${ORIGEM} -> ${TABELA}"
ogr2ogr -f PostgreSQL "$PG" "$ORIGEM" \
  -nln "$TABELA" -overwrite \
  -nlt MULTIPOLYGON \
  -lco GEOMETRY_NAME=geom \
  -lco FID=fid \
  --config PG_USE_COPY YES

PGPASSWORD="$POSTGRES_PASSWORD" psql -h "$POSTGRES_HOST" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 <<'SQL'
ANALYZE staging_bairros;
SELECT count(*) AS bairros FROM staging_bairros;
SQL
