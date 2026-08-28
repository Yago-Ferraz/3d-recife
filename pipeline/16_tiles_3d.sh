#!/usr/bin/env bash
# Gera os 3D Tiles das edificações a partir da coluna geom_3d do PostGIS.
#
# O pg2b3dm percorre a tabela, agrupa os sólidos em tiles espaciais, funde cada
# grupo numa malha glTF e escreve a árvore descrita no tileset.json.
set -euo pipefail

SAIDA="${SAIDA:-/tiles/edificacoes}"
TABELA="${TABELA:-public.edificacoes_edificacao}"
COLUNA="${COLUNA:-geom_3d}"

# Atributos que vão DENTRO do tile. Lista curta de propósito: é peso que o
# usuário baixa em toda navegação. `id` para o clique buscar o resto por HTTP,
# `altura_m` para o Cesium colorir sem ida ao servidor.
ATRIBUTOS="${ATRIBUTOS:-id,altura_m}"

# Quantas feições por tile. Poucas = muitos arquivos e muita requisição; muitas
# = tiles pesados que travam ao carregar. 2000 é o meio termo para caixas
# simples como estas.
POR_TILE="${POR_TILE:-2000}"

CONEXAO="Host=${POSTGRES_HOST:-db};Username=${POSTGRES_USER:-recife};Password=${POSTGRES_PASSWORD:-recife};Database=${POSTGRES_DB:-recife};Port=5432"

mkdir -p "$SAIDA"

echo "==> Gerando 3D Tiles"
echo "    tabela   : ${TABELA}.${COLUNA}"
echo "    atributos: ${ATRIBUTOS}"
echo "    por tile : ${POR_TILE}"
[[ -n "${FILTRO:-}" ]] && echo "    filtro   : ${FILTRO}"
echo

time /app/pg2b3dm \
  --connection "$CONEXAO" \
  -t "$TABELA" \
  -c "$COLUNA" \
  -a "$ATRIBUTOS" \
  --max_features_per_tile "$POR_TILE" \
  --copyright "Prefeitura do Recife (ODbL) / PE3D" \
  ${FILTRO:+-q "$FILTRO"} \
  -o "$SAIDA"

echo
echo "==> Pronto: ${SAIDA}"
echo "    tiles     : $(find "$SAIDA" -name '*.glb' -o -name '*.b3dm' | wc -l)"
echo "    tamanho   : $(du -sh "$SAIDA" | cut -f1)"
[[ -f "${SAIDA}/tileset.json" ]] && echo "    tileset.json: ok" || echo "    tileset.json: FALTANDO"
