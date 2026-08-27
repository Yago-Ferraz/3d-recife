-- staging_edif3d -> edificacoes_edificacao (tabela do Django)
--
-- Idempotente: limpa a tabela final e reconstrói a partir do staging.
-- O staging permanece intacto, com os nomes de campo da origem.

\set ON_ERROR_STOP on
\timing on

BEGIN;

TRUNCATE TABLE edificacoes_edificacao RESTART IDENTITY;

-- Índices fora do caminho durante a carga. Recriados no fim.
DROP INDEX IF EXISTS edif_bairro_altura_idx;
DROP INDEX IF EXISTS edif_altura_idx;
DROP INDEX IF EXISTS edif_dsqfl_cedif_idx;

INSERT INTO edificacoes_edificacao (
    objectid, dsqfl, cedifnum,
    altura_m, cota_terreno, cota_topo, area_m2,
    bairro, endereco, pavimentos, fonte, geom
)
SELECT
    e.objectid,
    e.dsqfl,
    e.cedifnum::int,
    -- A altura é o campo MDS da origem. Ver dados/AUDITORIA.md: apesar do nome,
    -- ele é MDE - MDT, ou seja, a altura do prédio acima do solo.
    ROUND(e.mds::numeric, 2),
    ROUND(e.mdt::numeric, 3),
    ROUND(e.mde::numeric, 3),
    ROUND(e."db2gse.st_area(shape)"::numeric, 2),
    b.ebairrnomeof,
    NULL,   -- endereço: vem na fase 3, por join de DSQFL
    NULL,   -- pavimentos: idem
    'pcr',
    -- 25 feições vêm com auto-interseção ("ring self-intersection"). Não quebram
    -- a carga, mas fazem função espacial falhar depois — inclusive a extrusão.
    -- ST_MakeValid pode devolver uma coleção mista; ST_CollectionExtract(...,3)
    -- fica só com os polígonos, e ST_Multi garante o tipo da coluna.
    CASE
        WHEN ST_IsValid(e.geom) THEN e.geom
        ELSE ST_Multi(ST_CollectionExtract(ST_MakeValid(e.geom), 3))
    END
FROM staging_edif3d e
-- Join espacial: qual bairro contém o centro do prédio.
-- ST_PointOnSurface e não ST_Centroid: o centroide de um polígono em "L" ou em
-- "U" pode cair FORA dele, e aí o prédio não casaria com bairro nenhum.
-- ST_PointOnSurface garante um ponto dentro da geometria.
-- LEFT JOIN para não perder edificação que caia fora dos limites publicados.
LEFT JOIN staging_bairros b
       ON ST_Contains(b.geom, ST_PointOnSurface(ST_Force2D(e.geom)))
WHERE e.mds > 0            -- descarta as 2 feições com altura <= 0
  AND e.geom IS NOT NULL;

CREATE INDEX edif_bairro_altura_idx ON edificacoes_edificacao (bairro, altura_m);
CREATE INDEX edif_altura_idx        ON edificacoes_edificacao (altura_m);
CREATE INDEX edif_dsqfl_cedif_idx   ON edificacoes_edificacao (dsqfl, cedifnum);

ANALYZE edificacoes_edificacao;

COMMIT;

-- Conferência
SELECT count(*) AS total,
       count(bairro) AS com_bairro,
       count(*) - count(bairro) AS sem_bairro,
       ROUND(AVG(altura_m), 2) AS altura_media,
       MAX(altura_m) AS altura_max
FROM edificacoes_edificacao;
