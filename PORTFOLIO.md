# O que torna este projeto interessante para quem vê de fora

Nota de método: o que chama atenção não é a stack — é a **descoberta**. "Fiz uma cidade
3D com Cesium" some no feed; "descobri que 55% das construções do Recife não estão no
cadastro municipal" faz parar o scroll.

Tudo abaixo já está no banco. Não precisa de tecnologia nova.

---

## Os números que já temos

```
523.545  edificações mapeadas
 52,6    km² de área construída
  0,34   km³ de volume construído
 61,8%   das construções têm menos de 4 m (a cidade é térrea)
    124  prédios acima de 100 m
```

---

## As histórias, por força

### 1. A cidade que o cadastro não vê ★★★

**55% das construções do Recife não têm lote cadastrado.** Não é falha de importação:
o campo do lote vem zerado na origem, verificado em 100% dos casos.

O LiDAR enxerga todo telhado. O cadastro cobre só a propriedade formalmente parcelada.
A diferença entre os dois é a cidade informal — e ela é maioria.

Onde estão:

```
Cohab - Ibura de Cima  19.776      Nova Descoberta   7.765
Ibura                  15.300      Torrões           7.135
Várzea                  8.712      Dois Unidos       6.242
```

Por que funciona: é uma medição, não uma opinião. E o mapa mostra a desigualdade urbana
sem precisar de legenda.

### 2. Quanto mais alto o bairro, mais formal ★★★

Cruzando verticalização com cadastro, nos bairros com mais de 2.000 construções:

```
                  informalidade   altura média
10 mais verticais      23,5%          7,0 m
10 mais horizontais    80,5%          3,8 m
```

**A informalidade é 3,4× maior nos bairros horizontais.** Um gráfico de dispersão com
cada bairro como um ponto conta essa história sozinho.

### 3. São José: patrimônio ou informalidade? ★★

```
São José    67% sem cadastro    prédio mais alto: 132 m (o maior do Recife)
Pina        52% sem cadastro
Torre       36% sem cadastro
Boa Viagem  13,6% sem cadastro
```

São José tem o prédio mais alto da cidade **e** dois terços das construções fora do
cadastro. Bairro histórico, ocupação antiga, cadastro incompleto — vale investigar antes
de publicar, mas é uma pergunta boa.

### 4. Duas fontes independentes que se validam ★★★

O achado mais sólido tecnicamente. Comparando o **cadastro de pavimentos** (contagem
administrativa) com a **altura medida por LiDAR** (medição física) — duas fontes que não
se conhecem:

```
pavimentos    altura medida    m/pavimento
     1            3,6 m           3,62
     5           14,8 m           2,96
    10           31,2 m           3,12
    15           47,0 m           3,13
    17           51,5 m           3,03
```

Pé-direito de ~3,1 m consistente de 1 a 17 andares. **Cada fonte comprova a outra.**

É o tipo de análise que engenheiro de dados sênior reconhece na hora: você não confiou
no dado, você o validou contra outra fonte.

### 5. A pegadinha que quase custou o projeto ★★★

O melhor post técnico do conjunto. A base publica campos chamados `MDT`, `MDS` e `MDE`.
Pela literatura, MDS seria a cota da superfície. **Não é.** Verificado em 523.544 de
523.547 feições:

```
MDE − MDT = MDS
```

O campo "MDS" é a **altura do prédio**, não um modelo de superfície.

Se você confiasse na convenção, a cidade inteira ficaria mais alta — de um jeito
*plausível*, sem erro no console, sem nada quebrar. Só errado.

**Gancho:** "auditei 523 mil registros antes de escrever uma linha de código, e foi isso
que salvou o projeto."

E tem a sequência: o dicionário de dados publicado dizia que o campo de pavimento era
texto livre. É inteiro. Confiar na documentação em vez do dado teria produzido uma
contagem errada.

### 6. A terraplanagem virtual ★★

