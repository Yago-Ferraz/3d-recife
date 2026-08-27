#!/usr/bin/env bash
# Prepara o MDT do PE3D: junta as folhas, converte o referencial altimétrico e
# gera o terreno que o Cesium consome.
#
# Pré-requisito MANUAL: baixar o MDT em https://pe3d.pe.gov.br (exige cadastro)
# e extrair os .tif em dados/brutos/pe3d/mdt/
set -euo pipefail

# O PE3D entrega em UTM SIRGAS 2000 fuso 25S (EPSG:31985), cotas ortométricas.
ENTRADA="${ENTRADA:-/dados/brutos/pe3d/mdt}"
SAIDA="${SAIDA:-/dados/derivados}"
MDT="${SAIDA}/mdt_recife.tif"

mkdir -p "$SAIDA"

if ! ls "$ENTRADA"/*.tif "$ENTRADA"/*.tiff >/dev/null 2>&1; then
  cat <<AVISO

  ┌────────────────────────────────────────────────────────────────────────┐
  │  MDT do PE3D não encontrado — o terreno fica desligado                 │
  └────────────────────────────────────────────────────────────────────────┘

  O projeto continua funcionando sem ele: os prédios aparecem sobre o
  elipsoide liso, sem relevo. O terreno é opcional.

  Para ligar, baixe o MDT (gratuito, mas o portal exige cadastro e captcha,
  então não dá para automatizar):

      https://www.pe3d.pe.gov.br/mapa.php

      1. Cadastrar-se  (nenhum produto é cobrado)
      2. Tipo do Arquivo:  Modelo Digital de Terreno (RASTER)
         ⚠  NÃO marque "Elevação" — no PE3D isso é o topo de tudo
            (telhados e árvores), não o chão nu
      3. Camadas:  trocar "Quadrículas" (o padrão) para "Municípios"
      4. Município:  RECIFE     (verde escuro no mapa = tudo disponível)
      5. Extrair os .tif em:

             ${ENTRADA}

      6. Rodar de novo:  make terreno && make cotas

  O Recife está na escala 1:1.000, a de maior precisão do programa.

AVISO
  # Sai com 0: o terreno é opcional. Faltar o MDT não é erro, é estado.
  exit 0
fi

echo "==> Folhas encontradas: $(ls "$ENTRADA"/*.tif "$ENTRADA"/*.tiff 2>/dev/null | wc -l)"
gdalinfo "$(ls "$ENTRADA"/*.tif "$ENTRADA"/*.tiff 2>/dev/null | head -1)" | grep -E "Size is|Pixel Size|EPSG|Coordinate System" | head -6

# ── 1. Juntar as folhas num mosaico virtual ────────────────────────────────
# VRT é um XML que referencia os arquivos originais sem copiar dados. Isso
# evita gerar um TIFF gigante só para tratar as folhas como uma coisa só.
echo "==> Montando mosaico virtual"
gdalbuildvrt -q "${SAIDA}/mdt.vrt" "$ENTRADA"/*.tif "$ENTRADA"/*.tiff 2>/dev/null

# ── 2. Referencial altimétrico ─────────────────────────────────────────────
# As cotas do PE3D são ORTOMÉTRICAS (referidas ao geoide). O Cesium trabalha
# em altura ELIPSOIDAL. Sem converter, a cidade inteira desloca na vertical de
# forma uniforme — e uniforme é traiçoeiro, porque *parece* certo.
#
# A conversão usa o modelo de ondulação geoidal. O ideal é o MAPGEO do IBGE;
# na ausência dele, o EGM2008 que vem com o PROJ resolve com erro menor.
echo "==> Convertendo ortométrico -> elipsoidal"
if gdalwarp -q -s_srs "EPSG:31985+3855" -t_srs "EPSG:4979" \
     -r bilinear -of GTiff \
     -co COMPRESS=DEFLATE -co TILED=YES -co BIGTIFF=IF_SAFER \
     "${SAIDA}/mdt.vrt" "$MDT" 2>/dev/null; then
  echo "    conversão aplicada (EGM2008 -> elipsoidal)"
else
  echo "    [AVISO] grade geoidal indisponível no PROJ desta imagem."
  echo "            Reprojetando SEM correção vertical — as cotas seguem"
  echo "            ortométricas e a cidade ficará deslocada em Z."
  echo "            Para corrigir: instalar a grade do MAPGEO/IBGE ou rodar"
  echo "            'projsync --area-of-use Brazil' no container."
  gdalwarp -q -t_srs EPSG:4326 -r bilinear -of GTiff \
    -co COMPRESS=DEFLATE -co TILED=YES -co BIGTIFF=IF_SAFER \
    "${SAIDA}/mdt.vrt" "$MDT"
fi

# ── 3. Pirâmide de overviews ───────────────────────────────────────────────
# Versões reduzidas embutidas no arquivo. Sem elas, amostrar ou desenhar uma
# área grande obriga a ler o raster inteiro na resolução máxima.
echo "==> Gerando overviews"
gdaladdo -q -r average "$MDT" 2 4 8 16 32

echo
echo "==> Pronto: ${MDT}"
gdalinfo "$MDT" | grep -E "Size is|Pixel Size|Band 1" | head -3
echo
echo "    Próximo passo: make cotas   (amostra o MDT sob cada footprint)"
