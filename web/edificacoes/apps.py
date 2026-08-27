from django.apps import AppConfig


class EdificacoesConfig(AppConfig):
    # BigAutoField: a PK precisa comportar mais de 2,1 bilhões de linhas se um
    # dia o histórico de versões da base for guardado na mesma tabela.
    default_auto_field = "django.db.models.BigAutoField"
    name = "edificacoes"
    verbose_name = "Edificações"