A base municipal traz **uma cota por edificação** — o raster foi colapsado num número.
Em encosta isso enterra o prédio de um lado e o faz flutuar do outro.

Medido contra o LiDAR estadual, nas 523.545:

```
deslocamento médio                    0,36 m
deslocamento máximo                  16,56 m
prédios que se moveram mais de 1 m   36.229
edificações em encosta (>10%)       122.298
```

Declividade média dentro de um único lote:

```
Nova Descoberta        25,4%
Alto Santa Terezinha   25,2%
Morro da Conceição     23,7%
```

---

## Funções que rendem, em ordem de esforço

### Fáceis, alto retorno

**Busca por endereço** — 206.896 prédios têm endereço completo. Um campo de busca que
voa até o prédio. Transforma "demo bonita" em "ferramenta que se usa".

**Link direto para um prédio** (`?id=123`) — permite compartilhar uma vista específica.
É o que faz alguém repostar.

**Colorir por informalidade** — vermelho/azul por cadastro presente ou ausente. A
história nº 1 vira imagem sem escrever nada.

**Painel de estatísticas do bairro** — ao clicar, mostrar número de prédios, altura
média, área construída. Barato e faz parecer completo.

### Médias, muito impacto

**Ranking dos mais altos** — lista clicável dos 124 prédios acima de 100 m. As pessoas
adoram superlativo, e o Recife tem prédio de 132 m.

**Perfil de elevação de uma rua** — desenhar o corte transversal. Mostra a silhueta
construída e é visualmente distinto de qualquer mapa comum.

**Densidade construída por bairro** — `área construída ÷ área do bairro`. Cruza com
renda ou população e vira material de urbanismo.

**Comparador de bairros** — dois lado a lado, com os histogramas de altura.

### Onde a LLM local encaixa de verdade

O zoneamento já vem estruturado — `VLCOEFMIN`, `VLCOEFBAS`, `VLCOEFMAX` por zona, com
geometria. **Para isso, LLM seria solução procurando problema:** um `ST_Intersects`
resolve com exatidão.

O que os dados abertos **não** trazem são as **regras em texto**: altura máxima por zona,
recuos, taxa de ocupação. Isso está na Lei do Plano Diretor e na LUOS, em PDF jurídico.

Aí a LLM tem papel real: extrair regras estruturadas de texto legal.

E o resultado seria a análise mais forte possível aqui: **cruzar o que foi construído
(LiDAR) com o que a lei permite (texto extraído)** e mostrar quais prédios excedem o
gabarito. A altura real de 523 mil edificações já está no banco; falta o limite legal.

> ⚠ LLM erra em texto jurídico, e aqui o erro acusa alguém indevidamente. O desenho
> precisa de **citação obrigatória do artigo** em cada regra extraída e da interface
> mostrando o trecho da lei. Sugestão, nunca veredito.

---

## Como apresentar

**Não abra pela stack.** "Django, PostGIS, Cesium" é o *como*, e ninguém para o scroll
por causa do como.

Abra pelo número: *"55% das construções do Recife não existem no cadastro municipal.
Descobri isso cruzando LiDAR com o cadastro da Prefeitura."*

A stack entra depois, como resposta a "como você fez".

**O que diferencia este projeto** de outras cidades 3D:

1. Dado público brasileiro, não amostra de tutorial americano
2. Auditoria que achou erro na documentação oficial
3. Validação cruzada entre fontes independentes
4. Pipeline reproduzível — quem clonar roda `make pipeline` e chega no mesmo lugar
5. Honestidade sobre os limites: a interface diz quando o dado não existe, em vez de
   mostrar campo vazio

O item 5 é subestimado. Quase todo projeto de portfólio esconde as falhas do dado. Expor
o que **não** dá para saber é sinal de maturidade — e quem contrata percebe.

---

## O ângulo técnico: pipeline e otimização

Fala com um público diferente das histórias acima — não com urbanistas, mas com **quem
contrata engenheiro de dados**. E tem uma vantagem rara: quase todo post sobre 3D Tiles
explica o *conceito*. Você teria o **número medido**, no mesmo dado, na mesma máquina.

