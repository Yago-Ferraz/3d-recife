from django.db import connection
from django.http import HttpResponse
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.decorators import api_view

# O PostGIS monta o GeoJSON inteiro; o Python só repassa a string.
# Nomes de propriedade curtos ('h', 'z') porque eles se repetem uma vez por
# feição — em milhares de prédios, "altura_m" vs "h" muda o tamanho da resposta.
SQL = """
SELECT jsonb_build_object(
    'type', 'FeatureCollection',
    'features', COALESCE(jsonb_agg(f), '[]'::jsonb)
)::text
FROM (
    SELECT jsonb_build_object(
        'type', 'Feature',
        'id', id,
        'geometry', ST_AsGeoJSON(ST_Force2D(geom), 6)::jsonb,
        'properties', jsonb_build_object('h', altura_m, 'z', cota_terreno)
    ) AS f
    FROM edificacoes_edificacao
    WHERE geom && ST_MakeEnvelope(%s, %s, %s, %s, 4326)
      AND altura_m >= %s
    ORDER BY altura_m DESC
    LIMIT %s
) s;
"""


@extend_schema(
    summary="Edificações em formato GeoJSON, para desenhar no mapa",
    description="Alimenta o Cesium. A geometria é 2D; a cota do terreno vai na "
                "propriedade `z` e a altura em `h`, para a extrusão acontecer no "
                "cliente. Ordenado por altura decrescente: se o limite cortar, "
                "sobram os prédios que mais importam visualmente.",
    parameters=[
        OpenApiParameter("bbox", str, description="oeste,sul,leste,norte em graus", required=True),
        OpenApiParameter("altura_min", float, description="altura mínima em metros"),
        OpenApiParameter("limite", int, description="máximo de feições (padrão 5000)"),
    ],
    responses={200: {"type": "object"}},
)
@api_view(["GET"])
def edificacoes_geojson(request):
    try:
        oeste, sul, leste, norte = (float(v) for v in request.GET["bbox"].split(","))
    except (KeyError, ValueError):
        return HttpResponse('{"erro":"bbox invalido"}', content_type="application/json", status=400)

    altura_min = float(request.GET.get("altura_min", 0))
    limite = min(int(request.GET.get("limite", 5000)), 50000)

    with connection.cursor() as cur:
        cur.execute(SQL, [oeste, sul, leste, norte, altura_min, limite])
        (geojson,) = cur.fetchone()

    return HttpResponse(geojson, content_type="application/json")
