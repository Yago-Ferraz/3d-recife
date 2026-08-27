# Recife 3D — Plataforma de Cidade 3D Clicável

Documento vivo de arquitetura. Atualizado em 2026-08-26, **depois da auditoria dos dados**
(que mudou bastante o plano original).

Documentos irmãos:
- `GLOSSARIO.md` — todo termo técnico explicado do zero. Consulte quando esbarrar num.
- `dados/AUDITORIA.md` — o que existe nas bases da Prefeitura, campo a campo.

---

## 0. Como este projeto funciona

Projeto de **portfólio e aprendizado**, preparando para aplicação real em larga escala.
Isso define o método:

- Toda escolha técnica vem com o porquê.
- Nenhum termo técnico entra sem estar no `GLOSSARIO.md`.
- **⚠️ Armadilha** marca os erros clássicos da área — o objetivo é você não cair neles.
- Pipeline numerado e idempotente: apagar o banco, rodar `make all`, chegar no mesmo lugar.
  Se um passo só funciona clicando no QGIS, ele não existe.

---

## 1. Decisões fechadas

| # | Decisão | Valor |
|---|---|---|
| 1 | Escopo | Recife inteiro (fases 0–2 depuradas em **1 bairro**) |
| 2 | Backend | Django + GeoDjango + PostGIS, em Docker |
| 3 | Render | CesiumJS + 3D Tiles |
| 4 | Fonte principal | **"Edificações 3D" da Prefeitura** — 523.547 prédios com altura pronta |
| 5 | PE3D (LiDAR) | Baixar **só o MDT**, para o terreno. Não recalcular altura |
| 6 | Terreno | **Próprio**, derivado do MDT do PE3D |
| 7 | Fidelidade | **Caixa extrudada agora**, empilhamento por pavimento depois |
| 8 | Propósito | Portfólio / aprendizado / preparo para larga escala |

### O que a auditoria mudou em relação ao plano original

| Plano original | Depois da auditoria |
|---|---|
| OSM como fonte principal de footprints | **Base da Prefeitura** — mais completa, com chave cadastral. OSM sai do caminho crítico |
| Fase dedicada a calcular altura via LiDAR | **Já vem pronta** no campo `MDS`. Fase eliminada |
| Terreno próprio = "melhor história de portfólio" | Terreno próprio = **requisito técnico** (bases dos prédios em cota do PE3D) |
| Conflation OSM × Prefeitura como etapa central | Adiada, talvez desnecessária na v1 |

Resultado: o caminho até "cidade na tela" ficou **bem mais curto** e o dado ficou **melhor**.

---

## 2. O encadeamento do projeto

```
  footprint 2D  +  altura (campo MDS)  =  caixa 3D
       │                                     │
       │                              extrusão no PostGIS
       │                                     ▼
       │                          malha 3D → glTF → 3D Tiles
       │                                     │
  MDT do PE3D ──► terreno próprio ───────────┤
  (mesmo chão dos prédios: eles casam)       ▼
                                          CesiumJS
                                             │
                                    clique → id → API Django
```

Duas regras que governam a performance de tudo:

> **Regra 1 — o tile carrega o mínimo.** Dentro do arquivo 3D vai só o `id` e o essencial
> para colorir. O resto vem por HTTP quando o usuário clica. Tile leve = mapa fluido.

> **Regra 2 — estilo é cliente, atributo é servidor.** Colorir por altura acontece no
> navegador, instantâneo. Buscar o endereço acontece no Django, sob demanda, de um prédio só.

---

## 3. Stack

