"""
Admin do app de edificações.

Serve como ferramenta de INSPEÇÃO do dado importado — é onde você confere se a
carga da Fase 1 trouxe alturas plausíveis e bairros preenchidos, sem precisar
abrir o psql.
"""

from django.contrib.gis import admin

from .models import Edificacao


@admin.register(Edificacao)
class EdificacaoAdmin(admin.GISModelAdmin):
    # GISModelAdmin (e não o ModelAdmin comum) renderiza o campo geométrico
    # como um mapinha OpenLayers na tela de edição, em vez de um textarea com
    # WKT ilegível. Ele não usa Cesium ion nem chave de API.
    list_display = (
        "objectid",
        "dsqfl",
        "bairro",
        "altura_m",
        "pavimentos",
        "area_m2",
        "fonte",
    )
    list_filter = ("fonte", "bairro")
    search_fields = ("objectid", "dsqfl", "endereco", "bairro")
    # Sem list_per_page baixo, o admin tentaria contar 523 mil linhas e paginar
    # pesado; 50 mantém a tela responsiva.
    list_per_page = 50
    # Campos que a importação calcula: exibidos, mas não editáveis à mão para
    # não criar divergência silenciosa com a geometria.
    readonly_fields = ("area_m2",)
