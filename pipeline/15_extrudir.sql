-- Transforma o footprint 2D em sólido 3D, o insumo dos 3D Tiles.
--
-- Até aqui o Cesium extrudava no navegador, a cada quadro. Isso não escala:
-- meio milhão de prédios viraria meio milhão de objetos JavaScript. Extrudando
-- no banco, o resultado vira malha pré-calculada e o cliente só desenha.

\set ON_ERROR_STOP on
\timing on

BEGIN;

-- Coluna 3D. EPSG:4978 é o cartesiano geocêntrico (origem no centro da Terra),
-- que é onde os 3D Tiles vivem: o Cesium desenha um globo, não um plano.
ALTER TABLE edificacoes_edificacao
    ADD COLUMN IF NOT EXISTS geom_3d geometry(PolyhedralSurfaceZ, 4978);

-- Índice fora do caminho durante a carga.
DROP INDEX IF EXISTS edif_geom3d_idx;

UPDATE edificacoes_edificacao
SET geom_3d = ST_Transform(
        ST_Extrude(
            -- ST_Extrude exige geometria simples: MultiPolygon com uma parte só
            -- é desmontado; com várias, extrudamos a maior (as demais costumam
            -- ser fragmentos de digitalização).
            ST_Force3D(
                ST_GeometryN(ST_Transform(geom, 31985), 1)
            ),
            0, 0, altura_m   -- vetor de extrusão: só para cima
        ),
        4978)
WHERE altura_m > 0 AND geom IS NOT NULL;

CREATE INDEX edif_geom3d_idx ON edificacoes_edificacao USING GIST (geom_3d);

COMMIT;

ANALYZE edificacoes_edificacao;

SELECT count(*)                        AS total,
       count(geom_3d)                  AS extrudados,
       count(*) - count(geom_3d)       AS sem_solido,
       pg_size_pretty(SUM(pg_column_size(geom_3d))::bigint) AS tamanho_3d
FROM edificacoes_edificacao;
