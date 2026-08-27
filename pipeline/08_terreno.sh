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

mkdir -p "$SAIDA" "$ENTRADA"

# ── 0. Descompactar o que vier do portal ───────────────────────────────────
# O PE3D entrega em ZIP (às vezes RAR). Descompactamos aqui para você não
# precisar fazer à mão — e de forma idempotente: um arquivo já extraído tem a
# marca .extraido ao lado e é pulado nas execuções seguintes.
shopt -s nullglob
for pacote in "$ENTRADA"/*.zip "$ENTRADA"/*.ZIP "$ENTRADA"/*.rar "$ENTRADA"/*.RAR; do
  marca="${pacote}.extraido"
  [[ -f "$marca" ]] && continue

  echo "==> Extraindo $(basename "$pacote")"
  case "${pacote,,}" in
    *.zip)
      # -o sobrescreve sem perguntar; -j descarta a estrutura de pastas, para
      # os .tif caírem todos no mesmo lugar independente de como vieram.
      if unzip -oj -q "$pacote" -d "$ENTRADA"; then
        touch "$marca"
      else
        echo "    [ERRO] falha ao extrair. Arquivo incompleto?"
      fi
      ;;
    *.rar)
      if command -v unrar >/dev/null 2>&1; then
        unrar e -o+ -idq "$pacote" "$ENTRADA/" && touch "$marca"
      elif command -v 7z >/dev/null 2>&1; then
        7z e -y -bso0 -o"$ENTRADA" "$pacote" && touch "$marca"
      else
        echo "    [ERRO] RAR encontrado mas não há unrar nem 7z na imagem."
        echo "           Extraia à mão, ou baixe em ZIP no portal."
      fi
      ;;
  esac
done
shopt -u nullglob

shopt -s nullglob
rasters=("$ENTRADA"/*.tif "$ENTRADA"/*.tiff)
shopt -u nullglob

if [[ ${#rasters[@]} -eq 0 ]]; then
  shopt -s nullglob
  pacotes=("$ENTRADA"/*.zip "$ENTRADA"/*.rar)
  shopt -u nullglob
  if [[ ${#pacotes[@]} -gt 0 ]]; then
    cat <<PACOTE

  ==> Há pacotes em ${ENTRADA}, mas nenhum .tif saiu deles.

      Verifique se o download terminou por completo e se o produto baixado é
      o "Modelo Digital de Terreno (RASTER)" — os produtos XYZ vêm em texto,
      não em raster, e não servem aqui.

PACOTE
    exit 0
  fi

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
      5. Colocar os arquivos (pode ser o .zip direto) em:

             ${ENTRADA}

         Este script descompacta sozinho.

      6. Rodar de novo:  make terreno && make cotas

  O Recife está na escala 1:1.000, a de maior precisão do programa.

AVISO
  # Sai com 0: o terreno é opcional. Faltar o MDT não é erro, é estado.
  exit 0
fi

echo "==> Folhas encontradas: ${#rasters[@]}"
gdalinfo "${rasters[0]}" | grep -E "Size is|Pixel Size|EPSG|Coordinate System" | head -6

# ── 1. Juntar as folhas num mosaico virtual ────────────────────────────────
# VRT é um XML que referencia os arquivos originais sem copiar dados. Isso
# evita gerar um TIFF gigante só para tratar as folhas como uma coisa só.
echo "==> Montando mosaico virtual"
gdalbuildvrt -q "${SAIDA}/mdt.vrt" "${rasters[@]}"

# ── 2. Referencial altimétrico ─────────────────────────────────────────────
# As cotas do PE3D são ORTOMÉTRICAS (referidas ao geoide). O Cesium trabalha
# em altura ELIPSOIDAL. Sem converter, a cidade inteira desloca na vertical de
# forma uniforme — e uniforme é traiçoeiro, porque *parece* certo.
#
# A conversão usa o modelo de ondulação geoidal. O ideal é o MAPGEO do IBGE;
# na ausência dele, o EGM2008 que vem com o PROJ resolve com erro menor.
# O destino é o MESMO EPSG:31985 da origem: só o Z muda, o plano horizontal
# fica em UTM (metros). Manter em metros importa porque é neste raster que a
# amostragem dos footprints acontece — em graus, a declividade sairia distorcida.
echo "==> Convertendo ortométrico -> elipsoidal (mantendo UTM 25S)"
if gdalwarp -q -s_srs "EPSG:31985+3855" -t_srs "EPSG:31985" \
     -r bilinear -of GTiff -tr 1 1 \
     -co COMPRESS=DEFLATE -co TILED=YES -co BIGTIFF=IF_SAFER -co NUM_THREADS=ALL_CPUS \
     "${SAIDA}/mdt.vrt" "$MDT" 2>/dev/null; then
  echo "    conversão aplicada (EGM2008 -> elipsoidal)"
else
  echo "    [AVISO] grade geoidal indisponível no PROJ desta imagem."
  echo "            Seguindo SEM correção vertical — as cotas continuam"
  echo "            ortométricas e a cidade ficará deslocada em Z."
  echo "            Para corrigir: rodar 'projsync --area-of-use Brazil'"
  echo "            no container, ou instalar a grade do MAPGEO/IBGE."
  gdal_translate -q -of GTiff \
    -co COMPRESS=DEFLATE -co TILED=YES -co BIGTIFF=IF_SAFER -co NUM_THREADS=ALL_CPUS \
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
