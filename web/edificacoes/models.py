from django.contrib.gis.db import models


class Edificacao(models.Model):
    """Edificação do cadastro da Prefeitura do Recife (base "Edificações 3D")."""

    objectid = models.BigIntegerField(
        db_index=True,
        verbose_name="OBJECTID de origem",
        help_text="Identificador da feição no arquivo original da Prefeitura. "
                  "Use para conferir um registro contra a fonte.",
    )
    dsqfl = models.CharField(
        max_length=14,
        db_index=True,
        verbose_name="Chave cadastral (DSQFL)",
        help_text="Chave do imóvel no cadastro municipal, 14 dígitos: "
                  "Distrito, Setor, Quadra, Face e Lote. É por ela que esta base "
                  "se liga às camadas de endereço e de pavimentos.",
    )
    cedifnum = models.IntegerField(
        null=True,
        verbose_name="Nº da edificação no lote",
        help_text="Um mesmo lote pode ter várias construções (casa, edícula, "
                  "garagem). Este número distingue uma da outra.",
    )

    altura_m = models.DecimalField(
        max_digits=6,
        decimal_places=2,
        verbose_name="Altura (m)",
        help_text="Altura da edificação acima do solo, derivada de LiDAR pela "
                  "Prefeitura (campo MDS da origem, que apesar do nome é a "
                  "diferença entre a cota do topo e a do terreno).",
    )
    cota_terreno = models.DecimalField(
        max_digits=8,
        decimal_places=3,
        null=True,
        verbose_name="Cota do terreno (m)",
        help_text="Altitude do chão na base da edificação. É o Z gravado na "
                  "geometria e o que assenta o prédio no relevo.",
    )
    cota_terreno_pcr = models.DecimalField(
        max_digits=8,
        decimal_places=3,
        null=True,
        blank=True,
        verbose_name="Cota original da Prefeitura (m)",
        help_text="A cota como veio da base municipal, antes da correção pelo MDT. "
                  "Preservada para permitir auditoria — dado que só existe em forma "
                  "processada não pode ser conferido.",
    )
    cota_terreno_mdt = models.DecimalField(
        max_digits=8,
        decimal_places=3,
        null=True,
        blank=True,
        verbose_name="Cota amostrada no MDT (m)",
        help_text="Cota do terreno medida no LiDAR do PE3D, sob o footprint.",
    )
    declividade_pct = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
        verbose_name="Declividade do terreno (%)",
        help_text="Inclinação do plano ajustado aos pontos do MDT sob a edificação. "
                  "Acima de 10% indica encosta.",
    )
    cota_topo = models.DecimalField(
        max_digits=8,
        decimal_places=3,
        null=True,
        verbose_name="Cota do topo (m)",
        help_text="Altitude do telhado. Guardada junto com a cota do terreno "
                  "para permitir auditar a altura: topo − terreno deve dar altura.",
    )
    area_m2 = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        verbose_name="Área do footprint (m²)",
        help_text="Área da projeção da edificação no chão, vinda da origem. "
                  "Materializada porque a geometria está em graus, e calcular "
                  "área em metros exigiria conversão a cada consulta.",
    )

    bairro = models.CharField(
        max_length=100,
        null=True,
        blank=True,
        db_index=True,
        verbose_name="Bairro",
        help_text="Preenchido por cruzamento espacial com a camada de bairros. "
                  "Vazio quando a edificação cai fora dos limites publicados.",
    )
    endereco = models.CharField(
        max_length=200,
        null=True,
        blank=True,
        verbose_name="Endereço",
        help_text="Vem por cruzamento de DSQFL com a camada Edificações-Lotes. "
                  "Ainda não preenchido.",
    )
    pavimentos = models.IntegerField(
        null=True,
        blank=True,
        verbose_name="Pavimentos",
        help_text="Contagem de andares, obtida contando registros na camada "
                  "Edificações-Pavimentos (um registro por andar). Não é "
                  "estimativa por altura. Ainda não preenchido.",
    )
    fonte = models.CharField(
        max_length=20,
        default="pcr",
        verbose_name="Fonte do dado",
        help_text="De onde veio o registro. 'pcr' = Prefeitura do Recife.",
    )

    geom = models.MultiPolygonField(
        srid=4326,
        dim=3,
        verbose_name="Footprint 3D",
        help_text="Contorno da edificação em WGS84 (graus). Cada vértice tem Z, "
                  "que carrega a cota do terreno — é o que permite extrudar o "
                  "prédio a partir do chão real, e não de uma base plana.",
    )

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


