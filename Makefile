# Atalhos do Recife 3D.
#
# Nota para Windows: o `make` não vem instalado por padrão. Você pode usá-lo
# pelo Git Bash com make instalado, pelo WSL, ou via `choco install make`.
# Se não tiver make, cada alvo abaixo é UM comando só — dá para copiar e colar
# a linha direto no PowerShell.
#
# Usamos `docker compose` (v2, subcomando) e não `docker-compose` (v1, binário
# separado e descontinuado).

# .PHONY declara alvos que não produzem arquivo com aquele nome. Sem isso, se
# alguém criar uma pasta chamada "logs", o make acharia que o alvo já está
# pronto e não executaria nada.
.PHONY: help up down logs ps shell dbshell migrate makemigrations superuser restart build

# Alvo padrão (o primeiro do arquivo): rodar `make` sem argumento lista a ajuda,
# em vez de disparar algo destrutivo sem querer.
help:
	@echo "Alvos disponiveis:"
	@echo "  make up             - sobe db, web e nginx em background"
	@echo "  make down           - derruba os containers (mantem o volume do banco)"
	@echo "  make logs           - acompanha os logs dos tres servicos"
	@echo "  make ps             - status dos containers"
	@echo "  make shell          - bash dentro do container web"
	@echo "  make dbshell        - psql dentro do container db"
	@echo "  make migrate        - aplica as migrations"
	@echo "  make makemigrations - gera migrations a partir dos models"
	@echo "  make superuser      - cria usuario do /admin (interativo)"
	@echo "  make restart        - reinicia o servico web"
	@echo "  make build          - reconstroi a imagem do web"

up:
	docker compose up -d

# `down` sem -v de propósito: o volume pgdata sobrevive. Para zerar o banco de
# verdade (e reexecutar o db/init/01-extensions.sql) use `docker compose down -v`.
down:
	docker compose down

# -f segue o log; --tail=100 evita despejar o histórico inteiro na tela.
logs:
	docker compose logs -f --tail=100

ps:
	docker compose ps

shell:
	docker compose exec web bash

# As credenciais vêm do docker-compose.yml (usuário e banco "recife").
dbshell:
	docker compose exec db psql -U recife -d recife

migrate:
	docker compose exec web python manage.py migrate

makemigrations:
	docker compose exec web python manage.py makemigrations

# Interativo: pede usuário e senha no terminal.
superuser:
	docker compose exec web python manage.py createsuperuser

# Reinicia só o web. Útil quando você mexe em settings.py — o autoreload do
# runserver não recarrega mudança de configuração de forma confiável.
restart:
	docker compose restart web

build:
	docker compose build

# ---- Pipeline de dados -----------------------------------------------------
# Ver pipeline/README.md para o porquê de cada etapa.

dados:            ## Baixa as bases da Prefeitura (idempotente)
	python pipeline/ingestor.py --fase 1

importar:         ## GeoJSON -> tabelas de staging
	docker compose exec web bash /pipeline/02_importar.sh
	docker compose exec web bash /pipeline/03_importar_bairros.sh
	docker compose exec web bash /pipeline/05_importar_atributos.sh

transformar:      ## staging -> tabela do Django (+ endereco e pavimentos)
	docker compose exec -e PGPASSWORD=recife web psql -h db -U recife -d recife -f /pipeline/04_transformar.sql
	docker compose exec -e PGPASSWORD=recife web psql -h db -U recife -d recife -f /pipeline/06_enriquecer.sql
	docker compose exec -e PGPASSWORD=recife web psql -h db -U recife -d recife -f /pipeline/07_pavimentos.sql
	docker compose exec -e PGPASSWORD=recife web psql -h db -U recife -d recife -f /pipeline/14_bairros_view.sql

terreno:          ## Processa o MDT do PE3D (baixe antes; o alvo explica como)
	docker compose exec web bash /pipeline/08_terreno.sh

cotas:            ## Amostra o MDT sob cada footprint e desfaz a base plana
	docker compose exec web python /pipeline/09_cotas.py
	docker compose exec -e PGPASSWORD=recife web psql -h db -U recife -d recife -f /pipeline/10_aplicar_cotas.sql

iptu:             ## Baixa e importa o cadastro do IPTU (uso, ano, valores)
	python pipeline/ingestor.py --apelido iptu --apelido logradouros
	docker compose exec web bash /pipeline/12_importar_iptu.sh
	docker compose exec -e PGPASSWORD=recife web psql -h db -U recife -d recife -f /pipeline/13_iptu_view.sql

extrudir:         ## Footprint 2D -> solido 3D no PostGIS (insumo dos tiles)
	docker compose exec -e PGPASSWORD=recife web psql -h db -U recife -d recife -f /pipeline/15_extrudir.sql

tiles: extrudir   ## Gera os 3D Tiles das edificacoes
	docker compose --profile ferramentas run --rm pg2b3dm bash /pipeline/16_tiles_3d.sh

tiles-terreno:    ## Gera os ladrilhos de relevo para o Cesium
	docker compose --profile ferramentas run --rm ctb bash /pipeline/11_tiles_terreno.sh

relevo: terreno cotas tiles-terreno   ## MDT -> cotas corrigidas -> relevo na tela
	@echo "Relevo pronto. Recarregue a aplicacao."

pipeline: dados importar transformar   ## Roda o pipeline inteiro
	@echo "Pipeline concluido. Para o relevo (opcional): make relevo"

.PHONY: dados importar transformar terreno cotas extrudir tiles tiles-terreno relevo iptu pipeline
