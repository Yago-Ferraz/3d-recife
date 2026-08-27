#!/usr/bin/env bash
# Importa a base "Edificações 3D" da PCR para uma tabela de staging no PostGIS.
# Rode de dentro do container web:  docker compose exec web bash pipeline/02_importar.sh
set -euo pipefail

ZIP="${ZIP:-/dados/brutos/edificacoes-3d.zip}"
CAMADA="Edificacoes 3D"
TABELA="${TABELA:-staging_edif3d}"
PG="PG:host=${POSTGRES_HOST} dbname=${POSTGRES_DB} user=${POSTGRES_USER} password=${POSTGRES_PASSWORD}"

# /vsizip/ é o sistema de arquivos virtual do GDAL: lê de dentro do ZIP em
# streaming. Evita descompactar 605 MB em disco.
ORIGEM="/vsizip/${ZIP}/${CAMADA}.geojson"

echo "==> Importando ${ORIGEM} -> ${TABELA}"
time ogr2ogr \
  -f PostgreSQL "$PG" "$ORIGEM" \
  -nln "$TABELA" \
  -overwrite \
  -nlt MULTIPOLYGONZ \
  -lco GEOMETRY_NAME=geom \
  -lco SPATIAL_INDEX=NONE \
  -lco UNLOGGED=YES \
  -lco FID=fid \
  -gt 65536 \
  --config PG_USE_COPY YES \
  --config OGR_TRUNCATE YES \
  -progress

echo "==> Criando índice espacial (depois da carga, de propósito)"
PGPASSWORD="$POSTGRES_PASSWORD" psql -h "$POSTGRES_HOST" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 <<SQL
CREATE INDEX ${TABELA}_geom_idx ON ${TABELA} USING GIST (geom);
ANALYZE ${TABELA};
SQL

echo "==> Pronto."
PGPASSWORD="$POSTGRES_PASSWORD" psql -h "$POSTGRES_HOST" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT count(*) AS feicoes FROM ${TABELA};"
