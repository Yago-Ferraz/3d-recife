from rest_framework import serializers

from .models import Edificacao


class EdificacaoSerializer(serializers.ModelSerializer):
    """Atributos de uma edificação. Sem geometria — ver EdificacaoGeoSerializer."""

    class Meta:
        model = Edificacao
        fields = [
            "id",
            "objectid",
            "dsqfl",
            "cedifnum",
            "altura_m",
            "cota_terreno",
            "cota_terreno_pcr",
            "declividade_pct",
            "cota_topo",
            "area_m2",
            "bairro",
            "endereco",
            "pavimentos",
            "fonte",
        ]
