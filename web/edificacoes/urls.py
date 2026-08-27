from django.urls import path
from rest_framework.routers import DefaultRouter

from .geojson import edificacoes_geojson
from .views import EdificacaoViewSet

router = DefaultRouter()
router.register("edificacoes", EdificacaoViewSet, basename="edificacao")

urlpatterns = [
    path("geojson/", edificacoes_geojson, name="edificacoes-geojson"),
    *router.urls,
]