class Pavimento(models.Model):
    """Um pavimento desenhado do cadastro da Prefeitura, já posicionado em altitude."""

    dsqfl = models.CharField(
        max_length=14,
        db_index=True,
        verbose_name="Chave cadastral (DSQFL)",
        help_text="Lote a que este pavimento pertence.",
    )
    pavimento = models.IntegerField(
        verbose_name="Andar",
        help_text="Número do andar, a partir de 1.",
    )
    camada = models.CharField(
        max_length=60,
        verbose_name="Camada de origem",
        help_text="Rótulo do cadastro: 1_Pavimento, 2_Pavimento_Parcial, Telheiro, etc.",
    )
    cota_base = models.DecimalField(
        max_digits=8,
        decimal_places=3,
        verbose_name="Cota da base (m)",
        help_text="Altitude do piso deste andar.",
    )
    cota_topo = models.DecimalField(
        max_digits=8,
        decimal_places=3,
        verbose_name="Cota do topo (m)",
        help_text="Altitude do teto deste andar.",
    )
    geom = models.MultiPolygonField(
        srid=4326,
        verbose_name="Contorno do andar",
        help_text="Contorno próprio deste pavimento — é o que produz os recuos.",
    )

    class Meta:
        verbose_name = "Pavimento"
        verbose_name_plural = "Pavimentos"
        ordering = ["dsqfl", "pavimento"]
        indexes = [models.Index(fields=["dsqfl", "pavimento"], name="pav_dsqfl_num_idx")]

    def __str__(self):
        return f"{self.dsqfl} — andar {self.pavimento}"


class Iptu(models.Model):
    """
    Cadastro do IPTU, lido da view `iptu`.

    managed = False: o Django lê, mas não cria nem altera a tabela. Quem manda no
    schema é o pipeline (`make iptu`), que recarrega a base inteira a cada
    execução. Sem isso, o `makemigrations` tentaria criar uma tabela que já existe.
    """

    id = models.IntegerField(primary_key=True)
    cod_logradouro = models.IntegerField(
        null=True,
        verbose_name="Código do logradouro",
        help_text="Identificador da rua no cadastro municipal.",
    )
    logradouro = models.CharField(max_length=200, null=True)
    numero = models.IntegerField(null=True)
    bairro = models.CharField(max_length=100, null=True, db_index=True)
    cep = models.IntegerField(null=True)

    uso = models.CharField(
        max_length=60,
        null=True,
        verbose_name="Uso do imóvel",
        help_text="Residencial ou comercial. É o campo que a base de edificações "
                  "não tem — por isso o IPTU entrou no projeto.",
    )
    padrao = models.CharField(max_length=40, null=True, verbose_name="Padrão construtivo")
    tipo_construcao = models.CharField(max_length=60, null=True)
    estrutura = models.CharField(max_length=60, null=True)
    empreendimento = models.CharField(max_length=60, null=True)

    ano_construcao = models.IntegerField(
        null=True,
        db_index=True,
        verbose_name="Ano da construção",
        help_text="Permite datar a ocupação. Os anos 1980 concentram 116 mil "
                  "imóveis, quase o dobro de qualquer outra década.",
    )
    flag_pavimento = models.IntegerField(
        null=True,
        verbose_name="Flag de pavimento",
        help_text="Apesar do nome na origem ('quantidade de pavimentos'), NÃO é "
                  "contagem de andares: só assume 1 e -1.",
    )

    area_construida = models.FloatField(null=True, verbose_name="Área construída (m²)")
    area_terreno = models.FloatField(null=True, verbose_name="Área do terreno (m²)")
    valor_m2_construcao = models.FloatField(null=True, verbose_name="Valor do m² construído")
    valor_m2_terreno = models.FloatField(null=True, verbose_name="Valor do m² do terreno")
    valor_total = models.FloatField(null=True, verbose_name="Valor total estimado")
    valor_iptu = models.FloatField(null=True, verbose_name="IPTU cobrado")

    geom = models.PointField(
        srid=4326,
        null=True,
        verbose_name="Localização",
        help_text="Coordenada aproximada: só 22,6% caem dentro do footprint correto. "
                  "Serve para agregação por área, não para casar imóvel a imóvel.",
    )

    class Meta:
        managed = False
        db_table = "iptu"
        verbose_name = "Imóvel (IPTU)"
        verbose_name_plural = "Imóveis (IPTU)"
        ordering = ["id"]

    def __str__(self):
        return f"{self.logradouro}, {self.numero} — {self.uso}"


