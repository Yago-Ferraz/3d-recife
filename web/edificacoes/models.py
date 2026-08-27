from django.contrib.gis.db import models


class Edificacao(models.Model):
    """Edificação do cadastro da Prefeitura do Recife (base "Edificações 3D")."""

    objectid = models.BigIntegerField(db_index=True)
    dsqfl = models.CharField(max_length=14, db_index=True)
    cedifnum = models.IntegerField(null=True)

    altura_m = models.DecimalField(max_digits=6, decimal_places=2)
    cota_terreno = models.DecimalField(max_digits=8, decimal_places=3, null=True)
    cota_topo = models.DecimalField(max_digits=8, decimal_places=3, null=True)
    area_m2 = models.DecimalField(max_digits=12, decimal_places=2, null=True)

    bairro = models.CharField(max_length=100, null=True, blank=True, db_index=True)
    endereco = models.CharField(max_length=200, null=True, blank=True)
    pavimentos = models.IntegerField(null=True, blank=True)
    fonte = models.CharField(max_length=20, default="pcr")

    # dim=3: o Z de cada vértice carrega a cota do terreno, já preenchida na origem.
    geom = models.MultiPolygonField(srid=4326, dim=3)

    class Meta:
        verbose_name = "Edificação"
        verbose_name_plural = "Edificações"
        ordering = ["objectid"]
        indexes = [
            models.Index(fields=["bairro", "altura_m"], name="edif_bairro_altura_idx"),
            models.Index(fields=["altura_m"], name="edif_altura_idx"),
            models.Index(fields=["dsqfl", "cedifnum"], name="edif_dsqfl_cedif_idx"),
        ]

    def __str__(self):
        return f"Edificação {self.objectid} ({self.dsqfl}) — {self.altura_m} m"
