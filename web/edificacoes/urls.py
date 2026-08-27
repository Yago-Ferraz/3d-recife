from django.urls import path
from rest_framework.routers import DefaultRouter

from .geojson import edificacoes_geojson
from .pavimentos_geojson import pavimentos_geojson
from .terreno import estado_terreno
from .views import EdificacaoViewSet

router = DefaultRouter()
router.register("edificacoes", EdificacaoViewSet, basename="edificacao")

urlpatterns = [
    path("geojson/", edificacoes_geojson, name="edificacoes-geojson"),
    path("pavimentos/", pavimentos_geojson, name="pavimentos-geojson"),
    path("terreno/", estado_terreno, name="estado-terreno"),
    *router.urls,
]