### O que já está medido

**Servir sob demanda do PostGIS** (`/api/geojson/`, mesma área, limites diferentes):

```
 1.000 prédios    0,9 MB    0,58 s
 5.000 prédios    3,4 MB    1,26 s
20.000 prédios    9,2 MB    4,23 s
```

20× mais prédios custam **7× mais tempo e 10× mais banda** — e isso é só o servidor. O
tempo de montar as entidades no navegador cresce pior, porque cada prédio vira um objeto
JavaScript com geometria própria.

O painel já separa os dois tempos (busca × desenho) ao vivo. **O gargalo não é o banco.**
O PostGIS entrega 20 mil polígonos em 4 s; o cliente é que não dá conta de virar cada um
numa entidade.

**Terreno, quando foi processado:**

```
48 folhas ZIP        1,1 GB baixados
mosaico              1,5 GB (raster de 1 m)
ladrilhos            5,9 MB em 2.305 arquivos   ← 254× menor
```

1,5 GB viram 5,9 MB de malha comprimida. É a diferença entre streaming e download
impossível.

### O que falta para o post existir

Os 3D Tiles das edificações **ainda não foram gerados**. Hoje existe só a metade "sem".
Para ter a comparação honesta é preciso: extrudar no PostGIS (SFCGAL), rodar o `pg2b3dm`,
e medir a mesma cena nos dois modos.

O painel já tem o seletor de fonte preparado, com a opção "3D Tiles" desabilitada.

### Por que a história é boa

O arco é o que convence, não o número final:

1. **Comecei simples** — consulta sob demanda, GeoJSON, entidades no cliente
2. **Bati no limite** — e medi onde ele estava, em vez de supor
3. **Descobri que o gargalo não era onde eu imaginava** — o banco aguenta, o cliente não
4. **Migrei para tiles** — pré-computar em vez de calcular na hora
5. **Medi de novo** — mesma cena, mesmo dado, mesma máquina

Esse arco mostra **método**, não ferramenta. É o mesmo raciocínio que leva alguém a
ClickHouse quando o Postgres não escala — e quem já passou por isso reconhece na hora.

### Outras otimizações que já renderam número

**Import**: `COPY` em vez de `INSERT`, índices criados **depois** da carga, staging
`UNLOGGED` (sem WAL, porque é descartável). 523.547 feições em **30 s**; a transformação
com join espacial em **19 s**.

**GeoJSON montado no PostGIS**, não no Python. `ST_AsGeoJSON` + `jsonb_agg` devolvem a
string pronta e a view só repassa — o Python nunca toca nas coordenadas. Para milhares de
polígonos, evita transformar cada um em objeto e serializar de volta.

**`/vsizip/`**: o GDAL lê o GeoJSON de dentro do ZIP em streaming. 605 MB descompactados
nunca tocam o disco.

**Nomes curtos no payload** (`h`, `z` em vez de `altura_m`, `cota_terreno`): parece
detalhe, mas o nome se repete uma vez por feição — em 20 mil prédios, muda o tamanho da
resposta.

**A geometria não entra na resposta de atributos** (`defer('geom')`). Quando o usuário
clica, o desenho já está na tela; repetir os polígonos seria banda pura desperdiçada.

### Um post que quase ninguém escreve

**"HTTP 200 não significa que deu certo."**

Duas vezes neste projeto um servidor devolveu `index.html` no lugar do arquivo pedido,
com status 200. O Cesium recebeu HTML onde esperava JSON e falhou em silêncio — o globo
simplesmente ficava liso.

Achei comparando **tamanhos de resposta**: o mesmo `layer.json` retornava 1.407 bytes por
um caminho e 699 por outro. Rota curinga que serve `index.html` transforma qualquer
caminho desconhecido em sucesso aparente.

É curto, é específico, e todo mundo que trabalha com SPA já perdeu tempo com isso sem
saber nomear.
