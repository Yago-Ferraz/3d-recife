# Glossário — os termos deste projeto, explicados do zero

Escrito porque eu atropelei a explicação em 2026-08-26. Cada termo tem uma analogia
antes da definição formal. Se algum termo do projeto não estiver aqui, é falha minha.

---

## Parte 1 — Como se mede altura na Terra

### Cota / altitude
"Cota" é altura medida em relação a alguma referência. Quando alguém diz "esse ponto
está na cota 7,32", quer dizer 7,32 metros acima da referência combinada.
A pergunta importante é sempre: **referência em relação a quê?** É o que a Parte 3 responde.

### LiDAR
`Light Detection and Ranging`. Um avião sobrevoa a cidade disparando um laser milhares
de vezes por segundo para o chão. O laser bate em algo, volta, e o equipamento mede
quanto tempo levou. Tempo × velocidade da luz = distância. Sabendo onde o avião estava
(GPS de alta precisão), você converte cada retorno num ponto 3D com coordenada e altura.

Resultado: uma **nuvem de pontos** — milhões de pontinhos flutuando no espaço que, juntos,
desenham o relevo, os telhados e as copas das árvores.

É a mesma tecnologia do sensor de carro autônomo, montada num avião.

### PE3D — "Pernambuco Tridimensional"
O projeto do Governo de Pernambuco que sobrevoou **o estado inteiro** com LiDAR
(financiamento do Banco Mundial, gerido pela APAC). O produto público são mapas de
altura de altíssima qualidade: resolução de ~50 cm e erro vertical menor que 25 cm.

Para efeito de comparação: os dados de elevação globais gratuitos mais comuns têm
resolução de 30 metros. O PE3D é **60 vezes mais detalhado**. É um ativo raro, e é o
motivo de esse projeto ser viável no Recife e não em qualquer cidade.

Portal: https://pe3d.pe.gov.br/mapa.php

### Raster
Uma grade de células, como uma imagem. A diferença é o que cada célula guarda: numa foto
é cor, num raster de elevação é **um número em metros**.

Imagine uma planilha gigante cobrindo o Recife, onde cada célula tem 50 cm × 50 cm e o
valor da célula é a altura daquele pedacinho de chão. Isso é um raster de elevação.

### MDT — Modelo Digital de **Terreno**
O **chão nu**. A altura do solo, como se você removesse todos os prédios, carros e árvores
da cidade e medisse só a terra.

### MDS — Modelo Digital de **Superfície**
O **topo de tudo**. A altura da primeira coisa que o laser encontrou vindo de cima:
o telhado, a copa da árvore, a laje.

> **A analogia do cobertor:** jogue um cobertor sobre uma sala cheia de móveis.
> - A superfície do cobertor é o **MDS** (segue o formato dos móveis).
> - O piso da sala é o **MDT** (o chão embaixo de tudo).
> - A altura de cada móvel é a **diferença entre os dois**.

### nDSM — a altura dos objetos
`nDSM` = *normalized Digital Surface Model*, "modelo de superfície normalizado".
É simplesmente:

```
nDSM = MDS − MDT
```

Ou seja: **a altura das coisas acima do chão**. É isso que a gente quer, porque é a
altura do prédio. O MDS sozinho não serve: um prédio de 10 m no alto de Casa Amarela tem
MDS bem maior que um prédio de 10 m em Boa Viagem, mas os dois têm 10 m de altura.

### MDE — Modelo Digital de Elevação
Na literatura é um termo guarda-chuva, meio ambíguo. **Na base do Recife ele tem um
significado específico**, que é o próximo tópico — e é onde quase se perde o projeto.

---

## Parte 2 — A pegadinha da base do Recife

Os campos da base "Edificações 3D" da Prefeitura se chamam `MDT`, `MDS` e `MDE`.
**Eles não seguem a convenção da literatura.** Testei a relação nas 523.547 feições:

```
MDE − MDT = MDS        ✓ confirmado em 523.544 (99,9994%)
```

Nesta base específica:

| Campo | O que é de verdade |
|---|---|
| `MDT` | cota do **terreno** (altura do chão) |
| `MDE` | cota do **topo do prédio** (altura absoluta do telhado) |
| `MDS` | **altura do prédio** — a diferença. É o nDSM, já calculado |

Um exemplo real, a primeira feição do arquivo:

```
MDT = 2,198     → o chão naquele ponto está 2,198 m acima da referência
MDE = 7,320     → o telhado está 7,320 m acima da referência
MDS = 5,122     → logo, o PRÉDIO tem 5,122 m de altura   (7,320 − 2,198)
```

