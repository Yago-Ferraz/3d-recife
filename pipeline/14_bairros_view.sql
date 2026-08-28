-- Normaliza a camada de bairros.
--
-- Diferente dos outros staging, esta camada não é descartável: ela é consumida
-- no join espacial que preenche o campo `bairro` das edificações, e é útil por
-- si só (recorte, agregação, mapas temáticos). Por isso ganha nomes limpos.

\set ON_ERROR_STOP on

DROP VIEW IF EXISTS bairros;

CREATE VIEW bairros AS
SELECT
    fid                       AS id,
    cbairrcodi                AS codigo,
    COALESCE(ebairrnomeof, ebairrnome) AS nome,
    crpaaacodi                AS rpa,
    cmicrocodi                AS microrregiao,
    "db2gse.st_area(shape)"   AS area_m2,
    geom
FROM staging_bairros;

SELECT count(*) AS bairros, count(DISTINCT rpa) AS rpas,
       ROUND(SUM(area_m2)/1e6) AS km2_total
FROM bairros;
