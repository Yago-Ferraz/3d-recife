-- Substitui a cota achatada da Prefeitura pela amostrada no MDT do PE3D.
--
-- A base municipal traz UMA cota por edificação, do centro do footprint. Em
-- encosta isso deixa o prédio enterrado de um lado e flutuando do outro.
-- 09_cotas.py já amostrou o raster e ajustou um plano; aqui o resultado passa
-- a valer para o desenho.
--
-- A cota original NÃO é destruída: fica em cota_terreno_pcr, para auditoria.

\set ON_ERROR_STOP on
\timing on

BEGIN;

ALTER TABLE edificacoes_edificacao
    ADD COLUMN IF NOT EXISTS cota_terreno_pcr numeric(8,3);

-- Preserva a original só na primeira execução; nas seguintes já está guardada.
UPDATE edificacoes_edificacao
SET cota_terreno_pcr = cota_terreno
WHERE cota_terreno_pcr IS NULL AND cota_terreno IS NOT NULL;

-- A amostra do MDT vira a cota de trabalho. O Z da geometria acompanha, senão
-- a base do prédio e o footprint discordariam.
UPDATE edificacoes_edificacao
SET cota_terreno = cota_terreno_mdt,
    cota_topo    = cota_terreno_mdt + altura_m,
    geom         = ST_Translate(geom, 0, 0, cota_terreno_mdt - ST_Z(ST_StartPoint(ST_GeometryN(ST_Boundary(ST_GeometryN(geom,1)),1))))
WHERE cota_terreno_mdt IS NOT NULL;

COMMIT;

ANALYZE edificacoes_edificacao;

SELECT count(*) AS total,
       ROUND(AVG(abs(cota_terreno - cota_terreno_pcr)), 3) AS deslocamento_medio_m,
       ROUND(MAX(abs(cota_terreno - cota_terreno_pcr)), 2) AS deslocamento_max_m,
       count(*) FILTER (WHERE abs(cota_terreno - cota_terreno_pcr) > 1) AS acima_de_1m
FROM edificacoes_edificacao WHERE cota_terreno_pcr IS NOT NULL;
