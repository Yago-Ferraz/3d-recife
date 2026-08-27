# Recife 3D

Plataforma de cidade 3D do Recife: um banco espacial com as edificações da
cidade (footprint + altura vinda do MDS) servido por Django/GeoDjango e
visualizado em um globo CesiumJS no navegador.

Estado atual: **Fase 0 — infraestrutura**. O ambiente sobe inteiro, o banco tem
PostGIS + SFCGAL, o Django tem o modelo `Edificacao` migrado e o frontend Cesium
abre com a câmera sobre o Recife. Ainda **não há dado importado** — importação,
extrusão 3D e API de negócio são as fases seguintes.

## Stack

| Peça | O quê | Versão nesta máquina |
|---|---|---|
| `db` | PostgreSQL + PostGIS + SFCGAL | PG 16 · PostGIS 3.4.3 · SFCGAL 1.3.8 |
| `web` | Django + GeoDjango | Django 5.1.15 · GDAL 3.6.2 · GEOS 3.11.1 |
| `nginx` | frontend estático + proxy reverso | nginx 1.27-alpine |
| frontend | CesiumJS via CDN unpkg | Cesium 1.119 |

## Como subir

Pré-requisito: Docker Desktop com Compose v2.

```bash
docker compose up -d
docker compose exec web python manage.py migrate
```

Ou, com `make` disponível:

```bash
make up
make migrate
make superuser   # cria o login do /admin
```

Na primeira subida o Docker baixa as imagens e executa `db/init/01-extensions.sql`,
que cria as extensões espaciais. Esse script roda **uma única vez**, na criação do
volume. Para reexecutá-lo é preciso destruir o volume: `docker compose down -v`.

## URLs

> **Atenção — porta.** O projeto foi desenhado para a porta **8080**, mas nesta
> máquina ela já está ocupada pelo serviço `MTAgentService` (agente do MiniTool
> ShadowMaker). Por isso existe um `docker-compose.override.yml` que publica o
> nginx em **8081**. Liberando a 8080, basta apagar esse arquivo — as instruções
> completas estão comentadas dentro dele.

| URL | O que é |
|---|---|
| http://localhost:8081/ | Frontend Cesium (globo + painel de diagnóstico) |
| http://localhost:8081/admin/ | Admin do Django (inspeção do dado importado) |
| http://localhost:8081/tiles/ | 3D Tiles (vazio até a Fase 4) |
| `localhost:5432` | Postgres direto, para QGIS/DBeaver — usuário/senha/banco: `recife` |

db/init/        SQL executado na criação do banco (extensões espaciais)
web/            projeto Django "config" + app "edificacoes"
nginx/          configuração do proxy reverso
frontend/       index.html do Cesium (servido estático pelo nginx)
tiles/          saída dos 3D Tiles (fases futuras)
dados/          arquivos brutos baixados da Prefeitura (fase 1)
```

Detalhe chato mas necessário: existe uma pasta `frontend/tiles/` vazia. Ela é o
ponto de montagem de `./tiles` — sem ela, o nginx não sobe, porque o Docker não
consegue criar o diretório dentro de um mount somente-leitura.

## Comandos do dia a dia

```bash
make ps         # status dos containers
make logs       # logs dos três serviços
make shell      # bash no container web
make dbshell    # psql no container db
make restart    # reinicia o web (necessário após mexer em settings.py)
make down       # derruba tudo, preservando o banco
```

Sem `make`, cada alvo é um comando único — abra o `Makefile` e copie a linha.

## Leia também

- [ARQUITETURA.md](ARQUITETURA.md) — as decisões de desenho e o porquê de cada peça.
- [GLOSSARIO.md](GLOSSARIO.md) — DSQFL, MDS, MDT, SRID, 3D Tiles e os demais termos.
- [dados/AUDITORIA.md](dados/AUDITORIA.md) — o que existe na base de origem da Prefeitura.
