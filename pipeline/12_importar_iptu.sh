#!/usr/bin/env bash
# Importa o cadastro do IPTU como pontos.
#
# O CSV traz latitude/longitude em 69,5% dos registros — o dicionário de dados
# publicado não menciona esses campos, mas eles estão lá. Isso dispensa
# geocodificação por logradouro.
set -euo pipefail

CSV="${CSV:-/dados/brutos/iptu-2026.csv}"
TABELA="${TABELA:-staging_iptu}"
PG="PG:host=${POSTGRES_HOST} dbname=${POSTGRES_DB} user=${POSTGRES_USER} password=${POSTGRES_PASSWORD}"

# O driver CSV do GDAL monta a geometria a partir de duas colunas quando
# recebe X_POSSIBLE_NAMES/Y_POSSIBLE_NAMES — não precisa de VRT.
# AUTODETECT_TYPE deixa os campos numéricos virarem número em vez de texto.
echo "==> Importando ${CSV} -> ${TABELA}"
time ogr2ogr -f PostgreSQL "$PG" "$CSV"   -nln "$TABELA" -overwrite   -a_srs EPSG:4326   -lco GEOMETRY_NAME=geom -lco FID=fid   -lco SPATIAL_INDEX=NONE -lco UNLOGGED=YES   -oo AUTODETECT_TYPE=YES   -oo X_POSSIBLE_NAMES=longitude -oo Y_POSSIBLE_NAMES=latitude   -oo KEEP_GEOM_COLUMNS=NO   -oo EMPTY_STRING_AS_NULL=YES   -gt 65536 --config PG_USE_COPY YES

echo "==> Índice espacial (depois da carga)"
PGPASSWORD="$POSTGRES_PASSWORD" psql -h "$POSTGRES_HOST" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 <<SQL
DELETE FROM ${TABELA} WHERE geom IS NULL OR ST_IsEmpty(geom);
CREATE INDEX ${TABELA}_geom_idx ON ${TABELA} USING GIST (geom);
ANALYZE ${TABELA};
SELECT count(*) AS registros_com_coordenada FROM ${TABELA};
SQL
