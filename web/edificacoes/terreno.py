from pathlib import Path

from django.http import JsonResponse
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view

MDT_BRUTO = Path("/dados/brutos/pe3d/mdt")
MDT = Path("/dados/derivados/mdt_recife.tif")
TERRENO = Path("/dados/derivados/terreno")

INSTRUCOES = [
    "Cadastre-se no portal do PE3D (gratuito — nenhum produto é cobrado).",
    'Em "Tipo do Arquivo", marque <strong>Modelo Digital de Terreno (RASTER)</strong>. '
    'Não marque "Elevação": no PE3D isso é o topo de tudo, telhados e árvores, não o chão.',
    'Em "Camadas", troque <strong>Quadrículas</strong> (que vem marcado) por <strong>Municípios</strong>.',
    "Digite <strong>RECIFE</strong>. No mapa, verde escuro significa que todos os arquivos estão disponíveis.",
    "Extraia os <code>.tif</code> em <code>dados/brutos/pe3d/mdt/</code>.",
    "Rode <code>make terreno</code> e depois <code>make cotas</code>.",
]


@extend_schema(
    summary="Estado do terreno próprio derivado do PE3D",
    description="O frontend usa isto para decidir se pede a base ao usuário, se avisa "
                "que falta processar, ou se oferece a opção de relevo.",
    responses={200: {"type": "object"}},
)
@api_view(["GET"])
def estado_terreno(request):
    if (TERRENO / "layer.json").exists():
        estado = "pronto"
        detalhe = "Terreno do PE3D disponível."
    elif MDT.exists():
        estado = "processar_tiles"
        detalhe = "MDT processado, mas os ladrilhos de terreno ainda não foram gerados."
    elif any(MDT_BRUTO.glob("*.tif")) or any(MDT_BRUTO.glob("*.tiff")):
        estado = "processar_mdt"
        detalhe = "Arquivos do PE3D encontrados. Rode: make terreno"
    else:
        estado = "ausente"
        detalhe = "O MDT do PE3D ainda não foi baixado."

    return JsonResponse({
        "estado": estado,
        "detalhe": detalhe,
        "url": "/terreno/" if estado == "pronto" else None,
        "fonte": "PE3D — Pernambuco Tridimensional",
        "portal": "https://www.pe3d.pe.gov.br/mapa.php",
        "pasta": "dados/brutos/pe3d/mdt/",
        "instrucoes": INSTRUCOES,
        "por_que": "Sem o terreno os prédios ficam sobre uma superfície lisa: o Recife "
                   "perde os morros de Casa Amarela, Dois Irmãos e Conceição. O MDT "
                   "também permite corrigir a base dos prédios em encosta.",
        "escala": "1:1.000 — o Recife está na faixa de maior precisão do programa.",
    })
