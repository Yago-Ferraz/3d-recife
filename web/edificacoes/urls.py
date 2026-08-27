from rest_framework.routers import DefaultRouter

from .views import EdificacaoViewSet

router = DefaultRouter()
router.register("edificacoes", EdificacaoViewSet, basename="edificacao")

urlpatterns = router.urls
