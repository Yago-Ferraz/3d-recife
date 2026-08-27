from rest_framework import viewsets

from .models import Edificacao
from .serializers import EdificacaoSerializer


class EdificacaoViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Edificações do Recife.

    Filtros: ?bairro=  ?altura_min=  ?altura_max=
    """

    serializer_class = EdificacaoSerializer

    def get_queryset(self):
        # defer("geom"): a geometria nunca entra nesta resposta. Sem isso, cada
        # página traria centenas de polígonos que ninguém pediu.
        qs = Edificacao.objects.defer("geom")

        p = self.request.query_params
        if bairro := p.get("bairro"):
            qs = qs.filter(bairro__iexact=bairro)
        if altura_min := p.get("altura_min"):
            qs = qs.filter(altura_m__gte=altura_min)
        if altura_max := p.get("altura_max"):
            qs = qs.filter(altura_m__lte=altura_max)
        return qs