**Por que isso quase custou o projeto:** se você assumisse a convenção normal, usaria
`MDE` como altura do prédio. Aquele prédio de 5 m viraria um prédio de 7,3 m. A cidade
inteira ficaria alta demais — mas de um jeito *plausível*, sem nada quebrar, sem erro
nenhum no console. Você só descobriria comparando com a realidade.

Erro silencioso é o pior tipo de erro. Foi por isso que auditamos antes de codar.

**Conclusão prática: `altura_m = MDS`.**

---

## Parte 3 — Altura em relação a quê? (geoide × elipsoide)

Este é o conceito mais difícil da lista. Vale o esforço, porque ele é a diferença entre
a cidade encaixar no chão ou flutuar.

### O problema
A Terra não é uma esfera. Também não é lisa. Então "altura de 7,32 metros" só significa
alguma coisa se você disser **acima de qual superfície de referência**. Existem duas
concorrentes, e este projeto vai usar as duas.

### O elipsoide — a Terra matemática
Uma bola levemente achatada nos polos, definida por uma fórmula. Perfeitamente lisa,
perfeitamente previsível. Não existe fisicamente; é um modelo.

É o que **o GPS usa** internamente, porque dá para calcular. E é o que **o Cesium usa**
para desenhar o globo.

### O geoide — a Terra da gravidade
Imagine que os oceanos invadissem os continentes por canais e se acomodassem. A
superfície que a água formaria, em equilíbrio, é o **geoide**. É o "nível do mar" levado
a sério, estendido por baixo dos continentes.

O geoide é **ondulado**, porque a gravidade não é igual em todo lugar: onde a rocha é mais
densa, a gravidade puxa mais e a água "empoça"; onde é menos densa, afunda. As ondulações
chegam a dezenas de metros mundo afora.

É o que a **engenharia e a topografia usam**, porque é o que corresponde à sensação física
de altura. Água escorre do ponto mais alto para o mais baixo *em relação ao geoide*, não
ao elipsoide.

### Os dois tipos de altitude

| Nome | Referência | Quem usa |
|---|---|---|
| **Altitude ortométrica** | geoide | topografia, engenharia, o PE3D, "altura acima do nível do mar" |
| **Altitude elipsoidal** | elipsoide | GPS bruto, CesiumJS |

A diferença entre elas, num ponto qualquer, chama-se **ondulação geoidal** (símbolo `N`).
No Brasil ela é negativa e da ordem de alguns metros a algumas dezenas.

> ⚠️ **A ser medido, não chutado.** O valor exato para o Recife sai do **MAPGEO** do IBGE,
> o modelo oficial brasileiro de ondulação geoidal. Está na lista de pendências da
> auditoria. Eu citei uma faixa aproximada antes; o número real tem que vir do MAPGEO.

### Por que isso importa aqui
As cotas da base do Recife são **ortométricas** (vêm do PE3D). O Cesium espera
**elipsoidais**. Se a gente entregar um número sem converter, a cidade inteira fica
deslocada verticalmente por alguns metros — para todos os prédios, na mesma direção.

De novo: um erro que **não quebra nada**. Só fica errado.

---

## Parte 4 — Terreno no Cesium

### O que é "terreno" aqui
Por padrão, o globo do Cesium é liso — o elipsoide puro. Sem morros. O Recife apareceria
achatado, sem o relevo de Casa Amarela, Dois Irmãos, Olinda.

**Terreno** é um conjunto de arquivos de elevação, cortados em pedaços por região e por
nível de zoom — a mesma lógica dos ladrilhos (*tiles*) de um mapa comum, só que em vez de
imagem, cada pedaço carrega uma malha 3D de alturas. O formato usado pelo Cesium chama-se
*quantized-mesh*. O Cesium baixa só os pedaços que a câmera está olhando, no detalhe que a
distância justifica.

### O que significa "servir terreno próprio"
"Servir" = hospedar e entregar os arquivos. Duas opções:

**(a) Cesium World Terrain** — terreno global pronto, da empresa Cesium. Funciona em cinco
minutos. Custa: precisa de conta e token, tem cota de uso gratuito, é dependência de
serviço externo, e a resolução é global (~30 m).

**(b) Terreno próprio** — pegar o MDT do PE3D (o chão nu do Recife, a 50 cm de resolução),
converter para o formato do Cesium e hospedar você mesmo. Mais trabalho. Resolução 60×
melhor. Zero dependência externa. E é uma linha de portfólio de verdade:
*"terreno do Recife derivado de LiDAR estadual, processado e servido por mim"*.

**Você escolheu a (b).**

### Por que a (b) deixou de ser opcional
Descoberta da auditoria: os footprints da base 3D **já vêm com o Z preenchido com a cota
do MDT do PE3D**. Ou seja, cada prédio já sabe em que altitude sua base está — segundo o PE3D.

