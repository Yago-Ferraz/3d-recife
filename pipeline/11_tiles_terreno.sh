#!/usr/bin/env bash
# Gera os ladrilhos de terreno que o Cesium consome, a partir do mosaico do MDT.
#
# O formato é quantized-mesh: cada ladrilho carrega uma malha de triângulos com
# as alturas, não uma imagem. A pirâmide segue a mesma lógica z/x/y dos tiles de
# mapa — o Cesium baixa só o que a câmera vê, no detalhe que a distância pede.
set -euo pipefail

DERIVADOS="${DERIVADOS:-/dados/derivados}"
MDT="${DERIVADOS}/mdt_recife.tif"
MDT_4326="${DERIVADOS}/mdt_recife_4326.tif"
SAIDA="${SAIDA:-${DERIVADOS}/terreno}"

# Nível máximo de detalhe. Com pixel de 1 m, o nível 15 já entrega o que o dado
# tem; ir além só multiplica arquivos sem acrescentar informação.
NIVEL_MAX="${NIVEL_MAX:-15}"

if [[ ! -f "$MDT" ]]; then
  echo "==> ${MDT} não encontrado. Rode antes: make terreno"
  exit 0
fi

mkdir -p "$SAIDA"

# ── 1. Reprojetar para graus ───────────────────────────────────────────────
# O ctb-tile trabalha em EPSG:4326. O mosaico fica em UTM porque é lá que a
# amostragem dos footprints acontece — cada consumidor quer um sistema, e
# converter uma vez é mais barato que converter a cada uso.
if [[ ! -f "$MDT_4326" ]]; then
  echo "==> Reprojetando o MDT para EPSG:4326"
  gdalwarp -q -t_srs EPSG:4326 -r bilinear -of GTiff \
    -co COMPRESS=DEFLATE -co TILED=YES -co BIGTIFF=IF_SAFER -co NUM_THREADS=ALL_CPUS \
    "$MDT" "$MDT_4326"
  gdaladdo -q -r average "$MDT_4326" 2 4 8 16 32
else
  echo "==> ${MDT_4326} já existe"
fi

echo "==> Gerando ladrilhos até o nível ${NIVEL_MAX}"
echo "    (a primeira passada demora — são milhares de arquivos)"

# ── 2. Os ladrilhos ────────────────────────────────────────────────────────
ctb-tile -f Mesh -C -N -s "$NIVEL_MAX" -e 0 -o "$SAIDA" "$MDT_4326"

# ── 3. O layer.json ────────────────────────────────────────────────────────
# Segunda passada, obrigatória: descreve a pirâmide (níveis, extensão, formato).
# É o arquivo que o Cesium lê primeiro; sem ele os ladrilhos são inúteis.
echo "==> Gerando layer.json"
ctb-tile -f Mesh -C -N -l -s "$NIVEL_MAX" -e 0 -o "$SAIDA" "$MDT_4326"

echo
echo "==> Pronto: ${SAIDA}"
echo "    ladrilhos : $(find "$SAIDA" -name '*.terrain' | wc -l)"
echo "    tamanho   : $(du -sh "$SAIDA" | cut -f1)"
[[ -f "${SAIDA}/layer.json" ]] && echo "    layer.json: ok" || echo "    layer.json: FALTANDO"
echo
echo "    Recarregue a aplicação — a opção 'Terreno do PE3D' deve estar ativa."
