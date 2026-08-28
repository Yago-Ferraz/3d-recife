from django.contrib.gis import admin

from .models import (Bairro, Edificacao, Iptu, StagingEdificacao3D,
                     StagingLote, StagingPavimento)


@admin.register(Edificacao)
class EdificacaoAdmin(admin.GISModelAdmin):
    list_display = ("objectid", "dsqfl", "bairro", "altura_m", "pavimentos", "area_m2", "fonte")
    list_filter = ("fonte", "bairro")
    search_fields = ("objectid", "dsqfl", "endereco", "bairro")
    list_per_page = 50
    show_full_result_count = False  # evita COUNT(*) em 523 mil linhas a cada tela

    fieldsets = (
        ("Identidade", {
            "fields": ("objectid", "dsqfl", "cedifnum", "fonte"),
            "description": "De onde este registro veio e como encontrá-lo no cadastro "
                           "municipal. A dupla DSQFL + nº da edificação identifica um "
                           "prédio na cidade.",
        }),
        ("Altura", {
            "fields": ("altura_m", "cota_terreno", "cota_topo"),
            "description": "Alturas derivadas de LiDAR pela Prefeitura. "
                           "<strong>cota do topo − cota do terreno = altura</strong>; "
                           "divergência aí indica problema na importação.",
        }),
        ("Descrição", {
            "fields": ("bairro", "endereco", "pavimentos", "area_m2"),
            "description": "Endereço e pavimentos ainda não são preenchidos — "
                           "dependem do cruzamento com outras camadas da Prefeitura.",
        }),
        ("Geometria", {
            "fields": ("geom",),
            "description": "Footprint com Z. O mapa abaixo é OpenLayers, do próprio "
                           "Django — não usa Cesium nem chave de API.",
        }),
    )

    # O dado vem do pipeline, não da tela. Editar aqui criaria divergência
    # silenciosa que a próxima carga apagaria sem avisar.
    readonly_fields = ("objectid", "dsqfl", "cedifnum", "fonte",
                       "altura_m", "cota_terreno", "cota_topo", "area_m2")


@admin.register(Iptu)
class IptuAdmin(admin.GISModelAdmin):
    list_display = ("id", "logradouro", "numero", "bairro", "uso", "ano_construcao",
                    "area_construida", "valor_m2_construcao")
    list_filter = ("uso", "padrao", "bairro")
    search_fields = ("logradouro", "bairro", "cep")
    list_per_page = 50
    show_full_result_count = False

    # A view é recarregada pelo pipeline; editar aqui não faria sentido e a
    # próxima carga apagaria a alteração.
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Bairro)
class BairroAdmin(admin.GISModelAdmin):
    list_display = ("nome", "codigo", "rpa", "microrregiao", "area_m2")
    list_filter = ("rpa",)
    search_fields = ("nome",)
    ordering = ("nome",)


class SomenteLeitura(admin.GISModelAdmin):
    """Base para as tabelas de staging: o pipeline recarrega tudo, editar não faria sentido."""

    list_per_page = 50
    show_full_result_count = False

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(StagingEdificacao3D)
class StagingEdificacao3DAdmin(SomenteLeitura):
    list_display = ("objectid", "dsqfl", "mdt", "mde", "mds")
    search_fields = ("objectid", "dsqfl")


@admin.register(StagingPavimento)
class StagingPavimentoAdmin(SomenteLeitura):
    list_display = ("objectid", "dsqfl", "layer", "pavimento", "qtarea_tipo")
    list_filter = ("layer",)
    search_fields = ("dsqfl",)


@admin.register(StagingLote)
class StagingLoteAdmin(SomenteLeitura):
    list_display = ("fid", "dsqfl", "nmendcomp")
    search_fields = ("dsqfl", "nmendcomp")
