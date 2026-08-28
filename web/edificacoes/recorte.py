import json

from django.db import connection
from django.http import JsonResponse
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view, authentication_classes

# Duas agregações independentes sobre a mesma área: as edificações (LiDAR) e o
# cadastro do IPTU. Elas não se cruzam registro a registro — a coordenada do
# IPTU é aproximada e só 22% cai dentro do footprint certo. Agregadas, cada uma
# descreve a mesma vizinhança por um ângulo diferente.
SQL = """
WITH area AS MATERIALIZED (SELECT ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326) AS g),
edif AS MATERIALIZED (
    SELECT e.altura_m, e.area_m2, e.pavimentos, e.declividade_pct,
           length(e.dsqfl) = 14 AS cadastrado
    FROM edificacoes_edificacao e, area
    WHERE e.geom && area.g AND ST_Intersects(e.geom, area.g)
),
fisc AS MATERIALIZED (
    SELECT i.uso, i.ano_construcao, i.padrao, i.tipo_construcao, i.empreendimento,
           i.valor_m2_construcao, i.valor_m2_terreno, i.area_construida,
           i.area_terreno, i.valor_total, i.valor_iptu
    FROM iptu i, area
    WHERE i.geom && area.g AND ST_Intersects(i.geom, area.g)
)
SELECT jsonb_build_object(
  'area_km2', ROUND((ST_Area((SELECT g FROM area)::geography) / 1e6)::numeric, 3),
  'edificacoes', (SELECT jsonb_build_object(
      'total',            count(*),
      'area_construida',  ROUND(SUM(area_m2)::numeric),
      'altura_media',     ROUND(AVG(altura_m), 1),
      'altura_maxima',    ROUND(MAX(altura_m), 1),
      'altura_mediana',   ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY altura_m)::numeric, 1),
      'acima_de_30m',     count(*) FILTER (WHERE altura_m > 30),
      'pct_cadastrado',   ROUND(100.0 * count(*) FILTER (WHERE cadastrado) / NULLIF(count(*), 0), 1),
      'declividade',      ROUND(AVG(declividade_pct), 1)
  ) FROM edif),
  'iptu', (SELECT jsonb_build_object(
      'total',            count(*),
      'ano_mediano',      percentile_disc(0.5) WITHIN GROUP (ORDER BY ano_construcao),
      'ano_mais_antigo',  MIN(ano_construcao),
      'ano_recente',      MAX(ano_construcao),
      'idade_media',      ROUND(EXTRACT(YEAR FROM now())::numeric - AVG(ano_construcao)::numeric),
      'valor_m2_medio',   ROUND(AVG(valor_m2_construcao)::numeric),
      'valor_m2_mediano', ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY valor_m2_construcao)::numeric),
      'valor_m2_p10',     ROUND(percentile_cont(0.1) WITHIN GROUP (ORDER BY valor_m2_construcao)::numeric),
      'valor_m2_p90',     ROUND(percentile_cont(0.9) WITHIN GROUP (ORDER BY valor_m2_construcao)::numeric),
      'area_media',       ROUND(AVG(area_construida)::numeric),
      'area_mediana',     ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY area_construida)::numeric),
      'valor_total_medio', ROUND(AVG(valor_total)::numeric),
      'iptu_medio',       ROUND(AVG(valor_iptu)::numeric),
      'iptu_total',       ROUND(SUM(valor_iptu)::numeric),
      -- Métricas de mercado: o que interessa a quem avalia imóvel.
      -- Carga tributaria: IPTU sobre o valor venal, ao ano.
      'carga_iptu_pct',   ROUND((100.0 * SUM(valor_iptu) / NULLIF(SUM(valor_total), 0))::numeric, 2),
      -- 'peso_terreno' foi retirado: em apartamento, area_terreno é o terreno
      -- INTEIRO do condomínio (média de 2.979 m² em Boa Viagem), não a fração
      -- ideal da unidade. Multiplicar pelo valor do m² inflava o resultado para
      -- 99,7pct. Precisaria da fração ideal, que a base não expõe de forma usável.
      'valor_estoque',    ROUND(SUM(valor_total)::numeric),
      'construidos_10a',  count(*) FILTER (WHERE ano_construcao >= EXTRACT(YEAR FROM now()) - 10),
      'valor_por_padrao', (SELECT jsonb_agg(v) FROM (
          SELECT padrao, ROUND(AVG(valor_m2_construcao)::numeric) AS valor_m2, count(*) AS n
          FROM fisc WHERE padrao IS NOT NULL AND valor_m2_construcao > 0
          GROUP BY padrao ORDER BY AVG(valor_m2_construcao) DESC
      ) v),
      'valor_por_decada', (SELECT jsonb_agg(v ORDER BY (v->>'decada')::int) FROM (
          SELECT jsonb_build_object(
              'decada', (ano_construcao / 10) * 10,
              'valor_m2', ROUND(AVG(valor_m2_construcao)::numeric),
              'area', ROUND(AVG(area_construida)::numeric)
          ) AS v
          FROM fisc WHERE ano_construcao BETWEEN 1940 AND 2030 AND valor_m2_construcao > 0
          GROUP BY (ano_construcao / 10) * 10 HAVING count(*) > 5
      ) x),
      'pct_apartamento',  ROUND(100.0 * count(*) FILTER (WHERE empreendimento = 'Apartamento') / NULLIF(count(*), 0), 1),
      'pct_precario',     ROUND(100.0 * count(*) FILTER (WHERE empreendimento = 'Mocambo') / NULLIF(count(*), 0), 1),
      'tipos', (SELECT jsonb_agg(t) FROM (
          SELECT empreendimento AS tipo, count(*) AS n FROM fisc
          WHERE empreendimento IS NOT NULL
          GROUP BY empreendimento ORDER BY count(*) DESC LIMIT 5
      ) t),
      'usos', (SELECT jsonb_agg(u) FROM (
          SELECT uso, count(*) AS n FROM fisc WHERE uso IS NOT NULL
          GROUP BY uso ORDER BY count(*) DESC LIMIT 4
      ) u),
      'padroes', (SELECT jsonb_agg(p) FROM (
          SELECT padrao, count(*) AS n FROM fisc WHERE padrao IS NOT NULL
          GROUP BY padrao ORDER BY count(*) DESC LIMIT 3
      ) p),
      'por_decada', (SELECT jsonb_agg(d ORDER BY (d->>'decada')::int) FROM (
          SELECT jsonb_build_object('decada', (ano_construcao / 10) * 10, 'n', count(*)) AS d
          FROM fisc WHERE ano_construcao BETWEEN 1900 AND 2030
          GROUP BY (ano_construcao / 10) * 10
      ) x)
  ) FROM fisc)
)::text;
"""

