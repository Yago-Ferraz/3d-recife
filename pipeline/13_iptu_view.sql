-- Normaliza os nomes de coluna do IPTU.
--
-- O CSV vem com espaços e acentos nos cabeçalhos ("tipo de uso do imóvel"), o
-- que obriga aspas em todo SQL. A view isola essa feiura num lugar só e dá ao
-- resto do projeto nomes utilizáveis.
--
-- Campos de identificação do contribuinte ficam de fora de propósito: são
-- dados pessoais, e nada no projeto precisa deles.

\set ON_ERROR_STOP on

DROP VIEW IF EXISTS iptu;

CREATE VIEW iptu AS
SELECT
    fid                                     AS id,
    "código logradouro"                     AS cod_logradouro,
    logradouro,
    numero,
    bairro,
    cep,
    "tipo de uso do imóvel"                 AS uso,
    "tipo de padrão da construção"          AS padrao,
    "tipo de construção"                    AS tipo_construcao,
    "tipo de estrutura"                     AS estrutura,
    "tipo de empreendimento"                AS empreendimento,
    NULLIF("ano da construção corrigido", 0) AS ano_construcao,
    -- "quantidade de pavimentos" NAO e contagem de andares: so contem 1 e -1,
    -- é uma flag. Exposta com o nome real para não induzir a erro.
    "quantidade de pavimentos"              AS flag_pavimento,
    "area construida"                       AS area_construida,
    "area terreno"                          AS area_terreno,
    "valor do m2 de construção"             AS valor_m2_construcao,
    "valor do m2 do terreno"                AS valor_m2_terreno,
    "valor total do imóvel estimado"        AS valor_total,
    "valor cobrado de iptu"                 AS valor_iptu,
    geom
FROM staging_iptu;

SELECT count(*)                                       AS registros,
       count(uso)                                     AS com_uso,
       count(ano_construcao)                          AS com_ano,
       ROUND(AVG(valor_m2_construcao)::numeric, 2)    AS valor_m2_medio
FROM iptu;
