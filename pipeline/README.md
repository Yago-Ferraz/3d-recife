# Pipeline de dados

Do arquivo publicado pela Prefeitura até a tabela que a API consulta.

## Como rodar

Com o ambiente no ar (`make up`):

```bash
make pipeline
```

Isso executa, em ordem:

| Passo | Script | O que faz |
|---|---|---|
| 1 | `ingestor.py` | Baixa as bases do portal da Prefeitura |
| 2 | `02_importar.sh` | GeoJSON → `staging_edif3d` (523.547 linhas) |
| 3 | `03_importar_bairros.sh` | GeoJSON → `staging_bairros` (94 linhas) |
| 4 | `04_transformar.sql` | staging → `edificacoes_edificacao` |

Cada passo também roda sozinho:

```bash
make dados         # só baixar
make importar      # só carregar o staging
make transformar   # só reconstruir a tabela final
```

Rodar duas vezes é seguro: o download pula o que já existe e a transformação
reconstrói a tabela final do zero.

## Por que duas camadas de tabela

```
arquivo da PCR  →  staging_*  →  edificacoes_edificacao
                   nomes crus     modelo do Django
                   da origem
```

O staging preserva a origem fielmente: `MDS`, `DSQFL`, `CEDIFNUM`, e até o campo
`db2gse.st_area(shape)` com o nome herdado do DB2 onde essa base nasceu.

Isso compra três coisas:

1. **Corrigir a transformação não exige rebaixar 605 MB.** Errou o mapeamento?
   Roda o passo 4 de novo, em 20 segundos.
2. **Dá para auditar.** Comparar staging com a tabela final prova que nada se
   perdeu no caminho.
3. **Separar ingestão de transformação.** Cada passo falha por um motivo só, e
   você sabe onde olhar.

O staging é `UNLOGGED`: não escreve no WAL. É descartável — se o banco cair no
meio da carga, você roda de novo. Pagar durabilidade nele seria desperdício.

## Índices

Os índices são criados **depois** da carga, nunca antes. Com o índice existindo
durante o `INSERT`, cada uma das 523 mil linhas paga uma atualização de árvore —
e no caso do índice espacial GiST, rebalanceamento. Criando no fim, o Postgres
ordena tudo de uma vez.

Mesma lógica para o `COPY` em vez de `INSERT`: um `INSERT` por linha
desperdiçaria meio milhão de idas e voltas ao banco.

Tempos medidos nesta máquina:

```
importação do staging (523.547 feições)   30 s
transformação + join espacial             19 s
criação dos 3 índices                      1 s
```

## Truques que valem conhecer

**`/vsizip/`** — sistema de arquivos virtual do GDAL. O `ogr2ogr` lê o GeoJSON
de dentro do ZIP em streaming, sem descompactar 605 MB em disco:

```
/vsizip//dados/brutos/edificacoes-3d.zip/Edificacoes 3D.geojson
```

**`ST_PointOnSurface` e não `ST_Centroid`** — no join espacial que descobre o
bairro. O centroide de um polígono em "L" ou em "U" pode cair fora dele, e o
prédio não casaria com bairro nenhum. `ST_PointOnSurface` garante um ponto
dentro da geometria.

## Pendências conhecidas

- **7.086 edificações (1,4%) sem bairro.** Investigado: só 42 estão a menos de
  1 m da borda, então não é arredondamento de fronteira — a camada de bairros
  publicada tem buracos reais. 3.458 estão a mais de 100 m de qualquer bairro.
- **Endereço e pavimentos vazios.** Dependem das camadas Edificações-Lotes e
  Edificações-Pavimentos, que entram na Fase 3.

## Terreno do PE3D (fase 5)

```
1. Cadastro gratuito em https://www.pe3d.pe.gov.br/mapa.php
2. No SEU terminal (não dentro do container):
     export PE3D_USUARIO='seu@email'      # PowerShell: $env:PE3D_USUARIO='...'
     export PE3D_SENHA='sua-senha'
3. make terreno    # baixa, junta as folhas, corrige o referencial, gera overviews
4. make cotas      # amostra o MDT sob cada footprint
```

