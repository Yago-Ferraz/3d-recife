-- ---------------------------------------------------------------------------
-- Extensões espaciais do banco "recife".
--
-- Este arquivo é executado UMA ÚNICA VEZ, pelo entrypoint da imagem oficial do
-- Postgres, na primeira vez que o volume de dados é criado (quando o diretório
-- /var/lib/postgresql/data está vazio). Se você alterar este arquivo depois do
-- banco já existir, ele NÃO roda de novo — é preciso derrubar o volume:
--     docker compose down -v && docker compose up -d
--
-- Ele roda como superusuário, o que é necessário: CREATE EXTENSION exige
-- privilégio elevado e o usuário comum da aplicação não teria.
-- ---------------------------------------------------------------------------

-- PostGIS: adiciona os TIPOS geometry/geography, o índice espacial GiST e as
-- funções ST_*. Sem isto, o backend postgis do GeoDjango falha na primeira
-- migration com "type geometry does not exist".
-- IF NOT EXISTS torna o script idempotente: a imagem postgis/postgis já cria
-- a extensão no template, então sem esta cláusula daria erro de duplicidade.
CREATE EXTENSION IF NOT EXISTS postgis;

-- SFCGAL: a camada 3D DE VERDADE do PostGIS. O PostGIS "puro" guarda o Z das
-- coordenadas, mas quase todas as funções dele são 2D (ST_Area ignora o Z).
-- O SFCGAL traz ST_Extrude, ST_3DIntersection, ST_Volume, ST_StraightSkeleton.
-- É ST_Extrude que vai transformar o footprint plano em sólido de prédio na
-- Fase 4 — por isso a extensão precisa existir já na Fase 0.
CREATE EXTENSION IF NOT EXISTS postgis_sfcgal;

-- Verificação: as três linhas abaixo aparecem no log do container
-- (docker compose logs db) e servem de prova de que a inicialização deu certo.
SELECT PostGIS_Full_Version() AS postgis_completo;
SELECT postgis_sfcgal_version() AS sfcgal;

-- Confirma quais extensões ficaram instaladas neste banco.
SELECT extname AS extensao, extversion AS versao
  FROM pg_extension
 WHERE extname LIKE 'postgis%'
 ORDER BY extname;