# O município do Recife tem ~220 km². Medido: 110 km² com 349 mil edificações
# e 241 mil imóveis levam 1,45 s. O limite existe só para barar seleção
# acidental do estado inteiro, não para restringir uso legítimo.
LIMITE_KM2 = 600.0


@extend_schema(
    summary="Resumo de uma área desenhada no mapa",
    description="Recebe um polígono GeoJSON e devolve o que há dentro: estatísticas "
                "das edificações (medidas por LiDAR) e do cadastro do IPTU (uso, "
                "idade, valores). As duas fontes descrevem a mesma área por ângulos "
                "diferentes e não são cruzadas registro a registro.",
    request={"application/json": {"type": "object"}},
    responses={200: {"type": "object"}},
)
@api_view(["POST"])
# Sem autenticação por sessão: com o cookie do admin presente, o DRF ativaria
# a SessionAuthentication, que exige token CSRF em POST e devolvia 403 no
# navegador. Pelo curl passava, porque não há cookie. O endpoint é leitura
# pública de dado aberto — não precisa de sessão.
@authentication_classes([])
def recorte(request):
    geometria = request.data.get("geometry") if isinstance(request.data, dict) else None
    if not geometria or geometria.get("type") != "Polygon":
        return JsonResponse({"erro": "envie {'geometry': {...GeoJSON Polygon}}"}, status=400)

    geojson = json.dumps(geometria)

    with connection.cursor() as cur:
        # Guarda contra área absurda: um polígono cobrindo a cidade inteira
        # agregaria meio milhão de linhas e prenderia a conexão.
        cur.execute(
            "SELECT ST_Area(ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326)::geography) / 1e6",
            [geojson],
        )
        (km2,) = cur.fetchone()
        if km2 and km2 > LIMITE_KM2:
            return JsonResponse(
                {"erro": f"área de {km2:.1f} km² é grande demais (limite {LIMITE_KM2:.0f} km²)"},
                status=400,
            )

        cur.execute(SQL, [geojson])
        (resultado,) = cur.fetchone()

    return JsonResponse(json.loads(resultado))