| Camada | Escolha | Por quê |
|---|---|---|
| Banco | PostgreSQL 16 + PostGIS + **SFCGAL** | Guarda os dados e faz a extrusão 3D. SFCGAL é a extensão que traz as funções 3D |
| App/API | Django 5 + GeoDjango + DRF | ORM espacial, migrations versionadas, e o **Django Admin de graça** como inspetor de dados |
| Geração dos tiles 3D | [pg2b3dm](https://github.com/Geodan/pg2b3dm) | Lê geometria 3D do PostGIS e escreve um conjunto 3D Tiles completo. Suporta 3D Tiles 1.1 |
| Terreno | GDAL + gerador de *quantized-mesh* | Converte o MDT do PE3D no formato de terreno do Cesium |
| Render | CesiumJS (Apache 2.0) | Globo 3D, streaming de 3D Tiles, clique em feição |
| Frontend | **Vite + TypeScript + React** | Empacotador rápido; TS porque os tipos são a documentação real do Cesium; React pelo valor de portfólio |
| Entrega dos arquivos | nginx | 3D Tiles e terreno são arquivos estáticos. Não precisa de servidor especial |
| Orquestração | Docker Compose + Makefile | Reproduzível |

### React + Cesium — o padrão obrigatório

**O viewer do Cesium não é estado do React.** Ele é criado uma única vez, guardado num
`useRef`, dentro de um `useEffect` com dependências vazias.

```
React governa   →  painel lateral, filtros, legenda, busca, rotas
Cesium governa  →  canvas, câmera, primitivas, loop de renderização
Fronteira       →  evento do Cesium dispara setState;
                   React manda para o Cesium por método imperativo no ref
```

Quando o React precisa afetar a cena (recolorir por filtro, voar até um prédio), é um
`useEffect` chamando método no ref — **nunca** recriando o viewer.

**Sem Resium.** A biblioteca embrulha o Cesium em componentes declarativos, mas esconde
a API que o projeto existe para ensinar, e dobra as camadas na hora de depurar.

> **⚠️ Armadilha — Cesium dentro de empacotador**
> O Cesium não é só JavaScript: ele carrega em runtime uma pasta de assets (Workers,
> texturas, ícones dos widgets). Empacotar sem tratar isso gera um build que sobe e
> **quebra só em runtime**, procurando arquivo que não foi copiado. Solução:
> `vite-plugin-cesium`, que copia os assets e define o `CESIUM_BASE_URL`.
> É o erro nº 1 de quem coloca Cesium num bundler.

O React entra na **Fase 2**. A Fase 0 usa um `index.html` único com CDN, de propósito:
é teste de fumaça do ambiente, sem camada de build para atrapalhar o diagnóstico.

Serviços do Compose: `db` · `web` (Django) · `nginx` · `tiler` (pg2b3dm, roda sob demanda).

> **⚠️ Armadilha — GeoDjango em Docker**
> GeoDjango não é Python puro: carrega GDAL, GEOS e PROJ como bibliotecas do sistema.
> Numa imagem `python:slim` isso quebra com `Could not find the GDAL library`.
> Instalar `gdal-bin libgdal-dev binutils libproj-dev` e **fixar as versões** — GDAL
> quebra API entre versões menores.

> **⚠️ Armadilha — tutorial desatualizado de 3D Tiles**
> Muito material ensina o formato `b3dm`. Ele foi **depreciado** na versão 1.1 do padrão,
> em favor de glTF direto. O nome da ferramenta (`pg2b3dm`) é herança histórica — ela já
> gera 1.1. Aprenda no 1.1, saiba reconhecer o 1.0 quando aparecer.

---

## 4. Dados

### 4.1 Fonte principal — Prefeitura do Recife

[Portal de Dados Abertos](https://dados.recife.pe.gov.br/dataset/area-urbana),
dataset "Área urbana", licença **ODbL**. Detalhes completos em `dados/AUDITORIA.md`.

| Camada | Tamanho | Papel |
|---|---|---|
| **Edificações 3D** | 97 MB zip / 605 MB | Base principal: contorno + cota do chão + **altura** |
| Edificações - Pavimentos | 172 MB | Um registro por andar → contagem de andares, e os recuos (fase futura) |
| Edificações - Lotes | 84 MB | Endereço |
| Bairros | 2,2 MB | Recorte de desenvolvimento |

Chave que liga tudo: **`DSQFL`** (14 dígitos, `Distrito.Setor.Quadra.Face.Lote`).

**`altura_m` = campo `MDS`.** Ver `dados/AUDITORIA.md` para entender por que esse campo
não significa o que o nome sugere — é a pegadinha central desta base.

### 4.2 PE3D — só o MDT

[Portal PE3D](https://pe3d.pe.gov.br/mapa.php). Baixar apenas o **MDT** (chão nu),
recortado no município. Uso exclusivo: gerar o terreno do Cesium.

> **⚠️ Armadilha — referencial altimétrico**
> As cotas do PE3D são **ortométricas** (referidas ao geoide). O Cesium espera
> **elipsoidais**. A diferença é a *ondulação geoidal*, que precisa sair do **MAPGEO do
> IBGE** — não chutar. Aplicar a mesma correção ao terreno **e** aos prédios, senão eles
> descolam. Resolver antes de gerar a cidade inteira.

### 4.3 OpenStreetMap — fora do caminho crítico

Não é mais necessário para geometria nem altura. Fica como possibilidade futura para
atributos que a Prefeitura não tem (nome do estabelecimento, uso, tipo de comércio).

### 4.4 Modelo (tabela `buildings`)

```
id              bigserial PK
objectid        bigint      -- id de origem na base da PCR
dsqfl           char(14)    -- chave cadastral, indexada (join com as outras camadas)
cedifnum        int         -- número da edificação dentro do lote
altura_m        numeric(6,2)  -- campo MDS da origem
cota_terreno    numeric(8,3)  -- campo MDT
cota_topo       numeric(8,3)  -- campo MDE
area_m2         numeric
endereco        text        -- via join, fase 3
bairro          text        -- via join espacial
pavimentos      int         -- via contagem em Edificações-Pavimentos, fase 3
fonte           text
geom            geometry(MultiPolygonZ, 4326)       -- como veio
geom_utm        geometry(MultiPolygonZ, 31985)      -- métrico, para cálculo
geom_3d         geometry(PolyhedralSurfaceZ, 4978)  -- extrudado, para o pg2b3dm
```

Três geometrias na mesma linha é **redundância deliberada**: cada consumidor quer um
sistema de coordenadas diferente, e reprojetar em tempo de consulta sobre 523 mil linhas
é caro. Índice espacial em cada uma.

---

## 5. Pipeline

```
pipeline/
  00_extensions.sql    postgis + postgis_sfcgal
  01_baixar.sh         CKAN API -> geojson (curl -L; o servidor redireciona!)
  02_import.sh         ogr2ogr streaming -> staging_edif3d
  03_clean.sql         validar geometria, filtrar altura <= 0, recortar bairro
  04_buildings.sql     staging -> tabela buildings
  05_extrude.sql       CG_Extrude -> geom_3d
  06_tiles.sh          pg2b3dm -> /tiles/recife/
  07_terreno.sh        MDT do PE3D -> terreno quantized-mesh
```

`make all` roda do zero. Cada script idempotente. Nada entra em `buildings` sem passar
por script versionado.

> **⚠️ Armadilha — 605 MB de GeoJSON**
> Nunca `json.load()` nesse arquivo: ele vira ~3 GB de RAM. Importar com `ogr2ogr`,
> que lê em streaming. E o download do CKAN **exige `curl -L`** — sem isso você baixa
> uma página HTML de redirecionamento achando que é o dado.

---

## 6. O papel do Django

O Django **não serve os tiles** — isso é arquivo estático, quem entrega é o nginx.
Ele é responsável por:

1. **Modelo e migrations** — schema versionado.
2. **API do clique** — `GET /api/buildings/<id>/`. Precisa ser rápido: busca por chave
   primária, **sem geometria no retorno** (o desenho já está na tela, não repita).
3. **Consultas espaciais** — filtro por bairro, por altura, por área desenhada.
4. **Django Admin** — inspecionar e corrigir dados no navegador, sem escrever tela.
   Subestimado: é seu painel de auditoria de graça.
5. **Comandos de pipeline** — cada script vira um `manage.py <comando>`, ganhando log,
   argumentos e testes.

> **⚠️ Armadilha — o ORM e a geometria**
> `Building.objects.all()` traz a geometria de todo mundo e derruba a API.
> Use `.defer('geom','geom_utm','geom_3d')` por padrão nos serializers.
> E lembre: consulta espacial só usa índice se a coluna e o parâmetro estiverem no
> **mesmo sistema de coordenadas** — reprojeção implícita mata o índice.

---

## 7. Extrusão e geração dos tiles

```sql
-- 05_extrude.sql (essência)
UPDATE buildings
SET geom_3d = ST_Transform(
      CG_Extrude(ST_Force3D(geom_utm), 0, 0, altura_m),
      4978)
WHERE altura_m > 0;
```

`CG_Extrude` é a função do SFCGAL que arrasta o polígono para cima. `4978` é o sistema
cartesiano com origem no centro da Terra — é onde os 3D Tiles vivem, porque o Cesium
desenha um globo, não um plano.

```bash
pg2b3dm -h db -U postgres -d recife \
        -c geom_3d -t buildings \
        -a id,altura_m \
        --use_implicit_tiling true \
        -o /tiles/recife
```

`-a` são os atributos que vão **dentro** do arquivo — lista curta, é peso que o usuário
baixa. `id` para o clique, `altura_m` para colorir sem ir ao servidor.

---

## 8. Cesium e o clique

```js
const viewer = new Cesium.Viewer('map', {
  terrainProvider: await Cesium.CesiumTerrainProvider.fromUrl('/terreno/'),
});

const tileset = await Cesium.Cesium3DTileset.fromUrl('/tiles/recife/tileset.json');
viewer.scene.primitives.add(tileset);

tileset.style = new Cesium.Cesium3DTileStyle({
  color: { conditions: [
    ['${altura_m} > 80', 'color("#d62828")'],
    ['${altura_m} > 30', 'color("#f77f00")'],
    ['true',             'color("#8ecae6")'],
  ]},
});

const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
handler.setInputAction(async (mov) => {
  const feicao = viewer.scene.pick(mov.position);
  if (!(feicao instanceof Cesium.Cesium3DTileFeature)) return;
  destacar(feicao);
  const dados = await fetch(`/api/buildings/${feicao.getProperty('id')}/`).then(r => r.json());
  renderPainel(dados);
}, Cesium.ScreenSpaceEventType.LEFT_CLICK);
```

---

## 9. Roadmap

Cada fase entrega algo que funciona **e** ensina um conceito.

| Fase | Entrega | O que você aprende |
|---|---|---|
| **0** | Compose no ar: PostGIS+SFCGAL, Django respondendo, Cesium com o globo sobre o Recife | Ambiente geo reproduzível |
| **1** | Base da PCR importada, `buildings` populada num bairro, Django Admin listando | Import em streaming, sistemas de coordenadas, validade de geometria |
| **2** | Extrusão → pg2b3dm → **bairro em 3D na tela** | Extrusão, anatomia de um tileset, glTF |
| **3** | Clique → painel; join do endereço e dos pavimentos por `DSQFL` | Metadados dentro do tile, clique em feição, API espacial |
| **4** | Terreno próprio do MDT do PE3D | Rasters, referencial altimétrico, terreno em ladrilhos |
| **5** | Escala: Recife inteiro, 523 mil prédios, LOD calibrado | Performance real, nível de detalhe |
| **6** | Empilhamento por pavimento (recuos) | Modelagem 3D a partir de dado cadastral |
| **7** | Uma análise (sombra, densidade, gabarito, alagamento) | Transformar visualização em ferramenta |

**Marco crítico: Fase 2.** Até ali é encanamento; ali a cidade aparece.

---

## 10. Hospedagem gratuita

- **3D Tiles e terreno**: arquivos estáticos → Cloudflare R2 + Pages (sem custo de saída).
- **Django**: Fly.io ou Render, plano gratuito.
- **PostGIS**: Neon ou Supabase. Como os tiles são pré-gerados, o banco dormir só atrasa
  o painel de atributos, não o mapa — a arquitetura já é resiliente a isso de graça.
- **Processamento pesado**: sua máquina. Nunca precisa estar online.

---

## 11. Riscos

| Risco | Mitigação |
|---|---|
| Ondulação geoidal errada → cidade deslocada verticalmente | Medir com o MAPGEO do IBGE na Fase 4. Validar visualmente em ponto conhecido |
| 523 mil prédios pesando no navegador | Fase 5 dedicada. Implicit tiling + LOD calibrado |
| Endereço/pavimentos não casarem por `DSQFL` | Testar o join na Fase 3, num bairro. Ver pendências em `dados/AUDITORIA.md` |
| Curva do Cesium | Fases 0–2 num bairro só, ciclo curto |

---

## 12. Pendências de investigação

Ver a lista completa em `dados/AUDITORIA.md`. As que bloqueiam fases:

- [ ] `Edificações - Pavimentos` casa por `DSQFL` **+ `CEDIFNUM`** ou só por `DSQFL`?
      (bloqueia a Fase 3)
- [ ] Ondulação geoidal no Recife pelo MAPGEO (bloqueia a Fase 4)
- [ ] O `DSQFL` com 551 edificações — lixo, área pública, ou ocupação mapeada em bloco?
- [ ] Existe campo de **uso** (residencial/comercial) em alguma camada? Não achamos ainda
