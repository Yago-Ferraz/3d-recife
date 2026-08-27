from django.db import connection
from django.http import HttpResponse
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.decorators import api_view

# Duas coleções numa resposta só:
#   - pavimentos: lotes que têm andares cadastrados, para empilhar
#   - caixas: os demais prédios, extrudados como bloco único
# Vêm juntos porque são complementares — desenhar os dois no mesmo lote
# produziria geometria sobreposta.
SQL = """
WITH env AS (SELECT ST_MakeEnvelope(%(o)s, %(s)s, %(l)s, %(n)s, 4326) AS g),
pav AS (
    SELECT p.dsqfl, p.pavimento, p.cota_base, p.cota_topo, p.geom
    FROM edificacoes_pavimento p, env
    WHERE p.geom && env.g
    LIMIT %(lim_pav)s
),
lotes AS (SELECT DISTINCT dsqfl FROM pav),
cx AS (
    SELECT e.id, e.altura_m, e.cota_terreno, e.geom
    FROM edificacoes_edificacao e, env
    WHERE e.geom && env.g
      AND NOT EXISTS (SELECT 1 FROM lotes l WHERE l.dsqfl = e.dsqfl)
    ORDER BY e.altura_m DESC
    LIMIT %(lim_cx)s
)
SELECT jsonb_build_object(
  'pavimentos', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'type','Feature',
      'geometry', ST_AsGeoJSON(geom, 6)::jsonb,
      'properties', jsonb_build_object('b', cota_base, 't', cota_topo, 'n', pavimento)
  )) FROM pav), '[]'::jsonb),
  'caixas', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'type','Feature',
      'id', id,
      'geometry', ST_AsGeoJSON(ST_Force2D(geom), 6)::jsonb,
      'properties', jsonb_build_object('h', altura_m, 'z', cota_terreno)
  )) FROM cx), '[]'::jsonb)
)::text;
"""


@extend_schema(
    summary="Pavimentos empilhados + caixas, para a visão detalhada",
    description="Devolve os andares cadastrados (com cota de base e topo já "
                "calculadas) e, para os lotes sem cadastro de pavimentos, o prédio "
                "como bloco único. As duas coleções são complementares.",
    parameters=[
        OpenApiParameter("bbox", str, description="oeste,sul,leste,norte em graus", required=True),
        OpenApiParameter("limite", int, description="máximo de pavimentos (padrão 8000)"),
    ],
    responses={200: {"type": "object"}},
)
@api_view(["GET"])
def pavimentos_geojson(request):
    try:
        o, s, l, n = (float(v) for v in request.GET["bbox"].split(","))
    except (KeyError, ValueError):
        return HttpResponse('{"erro":"bbox invalido"}', content_type="application/json", status=400)

    lim_pav = min(int(request.GET.get("limite", 8000)), 40000)

    with connection.cursor() as cur:
        cur.execute(SQL, {"o": o, "s": s, "l": l, "n": n,
                          "lim_pav": lim_pav, "lim_cx": lim_pav // 2})
        (geojson,) = cur.fetchone()

    return HttpResponse(geojson, content_type="application/json")