class Bairro(models.Model):
    """
    Bairros do Recife, lidos da view `bairros`.

    Não é dado descartável como os demais staging: alimenta o join espacial que
    preenche o campo `bairro` das edificações, e serve para recorte e agregação.
    """

    id = models.IntegerField(primary_key=True)
    codigo = models.IntegerField(null=True, verbose_name="Código do bairro")
    nome = models.CharField(max_length=100, db_index=True)
    rpa = models.IntegerField(
        null=True,
        verbose_name="RPA",
        help_text="Região Político-Administrativa. O Recife tem 6.",
    )
    microrregiao = models.IntegerField(null=True)
    area_m2 = models.FloatField(null=True, verbose_name="Área (m²)")
    geom = models.MultiPolygonField(srid=4326, null=True)

    class Meta:
        managed = False
        db_table = "bairros"
        verbose_name = "Bairro"
        verbose_name_plural = "Bairros"
        ordering = ["nome"]

    def __str__(self):
        return self.nome


class StagingEdificacao3D(models.Model):
    """
    Base "Edificações 3D" como veio da Prefeitura, sem transformação.

    Existe para auditoria: comparar o bruto com a tabela final prova que nada se
    perdeu na importação. Foi assim que os 414 pavimentos fantasma apareceram.

    Os nomes de campo são os da origem, de propósito — inclusive `mds`, que
    apesar do nome é a ALTURA do prédio, não um modelo de superfície.
    """

    fid = models.IntegerField(primary_key=True)
    objectid = models.IntegerField(null=True)
    dsqfl = models.CharField(max_length=20, null=True, db_index=True)
    cedifnum = models.FloatField(null=True)
    mdt = models.FloatField(null=True, verbose_name="MDT — cota do terreno")
    mde = models.FloatField(null=True, verbose_name="MDE — cota do topo")
    mds = models.FloatField(null=True, verbose_name="MDS — altura do prédio (não é superfície)")
    geom = models.MultiPolygonField(srid=4326, dim=3, null=True)

    class Meta:
        managed = False
        db_table = "staging_edif3d"
        verbose_name = "Staging: Edificação 3D"
        verbose_name_plural = "Staging: Edificações 3D"

    def __str__(self):
        return f"{self.objectid} ({self.dsqfl})"


class StagingPavimento(models.Model):
    """Camada de pavimentos como veio da Prefeitura — um registro por andar."""

    fid = models.IntegerField(primary_key=True)
    objectid = models.IntegerField(null=True)
    dsqfl = models.CharField(max_length=20, null=True, db_index=True)
    layer = models.CharField(
        max_length=60,
        null=True,
        verbose_name="Camada",
        help_text="1_Pavimento, Telheiro, Guarita, Base_de_Predio… nem tudo é andar.",
    )
    pavimento = models.IntegerField(null=True, verbose_name="Número do andar")
    qtarea_tipo = models.FloatField(null=True, verbose_name="Área do pavimento (m²)")
    geom = models.MultiPolygonField(srid=4326, null=True)

    class Meta:
        managed = False
        db_table = "staging_edif_pav"
        verbose_name = "Staging: Pavimento"
        verbose_name_plural = "Staging: Pavimentos"

    def __str__(self):
        return f"{self.dsqfl} — {self.layer}"


class StagingLote(models.Model):
    """Área construída por lote, com o endereço completo. Junta pela chave DSQFL."""

    fid = models.IntegerField(primary_key=True)
    dsqfl = models.CharField(max_length=20, null=True, db_index=True)
    nmendcomp = models.CharField(max_length=250, null=True, verbose_name="Endereço completo")
    geom = models.MultiPolygonField(srid=4326, null=True)

    class Meta:
        managed = False
        db_table = "staging_edif_lotes"
        verbose_name = "Staging: Lote"
        verbose_name_plural = "Staging: Lotes"

    def __str__(self):
        return f"{self.dsqfl} — {self.nmendcomp}"
