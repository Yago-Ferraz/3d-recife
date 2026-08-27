-- Preenche endereço e pavimentos na tabela final, cruzando pela chave DSQFL.
-- Roda DEPOIS de 04_transformar.sql (que reconstrói a tabela do zero).

\set ON_ERROR_STOP on
\timing on

BEGIN;

-- IDEMPOTÊNCIA: zera antes de preencher.
-- Sem isto, rodar o script depois de mudar uma regra deixa fantasmas: os
-- valores da rodada anterior sobrevivem nas linhas que a nova regra não
-- alcança. Aconteceu de verdade — 414 prédios ficaram com pavimentos = 0
-- depois que o filtro `pavimento > 0` foi introduzido.
UPDATE edificacoes_edificacao
SET endereco = NULL, pavimentos = NULL
WHERE endereco IS NOT NULL OR pavimentos IS NOT NULL;

-- Endereço pertence ao LOTE, então vale para todas as edificações dele.
UPDATE edificacoes_edificacao e
SET endereco = btrim(l.nmendcomp)
FROM staging_edif_lotes l
WHERE l.dsqfl = e.dsqfl
  AND btrim(coalesce(l.nmendcomp, '')) <> '';

-- Pavimentos: a camada de origem NÃO tem CEDIFNUM, então o dado é por lote.
-- Atribuir a todas as edificações do lote estaria errado: um lote com torre de
-- 15 andares também tem a garagem, e ela receberia 15.
--
-- Verificado nos dados: comparando MAX(pavimento) com a altura da edificação
-- MAIS ALTA de cada lote, o pé-direito fica em ~3,1 m de forma consistente de
-- 1 a 17 andares. Comparando com a média do lote, cai para 1,4 m — absurdo.
-- Logo: o número de pavimentos descreve a edificação mais alta do lote.
WITH pav AS (
    SELECT dsqfl, MAX(pavimento)::int AS n
    FROM staging_edif_pav
    -- pavimento = 0 aparece 4.474 vezes na origem e nao significa andar.
    WHERE pavimento > 0
    GROUP BY dsqfl
),
mais_alta AS (
    SELECT DISTINCT ON (dsqfl) id, dsqfl
    FROM edificacoes_edificacao
    ORDER BY dsqfl, altura_m DESC, id
)
UPDATE edificacoes_edificacao e
SET pavimentos = p.n
FROM mais_alta m
JOIN pav p ON p.dsqfl = m.dsqfl
WHERE e.id = m.id;

COMMIT;

ANALYZE edificacoes_edificacao;

SELECT count(*)                                   AS total,
       count(endereco)                            AS com_endereco,
       count(pavimentos)                          AS com_pavimentos,
       ROUND(AVG(altura_m / NULLIF(pavimentos, 0)), 2) AS m_por_pavimento
FROM edificacoes_edificacao;
