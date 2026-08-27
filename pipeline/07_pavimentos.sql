-- Monta a tabela de pavimentos empilhados, com cada andar posicionado em altitude.
--
-- A camada da Prefeitura traz o contorno de CADA andar. Empilhando um sobre o
-- outro, o prédio deixa de ser uma caixa e ganha os recuos reais: base larga,
-- torre estreita, varandas.
--
-- O pé-direito não é chutado em 3 m: sai de altura_LiDAR / nº de andares, por
-- lote. Assim a pilha termina exatamente na altura que o laser mediu.

\set ON_ERROR_STOP on
\timing on

BEGIN;

TRUNCATE TABLE edificacoes_pavimento RESTART IDENTITY;

DROP INDEX IF EXISTS pav_dsqfl_num_idx;
DROP INDEX IF EXISTS pav_geom_idx;

INSERT INTO edificacoes_pavimento (dsqfl, pavimento, camada, cota_base, cota_topo, geom)
WITH mais_alta AS (
    -- A edificação mais alta de cada lote. É a ela que o número de pavimentos
    -- se refere (ver dados/AUDITORIA.md), então é dela que saem TANTO a altura
    -- QUANTO a cota do terreno.
    --
    -- Usar MIN(cota_terreno) do lote inteiro estava errado: num lote com dezenas
    -- de construções espalhadas, isso pega o ponto mais baixo do terreno todo e
    -- a pilha nasce enterrada. Chegava a 36 m de erro.
    SELECT DISTINCT ON (dsqfl) dsqfl, altura_m AS altura, cota_terreno AS terreno
    FROM edificacoes_edificacao
    WHERE cota_terreno IS NOT NULL
    ORDER BY dsqfl, altura_m DESC, id
),
lote AS (
    SELECT p.dsqfl, MAX(p.pavimento)::int AS andares, m.altura, m.terreno
    FROM staging_edif_pav p
    JOIN mais_alta m ON m.dsqfl = p.dsqfl
    WHERE p.pavimento > 0
    GROUP BY p.dsqfl, m.altura, m.terreno
),
pe_direito AS (
    SELECT dsqfl, andares, terreno,
           (altura / andares) AS pd
    FROM lote
    WHERE altura > 0 AND terreno IS NOT NULL
),
valido AS (
    -- Pé-direito fora de 2 a 6 m indica dado inconsistente: ou a altura do
    -- LiDAR pegou algo que não é o prédio, ou a contagem de andares está errada.
    -- Nesses lotes é mais honesto cair para a caixa simples do que empilhar
    -- andares de tamanho absurdo.
    SELECT * FROM pe_direito WHERE pd BETWEEN 2.0 AND 6.0
)
SELECT p.dsqfl,
       p.pavimento::int,
       p.layer,
       ROUND(v.terreno + (p.pavimento - 1) * v.pd, 3),
       ROUND(v.terreno + p.pavimento       * v.pd, 3),
       CASE WHEN ST_IsValid(p.geom) THEN ST_Force2D(p.geom)
            ELSE ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_Force2D(p.geom)), 3))
       END
FROM staging_edif_pav p
JOIN valido v ON v.dsqfl = p.dsqfl
WHERE p.pavimento > 0
  AND p.pavimento <= v.andares
  AND p.geom IS NOT NULL
  AND NOT ST_IsEmpty(p.geom);

CREATE INDEX pav_dsqfl_num_idx ON edificacoes_pavimento (dsqfl, pavimento);
CREATE INDEX pav_geom_idx      ON edificacoes_pavimento USING GIST (geom);

COMMIT;

ANALYZE edificacoes_pavimento;

SELECT count(*)                        AS pavimentos,
       count(DISTINCT dsqfl)           AS lotes,
       ROUND(AVG(cota_topo - cota_base), 2) AS pe_direito_medio,
       MAX(pavimento)                  AS mais_andares
FROM edificacoes_pavimento;
