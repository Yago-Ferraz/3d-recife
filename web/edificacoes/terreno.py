from pathlib import Path

from django.conf import settings
from django.http import JsonResponse
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view

TERRENO = Path("/dados/derivados/terreno")
MDT = Path("/dados/derivados/mdt_recife.tif")


@extend_schema(
    summary="Estado do terreno próprio derivado do PE3D",
    description="O frontend usa isto para saber se pode oferecer a opção de terreno. "
                "O MDT do PE3D exige cadastro no portal e download manual.",
    responses={200: {"type": "object"}},
)
@api_view(["GET"])
def estado_terreno(request):
    tem_tiles = (TERRENO / "layer.json").exists()
    tem_mdt = MDT.exists()

    if tem_tiles:
        estado, detalhe = "pronto", "Terreno do PE3D disponível."
    elif tem_mdt:
        estado, detalhe = "processando", "MDT baixado, mas os tiles ainda não foram gerados. Rode: make terreno"
    else:
        estado, detalhe = "ausente", "MDT do PE3D não baixado. Ver instruções em pipeline/README.md"

    return JsonResponse({
        "estado": estado,
        "detalhe": detalhe,
        "url": "/terreno/" if tem_tiles else None,
        "fonte": "PE3D — Pernambuco Tridimensional (LiDAR estadual)",
    })