`make terreno` já depende de `make pe3d`, então o download acontece sozinho.

### O captcha

O login do portal é protegido por CAPTCHA — **de propósito**. Resolver isso por script
seria contornar um controle de acesso, então o downloader faz o contrário: salva a
imagem em `dados/brutos/pe3d/captcha.png`, você abre e digita o código uma vez.

O cookie de sessão fica em `dados/brutos/pe3d/.sessao` (fora do git) e é reaproveitado
nas execuções seguintes — o captcha só volta a aparecer quando a sessão expira.

Por isso `make pe3d` roda na **sua máquina**, não no container: precisa de terminal
interativo. Os passos seguintes rodam no container, que é onde o GDAL vive.

O script traduz os códigos internos do formulário do portal:

```
mdt        Modelo Digital de Terreno (RASTER)     <- é o que o projeto usa
mdt_xyz    Modelo Digital de Terreno (XYZ)
mds        Modelo Digital de Elevação (RASTER)
mds_xyzi   Modelo Digital de Elevação (XYZI)
orto       Ortoimagem
hipso      Intensidade-Hipsometria
```

**O Recife está na escala 1:1.000** — a de maior precisão do programa, junto com os
demais municípios da Região Metropolitana. O resto do estado tem 1:5.000.

Produtos oferecidos pelo portal:

```
Modelo Digital de Terreno (RASTER)    <- é o que queremos (chão nu)
Modelo Digital de Terreno (XYZ)
Modelo Digital de Elevação (RASTER)      o portal chama de "elevação" o que a
Modelo Digital de Elevação (XYZI)        literatura chama de MDS: o topo de tudo
Ortoimagem
Intensidade-Hipsometria
```

> Atenção ao vocabulário: no PE3D, "Modelo Digital de **Elevação**" é o topo de tudo
> (telhados e copas) — o que a literatura chama de MDS. Não confundir com "Modelo
> Digital de **Terreno**", que é o chão nu. É a terceira vez neste projeto que a
> nomenclatura de uma fonte diverge da convenção; ver `dados/AUDITORIA.md`.

Alternativa com login automatizado: [plugin de QGIS](https://plugins.qgis.org/plugins/pe3d_downloader/).

### Para que serve

**a) Relevo.** Sem terreno o Cesium desenha o elipsoide liso e o Recife fica achatado —
sem Casa Amarela, sem Dois Irmãos, sem o Morro da Conceição.

**b) Desfazer a terraplanagem.** A base municipal traz UMA cota por edificação. Em
encosta isso deixa o prédio enterrado de um lado e flutuando do outro, em ~24% das
edificações. `make cotas` amostra o raster nos vértices do contorno e ajusta um plano
inclinado.

> **⚠️ Sistema de coordenadas e referencial**
> O PE3D entrega em **UTM SIRGAS 2000, fuso 25S (EPSG:31985)** — em metros, não em
> graus. O script de amostragem reprojeta os footprints para o CRS do raster antes de
> ler; sem isso ele leria o lugar errado sem dar erro nenhum, só valores absurdos.
>
> As cotas são **ortométricas** (referidas ao geoide); o Cesium espera
> **elipsoidais**. O script tenta a conversão via grade geoidal do PROJ e **avisa** se
> ela não estiver disponível. Sem a correção a cidade inteira desloca na vertical de
> forma uniforme — e uniforme é traiçoeiro, porque *parece* certo.
> Para instalar as grades: `projsync --area-of-use Brazil` dentro do container.

### Por que plano ajustado, e não a cota de cada pixel

Prédio real tem fundação — não acompanha cada ondulação do chão. Recortar o raster
fielmente produziria um prédio derretido sobre o morro. O ajuste por mínimos quadrados
nos vértices dá a inclinação da fundação.

### Estado na interface

`GET /api/terreno/` informa se o terreno existe. O painel mostra a opção
"Terreno do PE3D" desabilitada com a explicação enquanto o dado não estiver lá.
