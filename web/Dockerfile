# Imagem base do serviço "web" (Django + GeoDjango).
#
# Por que python:3.12-slim-bookworm?
#   - "slim" = Debian enxuto, sem o toolchain completo. Imagem menor e mais rápida de subir.
#   - "bookworm" = Debian 12. Importa porque é ela que define QUAIS versões de GDAL/GEOS/PROJ
#     o apt vai instalar (Debian 12 traz GDAL 3.6), e o GeoDjango carrega essas libs em runtime.
FROM python:3.12-slim-bookworm

# PYTHONDONTWRITEBYTECODE: não gera .pyc dentro do container (o código vem por bind mount,
#   arquivos .pyc órfãos no host só atrapalham).
# PYTHONUNBUFFERED: faz o print/log do Django aparecer na hora em `docker compose logs`,
#   sem ficar preso no buffer de stdout.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Bibliotecas GEOESPACIAIS nativas.
#
# O GeoDjango NÃO é Python puro: ele abre GDAL, GEOS e PROJ via ctypes (carregamento
# dinâmico de .so). Sem estes pacotes o Django nem inicia — falha logo no import
# de django.contrib.gis com "Could not find the GDAL library".
#
#   gdal-bin      utilitários de linha de comando (ogr2ogr, ogrinfo) — usados na fase de import
#   libgdal-dev   traz o libgdal.so + headers; é o que o ctypes precisa achar
#   binutils      fornece o `ldconfig`, que o GeoDjango usa para LOCALIZAR os .so
#   libproj-dev   reprojeção de coordenadas (ex.: SIRGAS 2000 UTM 25S -> WGS84)
#   libgeos-dev   operações geométricas 2D (interseção, buffer, validade)
#
# rm -rf /var/lib/apt/lists/* apaga o índice de pacotes no MESMO layer do install:
# se fosse um RUN separado, o índice ficaria gravado na camada anterior e a imagem
# não emagreceria em nada.
RUN apt-get update && apt-get install -y --no-install-recommends \
        gdal-bin \
        postgresql-client \
        unzip \
        p7zip-full \
        libgdal-dev \
        binutils \
        libproj-dev \
        libgeos-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copiamos requirements.txt SOZINHO antes do resto do código de propósito.
# O Docker cacheia por layer: enquanto esse arquivo não mudar, o pip install
# inteiro é reaproveitado do cache, mesmo que você edite models.py 50 vezes.
COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r /app/requirements.txt

# Agora sim o código. Em desenvolvimento o docker-compose sobrepõe /app com um
# bind mount (./web:/app), então este COPY serve para a imagem funcionar sozinha
# (ex.: rodar sem compose, ou em produção).
COPY . /app

EXPOSE 8000

# Default apenas informativo — o docker-compose sobrescreve com runserver.
CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]
