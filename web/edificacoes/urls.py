from django.urls import path
from rest_framework.routers import DefaultRouter

from .geojson import edificacoes_geojson
from .pavimentos_geojson import pavimentos_geojson
from .recorte import recorte
from .views import EdificacaoViewSet

router = DefaultRouter()
router.register("edificacoes", EdificacaoViewSet, basename="edificacao")

urlpatterns = [
    path("geojson/", edificacoes_geojson, name="edificacoes-geojson"),
    path("pavimentos/", pavimentos_geojson, name="pavimentos-geojson"),
    path("recorte/", recorte, name="recorte"),
    *router.urls,
]
