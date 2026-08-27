# Auditoria das bases da Prefeitura do Recife

Executada em 2026-08-26. Fonte: [Portal de Dados Abertos do Recife](https://dados.recife.pe.gov.br/dataset/area-urbana),
dataset **"Área urbana"** (42 recursos). Licença **ODbL**, responsável SEINFRA/EMPREL,
atualização anual, metadata modificada em 2026-03-02.

> Licença ODbL é a mesma do OpenStreetMap. Compatível para combinar as duas bases —
> mas é *share-alike*: se você publicar os dados derivados, eles herdam a ODbL.
> Publicar só as imagens/visualização não dispara isso.

## Resumo executivo

**A Prefeitura já publica as edificações do Recife em 3D, com altura derivada de LiDAR.**
Isso elimina a etapa que eu tinha planejado como Fase 4 do projeto (baixar o PE3D, gerar
nDSM, rodar zonal statistics). O trabalho já está feito e publicado.

## Camadas relevantes

| Recurso | Formato | Tamanho | Papel no projeto |
|---|---|---|---|
| **Edificações 3D** | ZIP → GeoJSON | 97 MB (605 MB descompactado) | **Base principal.** Footprint + cota do terreno + altura |
| Edificações - Pavimentos | GeoJSON | 172 MB | Um registro **por pavimento** → contagem de andares e recuos |
| Edificações - Lotes | GeoJSON | 84 MB | Área construída por lote + endereço |
| Lotes | GeoJSON | 137 MB | Lote cadastral |
| Quadras / Face de Quadra | GeoJSON | 42 / 106 MB | Contexto urbano, ligação com logradouro |
| Bairros do Recife | GeoJSON | 2.2 MB | Recorte para desenvolvimento |

## Edificações 3D — anatomia

CRS declarado: `urn:ogc:def:crs:OGC:1.3:CRS84` (= EPSG:4326, mas com ordem lon/lat explícita).
Geometria: `MultiPolygon` **com Z**.

### Campos

| Campo | Significado |
|---|---|
| `OBJECTID` | id interno |
| `DSQFL` | chave cadastral, 14 dígitos: `D.SSSS.QQQ.FF.LLLL` (Distrito, Setor, Quadra, Face, Lote) |
| `CEDIFNUM` | número da edificação dentro do lote |
| `CSETCECODI`, `CQUASECODI`, `CFACESNUME`, `CDLOTENUM`, `CDSADMCODI` | componentes do DSQFL, separados |
| `MDT` | **cota do terreno** (m) — chão nu |
| `MDE` | **cota absoluta do topo** (m) |
| `MDS` | **altura da edificação acima do solo** (m) |
| `Z_MIN`, `Z_MAX`, `Z_MEAN` | estatísticas da cota do topo |
| `VERTEX_CNT`, `LENGTH3D` | geometria |
| `DB2GSE.ST_Area(SHAPE)` | área em m² (nome herdado do DB2 Spatial Extender) |
| `NMENDER`, `CLINK`, `NUMERO` | endereço — **vazios** |

### ⚠️ A nomenclatura MDT/MDS/MDE aqui NÃO é a convencional

Na literatura, MDS é o modelo de superfície em cota absoluta. Neste dataset **não é**.
A relação verdadeira, verificada em **523.544 de 523.547 feições** (99,9994%):

```
MDE − MDT = MDS
```

Ou seja, nesta base:
- `MDT` = cota do terreno (absoluta)
- `MDE` = cota do topo do prédio (absoluta)
- `MDS` = **altura do prédio** (relativa) — é o que a literatura chama de **nDSM**

**Portanto: `altura_m = MDS`.** Não invente fórmula, o campo já é a altura.

O Z da geometria vem preenchido com o valor de `MDT` — ou seja, o footprint já está
posicionado na cota real do terreno. Isso resolve de graça o problema de "prédio
flutuando ou enterrado" no Cesium, **desde que o terreno usado seja o mesmo MDT do PE3D**.

### Estatísticas (523.547 feições)

```
DSQFL distintos    : 124.005        (~4,2 edificações por lote)
máx. edif. por DSQFL: 551           ⚠️ investigar — provável lote "coringa"
sem endereço       : 523.547 (100%) ⚠️ NMENDER vem em branco em TODAS

ALTURA (campo MDS), em metros
  min    -0,33     p01  1,71     p25  3,00     mediana 3,59
  p75     5,54     p95  8,94     p99 19,04     máx  132,06
  média   4,72
  <= 0 m : 2 feições      > 100 m : 124 feições      > 150 m : 0
```

Leitura desses números:
- **Mediana 3,59 m** = casa térrea. É o Recife real: a cidade é majoritariamente
  horizontal, e os espigões de Boa Viagem são a cauda da distribuição.
- **p99 = 19 m** contra **máx = 132 m**: distribuição de cauda muito longa. Isso importa
  para o LOD — 1% dos prédios domina a silhueta visual da cidade.
- **132 m de máximo** é coerente com os edifícios mais altos do Recife. O dado passa no
  teste de sanidade.
- **Só 2 feições com altura ≤ 0** e mínimo de −0,33 m: qualidade excelente. Filtrar.

## Consequências para a arquitetura

1. **A Fase 4 (LiDAR PE3D → nDSM → zonal stats) deixa de ser dependência.** A altura já
   vem pronta e derivada de LiDAR pela própria Prefeitura.
2. **O PE3D continua necessário — para o TERRENO.** A decisão de servir terreno próprio
   derivado do MDT deixou de ser "melhor história de portfólio" e virou **requisito
   técnico**: as bases dos prédios estão em cota ortométrica do PE3D. Se o terreno do
   Cesium for outro (Cesium World Terrain), os prédios vão descasar do chão.
3. **Referencial altimétrico vira a questão crítica.** As cotas são ortométricas
   (referidas ao geoide). Cesium trabalha em altura elipsoidal. No Recife a separação
   geoidal é da ordem de −5 a −10 m. Tem que ser tratado, e agora, não depois.
4. **Endereço não está aqui.** Vem por join `DSQFL` → *Edificações - Lotes* (campo
   `nmendComp`) ou → *Lotes*.
5. **Pavimentos não estão aqui.** Vêm de *Edificações - Pavimentos*, contando registros
   por edificação. Atenção: o campo `pavimento` é texto livre (`TERREO`, `COBERTURA`,
   `SUBSOLO`, números…) — vai precisar de normalização.

## A ser investigado

- [ ] O DSQFL com 551 edificações — é lixo, área pública, ou favela mapeada em bloco?
- [ ] `Edificações - Pavimentos` casa com `Edificações 3D` por `DSQFL` **+ `CEDIFNUM`**,
      ou só por `DSQFL`? Define se dá para ter nº de andares por edificação ou só por lote.
- [ ] Distribuição do campo `pavimento` (texto) para montar a tabela de normalização.
- [ ] Separação geoidal no Recife (MAPGEO2015 do IBGE) para converter ortométrico → elipsoidal.
- [ ] Existe `uso` da edificação em alguma camada? (não está em nenhuma das auditadas)
- [ ] Confrontar altura `MDS` com `pavimentos × 3` para achar erros grosseiros nos dois lados.

## Notas operacionais

- O CKAN redireciona o download para storage assinado (`ckan-storage-download.app.emprel.gov.br`).
  **`curl` precisa de `-L`** ou você baixa uma página HTML de redirect achando que é o dado.
- O servidor **ignora HTTP Range** — não dá para baixar pedaço de arquivo.
- API do catálogo: `https://dados.recife.pe.gov.br/api/3/action/package_show?id=area-urbana`
  — o download inteiro é scriptável, nada de clicar no site.
- O certificado de `www2.recife.pe.gov.br` não valida em cliente padrão (`-k` no curl).
- 605 MB de GeoJSON: importar com `ogr2ogr` em streaming, nunca `json.load()`.

---

# Auditoria das camadas de endereço e pavimentos

Executada em 2026-08-27, na Fase 3.

## Edificações - Lotes (74.013 feições)

Campos: `DSQFL` (chave de 14 dígitos) e `NMENDCOMP` (endereço completo).

**1 feição em 74.013 tem endereço no lugar da chave** — a primeira do arquivo,
justamente. As outras 99,99% estão corretas. Serve de lembrete: nunca concluir
sobre um dataset pelo primeiro registro.

Cobertura: cruza com **206.896 edificações (39,5%)** da base 3D.

## Edificações - Pavimentos (230.356 feições)

Campos: `DSQFL`, `LAYER`, `PAVIMENTO`, `QTAREA_TIPO`, `OBSERVACOE`.

**`PAVIMENTO` é inteiro, não texto** — ao contrário do que diz o dicionário de dados
publicado. É o número do andar. Logo, o total de pavimentos de um imóvel é
`MAX(PAVIMENTO)`, **não** `COUNT(*)`: a camada inclui registros que não são andar.

`LAYER` tem 26 valores distintos. Os principais:

```
1_Pavimento           132.376        Telheiro            34.692
2_Pavimento            21.726        2_Pavimento_Parcial 21.122
3_Pavimento             3.988        3_Pavimento_Parcial  3.040
Acima_04_Pav            2.755        Construção           2.110
4_Pavimento             1.763        Base_de_Predio       1.505
```

`PAVIMENTO = 0` aparece 4.474 vezes e não representa andar — filtrado no pipeline.

`Acima_04_Pav` indica que, a partir do 5º andar, a Prefeitura às vezes desenha os
pavimentos agrupados em vez de um a um.

## ⚠️ Não existe CEDIFNUM nesta camada

**O dado de pavimentos é por LOTE, não por edificação.** Isso resolve a pendência
aberta na primeira auditoria — e obriga uma decisão de modelagem.

Atribuir `MAX(pavimento)` a todas as edificações do lote está errado: um lote com
torre de 15 andares também tem a garagem, e ela receberia 15. A prova está nos números:

| Regra usada | metros por pavimento |
|---|---|
| Média de todas as edificações do lote | 1,4 m (absurdo) |
| **Edificação mais alta do lote** | **~3,1 m (correto)** |

## ✅ Validação cruzada entre fontes independentes

Comparando `MAX(PAVIMENTO)` (cadastro administrativo) com a altura da edificação mais
alta do lote (medição LiDAR) — duas fontes que não se conhecem:

```
pavimentos   altura do mais alto   m/pavimento
     1              3,6 m             3,62
     2              6,2 m             3,11
     5             14,8 m             2,96
    10             31,2 m             3,12
    15             47,0 m             3,13
    17             51,5 m             3,03
```

Pé-direito consistente em ~3,1 m de 1 a 17 andares. **As duas bases se validam
mutuamente**, e isso dá confiança tanto na altura do LiDAR quanto na contagem cadastral.

## Resultado no banco

```
523.545 edificações
206.896 com endereço      (39,5%)
 73.716 com pavimentos    (14,1% — só a edificação mais alta de cada lote)
```

---

# Correções e verificações adicionais (2026-08-27)

## A cota é UMA por edificação, não por vértice

Verificado nas 523.547 feições:

```
vértices com Z diferente dentro do mesmo prédio :  0
prédios cujo Z difere do campo MDT              :  0
Z_MIN = Z_MAX                                   :  523.547 (todos)
```

**O footprint é um anel horizontal plano.** Todo vértice tem o mesmo Z, e esse Z é
exatamente o `MDT`. A Prefeitura amostrou o raster e colapsou num valor único por
edificação; o prédio é modelado como base plana em `MDT` e topo plano em `MDT + MDS`.

### Consequência para a Fase 5 (terreno próprio)

Quando o MDT do PE3D entrar como terreno do Cesium (50 cm de resolução, ondulado), a
base plana do prédio vai divergir do chão real em encostas. Num morro com 10% de
declividade e 12 m de fachada, o desnível real passa de 1 m: o prédio aparece
**enterrado do lado de cima e flutuando do lado de baixo**.

Saídas, em ordem de esforço:
1. **Rebaixar a base** — extrudar a partir de `MDT − margem`. O prédio penetra o
   terreno em vez de descolar. Ninguém vê o que está enterrado; todo mundo vê o que
   flutua. É o que a maioria dos visualizadores de cidade faz.
2. **Recalcular a cota mínima** do footprint direto no raster do PE3D
   (`MIN` do MDT dentro do contorno) e usar como base. Mais correto, mais trabalho.

## ⚠️ Correção: Z_MIN / Z_MAX / Z_MEAN estão vazios

```
Z_MAX = 0                          : 521.826  (99,7%)
Z_MAX preenchido e igual ao MDE     :   1.398
Z_MAX preenchido com outro valor    :     323
```

Na primeira auditoria eu li três feições que por acaso caíram nos 0,3% preenchidos e
concluí que `Z_MIN`/`Z_MAX`/`Z_MEAN` eram a cota do topo. **Não são utilizáveis.**

Os campos válidos são `MDT`, `MDE` e `MDS` — e a relação `MDE − MDT = MDS` foi
verificada nas 523.547 linhas, não em amostra. É por isso que verificação em amostra
serve para levantar hipótese, e verificação na base inteira serve para concluir.

## Campo ELEVATION

`ELEVATION <> 0` em 231.379 feições (44%). Não investigado ainda — pode ser cota
alternativa ou resíduo de processamento. Não é usado pelo pipeline.

---

# Varredura do portal e fontes alternativas (2026-08-27)

Motivada pela pergunta: existe base do Recife **sem** a aproximação de base plana?

## Portal de Dados Abertos do Recife: 222 datasets

Nenhum outro traz geometria 3D ou LiDAR. `area-urbana` é a única com altura.

## PE3D — a base sem aproximação

[Portal PE3D](https://pe3d.pe.gov.br) · [APAC](https://www.apac.pe.gov.br/pe3d) ·
[SRHS](https://www.srhs.pe.gov.br/programas-acoes/pe3d)

Publica **ortofotos e perfilamento a laser**: escala 1:5.000 em todo o estado e
**1:1.000 em 17 municípios** (verificar se o Recife está entre eles — provável, por
ser a capital). Download por quadrícula ou por município, com escolha de formato.
Exige cadastro gratuito.

Com o dado bruto dá para eliminar as duas aproximações da base municipal:

| Aproximação | Como o PE3D resolve |
|---|---|
| Base plana numa cota única | Cota do terreno **por vértice**, amostrada no MDT |
| Topo plano numa cota única | Telhado real pelo MDS — laje vs. duas águas |

Executado por consórcio (Esteio, Engefoto, Aeroimagem, Fiducial, Lactec), levantamento
iniciado em 2014, ~R$ 21,5 milhões, financiamento do Banco Mundial.

## IPTU — resolve a pendência do "uso"

Dataset `imposto-predial-e-territorial-urbano-iptu`: CSVs anuais de 2014 a 2026
(~128 MB o de 2026). Campos relevantes por imóvel:

```
tipo de uso do imóvel               ← o campo que faltava
ano da construção corrigido         ← idade da construção
quantidade de pavimentos            ← contagem INDEPENDENTE da camada de pavimentos
tipo de padrão da construção
Tipo de Construção / Estrutura / Empreendimento
AREA CONSTRUIDA / AREA TERRENO
valor total do imóvel estimado
logradouro, numero, complemento, bairro, CEP, Código Logradouro
```

**⚠️ A chave cadastral foi deliberadamente removida.** O "Número do contribuinte" vem
criptografado e não há inscrição imobiliária — anonimização por privacidade. Não dá
para juntar por `DSQFL`.

Caminho possível: pareamento **por endereço**. O IPTU tem logradouro/número/bairro/CEP;
temos endereço completo em 206.896 edificações. Pareamento textual é imperfeito, mas
`Código Logradouro` + número pode dar uma taxa de acerto razoável — a checar.

Ganho potencial se funcionar: colorir a cidade por **uso** e por **idade**, e uma
terceira medição independente de pavimentos para cruzar com as duas que já temos.

---

# Análise de precisão e cobertura (2026-08-27)

## Defeito encontrado e corrigido: enriquecimento não era idempotente

`06_enriquecer.sql` só fazia `UPDATE`, nunca limpava antes. Ao rodar o script depois de
mudar uma regra, os valores da rodada anterior sobreviviam nas linhas que a nova regra
não alcançava.

Sintoma real: **414 prédios ficaram com `pavimentos = 0`** — resíduo da primeira versão
do script, que aceitava `pavimento IS NOT NULL`, antes de o filtro `pavimento > 0`
existir. O número de prédios com valor (73.716) não batia com o de lotes que casaram
(73.302), e a diferença era exatamente 414.

Corrigido com um `UPDATE ... SET endereco=NULL, pavimentos=NULL` no início da transação.
Verificado: duas execuções seguidas produzem números idênticos.

**Lição: `UPDATE` sem limpar antes não é idempotente.** Só parece.

## A cobertura não é aleatória — é estrutural

Distribuição do `DSQFL` por tamanho, na base 3D:

```
14 dígitos   236.800 prédios (45,2%)   lote = 0 em 1 registro
11 dígitos   222.175 prédios (42,4%)   lote = 0 em TODOS
10 dígitos    64.568 prédios (12,3%)   lote = 0 em TODOS
```

A chave é a concatenação de `distrito(1) + setor(4) + quadra(3) + face(2) + lote(4)`.
Verificado: reconstruindo a chave a partir das colunas de componente, o resultado bate
**exatamente** com o `DSQFL` original nas 236.800 linhas de 14 dígitos.

**Chave curta = `lote = 0` = imóvel sem lote cadastrado.** Não é erro de formatação: é
ausência de registro no cadastro de lotes. Testado — reconstruir a chave com padding não
produz nenhum match novo (212.477 contra 212.479, dois a menos).

Esses imóveis concentram-se na periferia:

```
Cohab - Ibura de Cima  19.776      Nova Descoberta   7.765
Ibura                  15.300      Torrões           7.135
Várzea                  8.712      Dois Unidos       6.242
Água Fria               7.957      Barro             6.211
```

### O que isso significa

O LiDAR enxerga **todo telhado**. O cadastro de lotes cobre apenas a propriedade
formalmente parcelada. A diferença entre os dois é, literalmente, a cidade informal.

### Cobertura reinterpretada

Medir o join contra os 523.545 prédios misturava duas populações e dava 39,5% — número
enganoso. Separando:

| | prédios | lotes | com endereço | lotes com pavimentos |
|---|---|---|---|---|
| **Com lote cadastrado** | 236.800 | 83.231 | **87,4%** | **88,1%** |
| **Sem lote (lote = 0)** | 286.745 | 40.774 | 0% | 0% |

**O cruzamento funciona a ~88% onde ele pode funcionar.** O limite não é do código nem
da chave — é do cadastro municipal.

## Outras verificações

- **Integridade da transformação**: staging e tabela final têm 523.545 linhas, altura
  média 4,724 vs 4,725 (arredondamento para 2 casas) e máxima idêntica de 132,06 m.
- **Qualidade do endereço**: 206.896 preenchidos, 68.752 distintos (~3 construções por
  endereço, coerente com a média de edificações por lote), 99,3% com CEP, nenhum
  malformado.
- **Anomalia dos 11.660 "pavimentos do mesmo lote"**: era `DSQFL` **vazio** na camada de
  pavimentos agrupando tudo junto. Não é lote coringa.
- **Chaves nas camadas de atributo**: 74.010 de 74.013 nos lotes e 218.676 de 230.356 nos
  pavimentos têm 14 dígitos. O problema de padding está só na base 3D, e é inofensivo.

---

# Quanto o terreno vai afetar os prédios (2026-08-27)

Pergunta que motivou: ao ligar o terreno do PE3D, os prédios vão se adequar ou vão
descolar do chão?

**Medido**, não estimado. Método: variação da cota do terreno **dentro do mesmo lote**.
Como as construções de um lote estão a poucos metros umas das outras, essa variação
aproxima a declividade local — exatamente o que o MDT vai revelar e que a base plana
de cada edificação ignora.

## Quantos prédios têm problema

```
plano      (< 1 m de variação no lote)   262.097 prédios   62,1%   sem problema
suave      (1–3 m)                        59.041           14,0%   imperceptível
inclinado  (3–8 m)                        42.841           10,2%   visível
encosta    (> 8 m)                        57.761           13,7%   quebra a cena
```

**~24% dos prédios (100 mil) vão descolar do terreno de forma perceptível.**

## Onde

Desnível médio dentro de um único lote:

```
Nova Descoberta        11,67 m   (máx 56,1 m)
Brejo da Guabiraba      9,72 m
Alto José Bonifácio     8,91 m
Alto Santa Terezinha    8,61 m
Vasco da Gama           8,55 m
Córrego do Jenipapo     8,40 m
Morro da Conceição      8,06 m
Passarinho              7,47 m   (máx 57,4 m)
```

Onze metros de desnível num lote é mais de três andares de erro.

São os mesmos bairros da cidade informal (sem lote cadastrado). **Os morros do Recife
concentram os dois problemas**: não têm cadastro e têm o relevo mais acidentado.

Em Boa Viagem, Pina, Derby — a cidade plana — nada muda.

## Causa

A base tem **uma cota por edificação**, do centro do footprint. O MDT terá 50 cm de
resolução. Numa encosta, a fachada de cima e a de baixo estão em cotas diferentes, mas
a caixa tem base plana: fica enterrada de um lado e flutuando do outro.

**A cota por ponto não existe na base municipal — mas existe no raster do PE3D.**

## Soluções, por fidelidade

| # | Solução | Como | Resolve |
|---|---|---|---|
| 1 | Rebaixar a base | Extrudar de `cota − margem`; margem proporcional à declividade | Esconde: prédio enterra em vez de flutuar |
| 2 | **Cota mínima sob o footprint** | `MIN` do raster MDT dentro do contorno (zonal statistics) | Base plana, mas nunca flutua |
| 3 | Cota por vértice | Amostrar o raster em cada ponto do contorno | Base acompanha a encosta — correção completa |

Recomendado: **2**, com **1** como rede de segurança. A **3** é o correto de verdade, mas
exige gerar a malha do prédio manualmente — os visualizadores extrudam a partir de um
plano horizontal.

A técnica da 2 e da 3 é o **zonal statistics** que saiu do roteiro quando descobrimos que
a altura já vinha pronta da Prefeitura. Volta agora, para um problema que a Prefeitura
não resolveu.

## A verificar antes de investir

- [ ] **O Recife está entre os 17 municípios com escala 1:1.000 do PE3D?** Na 1:5.000 a
      resolução é menor e o ganho encolhe.
- [ ] **Ondulação geoidal pelo MAPGEO do IBGE.** As cotas do PE3D são ortométricas, o
      Cesium quer elipsoidais. Sem a correção, a cidade inteira desloca alguns metros na
      vertical — de forma uniforme, o que é traiçoeiro porque *parece* certo.
- [ ] Baixar o **MDS** junto do MDT: permite saber se o topo é laje ou telhado inclinado,
      resolvendo a outra aproximação (topo plano).

## Bloqueio operacional

O download do PE3D **exige cadastro no portal** (https://pe3d.pe.gov.br) e não tem API
pública. É o único passo do projeto que não dá para automatizar. Existe um
[plugin de QGIS](https://plugins.qgis.org/plugins/pe3d_downloader/) que automatiza após
o login.

## Nomeando o problema: terraplanagem virtual

A base plana grudada no terreno é, na prática, **terraplanagem virtual** — achatar o
chão para o prédio caber, em vez de moldar o prédio ao chão.

**Quem fez a aproximação foi a Prefeitura**, ao colapsar o raster num valor único por
edificação. Nós herdamos o dado já achatado. As soluções 1 e 2 da tabela acima *aceitam*
essa herança e só escolhem onde apoiar a caixa; a solução 3 a desfaz.

Com o MDT do PE3D em mãos, aceitar não é necessário: os pontos existem.

### O que muda ao ir para a solução 3

```
hoje          contorno com Z único por edificação   →  caixa, base plana
por vértice   cada ponto com sua cota real do MDT   →  base acompanha a encosta
```

A coluna já é `MultiPolygonZ` e suporta Z variável por vértice. A limitação não é do
banco — é que hoje todos os vértices carregam o mesmo valor.

### O que quebra, e por que isso é bom

`extrudedHeight` do Cesium extruda a partir de um **plano horizontal**. Com base
inclinada essa API deixa de servir: é preciso gerar a malha do prédio (as faces laterais
ligando cada vértice da base ao do topo). Isso é `CG_Extrude` do SFCGAL, já instalado —
e o resultado é geometria 3D de verdade, não "polígono + altura".

**Malha 3D é exatamente o que o `pg2b3dm` consome.** A base inclinada empurra o projeto
naturalmente para os 3D Tiles, que era o objetivo de aprendizado desde o início. Os dois
caminhos se encontram aqui.

### Decisão de modelagem: plano ajustado, não recorte pixel a pixel

Prédio real não tem base em degrau acompanhando cada ondulação do chão — tem fundação.
O correto é ajustar um **plano inclinado** aos pontos do MDT sob o footprint (regressão
linear), não recortar fielmente cada célula do raster.

É a diferença entre "prédio construído numa encosta" e "prédio derretido sobre o morro".

### Limite que nenhuma solução cruza

A caixa extrudada não é o prédio: ignora recuo de fachada, marquise, pilotis e telhado
inclinado. Os pavimentos empilhados atacaram parte disso. O resto exigiria fotogrametria
ou a nuvem de pontos bruta — aí o projeto deixa de ser "cidade 3D" e vira gêmeo digital.

### Ordens de grandeza do erro na base

```
hoje                    metros      (uma cota para o prédio inteiro)
MIN sob o footprint     ~1 m        (base plana, mas apoiada no ponto certo)
plano ajustado          ~25 cm      (o erro do próprio LiDAR)
```
