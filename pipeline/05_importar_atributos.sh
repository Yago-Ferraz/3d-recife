#!/usr/bin/env bash
# Camadas de endereço e de pavimentos. Ambas ligam à base 3D pela chave DSQFL.
set -euo pipefail

PG="PG:host=${POSTGRES_HOST} dbname=${POSTGRES_DB} user=${POSTGRES_USER} password=${POSTGRES_PASSWORD}"

importar() {
  echo "==> $1 -> $2"
  ogr2ogr -f PostgreSQL "$PG" "/dados/brutos/$1" \
    -nln "$2" -overwrite \
    -lco GEOMETRY_NAME=geom -lco FID=fid \
    -lco SPATIAL_INDEX=NONE -lco UNLOGGED=YES \
    -gt 65536 --config PG_USE_COPY YES -progress
}

importar edificacoes-lotes.geojson       staging_edif_lotes
importar edificacoes-pavimentos.geojson  staging_edif_pav

# Índices na chave de join, não na geometria: aqui o cruzamento é por atributo.
PGPASSWORD="$POSTGRES_PASSWORD" psql -h "$POSTGRES_HOST" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 <<'SQL'
CREATE INDEX ON staging_edif_lotes (dsqfl);
CREATE INDEX ON staging_edif_pav   (dsqfl);
ANALYZE staging_edif_lotes;
ANALYZE staging_edif_pav;
SELECT 'lotes' AS camada, count(*) FROM staging_edif_lotes
UNION ALL SELECT 'pavimentos', count(*) FROM staging_edif_pav;
SQL