Se o chão desenhado pelo Cesium vier de **outro** modelo (o global de 30 m), o chão vai
discordar da base do prédio. Em terreno inclinado, a diferença entre um modelo de 50 cm e
um de 30 m é facilmente de metros. Resultado visível: prédios flutuando no ar em alguns
lugares e enterrados até a janela em outros.

Usando o **mesmo MDT** para o terreno e para a base dos prédios, os dois concordam por
construção. Não é sorte, é consistência.

> **Analogia:** recortar uma pessoa de uma foto e colar em outra. Se a linha do horizonte
> das duas fotos não bater, a pessoa parece flutuando ou enterrada — mesmo que o recorte
> esteja perfeito.

---

## Parte 5 — Estatística: mediana e percentis

Enfileire as 523.547 alturas de prédio, da menor para a maior.

- **Mediana** — o valor do meio da fila. Metade dos prédios é mais baixa, metade mais alta.
- **Percentil 25 (p25)** — o valor na posição 25% da fila. 25% dos prédios são mais baixos.
- **p95** — 95% dos prédios são mais baixos que esse valor.
- **p99** — 99% são mais baixos. Só 1% passa dele.

> **Por que não usar a média?** A média é puxada pelos extremos. Um prédio de 132 m
> distorce a média de mil casas térreas. A mediana ignora extremos: ela só quer saber
> quem está no meio da fila. Para descrever "como é o prédio típico do Recife",
> mediana responde melhor.

Os números do Recife:

```
mediana   3,59 m
p75       5,54 m
p95       8,94 m
p99      19,04 m
máximo  132,06 m
```

**Como ler isso:** metade dos prédios do Recife tem menos de 3,6 m — ou seja, é casa
térrea. A cidade é majoritariamente horizontal. Mas do p99 (19 m) até o máximo (132 m)
existe um salto enorme: os últimos 1% dos prédios são de outro mundo.

**Consequência prática:** aqueles ~5.000 prédios do topo são os que definem a silhueta da
cidade e são visíveis de longe. Quando a gente configurar o nível de detalhe (mostrar
menos prédios quando a câmera está longe), são exatamente esses que têm que continuar
aparecendo. Os 3,59 m podem sumir de longe sem ninguém notar.

**Por que eu falei em "percentil 90" quando planejei calcular altura pelo LiDAR:**
dentro do contorno de um prédio, o ponto mais alto do laser pode ser a antena, a caixa
d'água ou o galho da árvore vizinha. Pegar o máximo daria uma cidade cheia de espinhos.
O percentil 90 ignora esses poucos pontos extremos e pega o telhado.
(Isso virou discussão acadêmica: a Prefeitura já entregou a altura pronta.)

---

## Parte 6 — Termos de dados e de mapa

### Footprint
A "pegada" do prédio: o contorno dele visto de cima, projetado no chão. Um polígono.
É a matéria-prima — um footprint + uma altura = um prédio 3D.

### Extrusão
Pegar esse polígono 2D e arrastá-lo para cima por N metros, fechando as laterais e o topo.
Como apertar um cortador de biscoito na massa: o contorno 2D vira um sólido.

### DSQFL
A chave cadastral da Prefeitura, com 14 dígitos, no formato `D.SSSS.QQQ.FF.LLLL`:

```
D    Distrito fiscal
SSSS Setor
QQQ  Quadra
FF   Face da quadra (qual lado do quarteirão)
LLLL Lote
```

Funciona como um "CPF do terreno". É por ela que a gente vai ligar a base 3D (que tem a
geometria e a altura) com as outras bases (que têm endereço e pavimentos). Esse tipo de
ligação entre tabelas por uma chave comum é um **join**.

### LOD — Level of Detail (nível de detalhe)
Nenhum computador desenha 523 mil prédios de uma vez. A solução é mostrar menos coisa
quando a câmera está longe: de cima, só os grandes; ao aproximar, todos. LOD é a regra
que decide o que aparece a cada distância.

### ODbL
`Open Database License`, a licença dos dados da Prefeitura — e também a do OpenStreetMap.
Permite usar, modificar e redistribuir de graça, exigindo duas coisas: **dar crédito à
fonte** e, **se você redistribuir os dados derivados**, mantê-los sob a mesma licença
(isso se chama *share-alike*). Publicar apenas a visualização/imagens não dispara a
segunda exigência.

### CKAN
O software de portal de dados abertos que a Prefeitura usa. O que importa: ele tem uma
API, então dá para baixar tudo por script em vez de clicar no site — e o pipeline
continua reproduzível.
