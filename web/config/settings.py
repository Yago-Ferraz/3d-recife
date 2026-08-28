"""
Configuração do projeto Recife 3D — Fase 0.

Regra geral deste arquivo: TUDO que muda entre máquinas (senha, host do banco,
debug) vem de variável de ambiente, com um default que só serve para
desenvolvimento local. Assim o mesmo código roda no seu Docker e, mais tarde,
em um servidor de verdade, sem editar arquivo.
"""

import os
from pathlib import Path

# BASE_DIR = /app dentro do container (a pasta que contém o manage.py).
BASE_DIR = Path(__file__).resolve().parent.parent


# ---------------------------------------------------------------------------
# Segurança / modo de execução
# ---------------------------------------------------------------------------

# O default aqui é PROPOSITALMENTE marcado como inseguro: se um dia isso subir
# em produção sem a variável setada, o próprio valor denuncia o erro.
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "dev-inseguro-trocar-em-producao")

# Variável de ambiente é sempre string. "1" liga, qualquer outra coisa desliga.
DEBUG = os.environ.get("DJANGO_DEBUG", "1") == "1"

# "*" só é aceitável porque estamos em dev e atrás do nginx local. O Django
# valida o header Host contra esta lista para evitar Host header poisoning;
# em produção isto vira a lista real de domínios.
ALLOWED_HOSTS = ["*"]


# ---------------------------------------------------------------------------
# Aplicações
# ---------------------------------------------------------------------------

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",

    # django.contrib.gis é o GeoDjango. Ele adiciona:
    #   - os campos geométricos (PointField, MultiPolygonField, ...)
    #   - o backend de banco postgis
    #   - o widget de mapa no admin
    # Sem ele, "geom = models.MultiPolygonField(...)" simplesmente não existe.
    "django.contrib.gis",

    "rest_framework",
    "corsheaders",
    "drf_spectacular",

    # App do domínio: as edificações do Recife.
    "edificacoes",
]

MIDDLEWARE = [
    # CorsMiddleware precisa vir MUITO cedo — antes do CommonMiddleware — porque
    # ele tem de responder ao preflight OPTIONS antes que qualquer redirect
    # (ex.: o APPEND_SLASH do CommonMiddleware) atrapalhe a requisição.
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

# Silk grava cada requisição no banco. Só em desenvolvimento.
if DEBUG:
    INSTALLED_APPS.append("silk")
    MIDDLEWARE.insert(0, "silk.middleware.SilkyMiddleware")
    SILKY_PYTHON_PROFILER = True
    SILKY_META = True          # mede também o overhead do próprio Silk
    SILKY_MAX_RECORDED_REQUESTS = 500

# Libera qualquer origem apenas em DEBUG. Vale lembrar: no acesso normal
# (http://localhost:8080) o nginx entrega front e API na MESMA origem, então o
# browser nem dispara CORS. Isto aqui é rede de segurança para quando você
# acessa o runserver direto na porta 8000 a partir de outra origem.
CORS_ALLOW_ALL_ORIGINS = DEBUG

# O Django valida a origem de todo POST vindo de navegador. Em produção o nginx
# entrega front e API na mesma origem e isso nunca aparece; em desenvolvimento o
# Vite serve na 5173 e faz proxy para cá, então a origem que chega é a dele.
# Sem esta lista o POST volta 403 com "Origin checking failed" — e só quando há
# cookie de sessão, o que faz o erro parecer intermitente.
CSRF_TRUSTED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8081",
    "http://localhost:8080",
    "http://localhost:8000",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        # APP_DIRS faz o Django achar os templates do admin dentro do pacote dele.
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"


# ---------------------------------------------------------------------------
# Banco de dados
# ---------------------------------------------------------------------------
#
# ENGINE = django.contrib.gis.db.backends.postgis, e NÃO o postgresql comum.
# O que muda na prática:
#   1. O Django passa a saber traduzir campos geométricos para os tipos
#      geometry(...) do PostGIS no CREATE TABLE gerado pela migration.
#   2. Habilita os lookups espaciais no ORM: .filter(geom__intersects=...),
#      __within, __dwithin, e funções como Area(), Transform(), Distance().
#   3. Cria índice espacial GiST (e não B-tree) para o campo geométrico.
#   4. Passa a exigir GDAL/GEOS instalados no container (ver web/Dockerfile) e a
#      extensão postgis criada no banco (ver db/init/01-extensions.sql).
# Com o backend postgresql puro, "geom" seria apenas um blob ilegível.

DATABASES = {
    "default": {
        "ENGINE": "django.contrib.gis.db.backends.postgis",
        "NAME": os.environ.get("POSTGRES_DB", "recife"),
        "USER": os.environ.get("POSTGRES_USER", "recife"),
        "PASSWORD": os.environ.get("POSTGRES_PASSWORD", "recife"),
        # "db" é o nome do serviço no docker-compose; o DNS interno do Docker
        # resolve esse nome para o IP do container do banco.
        "HOST": os.environ.get("POSTGRES_HOST", "db"),
        "PORT": os.environ.get("POSTGRES_PORT", "5432"),
    }
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"


# ---------------------------------------------------------------------------
# Localização das bibliotecas nativas (GDAL / GEOS)
# ---------------------------------------------------------------------------
#
# O GeoDjango encontra os .so sozinho na maioria dos casos (ele usa o ldconfig,
# que vem do pacote binutils instalado no Dockerfile). Se algum dia o import
# quebrar com "Could not find the GDAL library", NÃO adivinhe o caminho:
# descubra dentro do container e exporte a variável correspondente no compose:
#
#   docker compose exec web find / -name "libgdal.so*" 2>/dev/null
#   docker compose exec web find / -name "libgeos_c.so*" 2>/dev/null
#
# Nesta imagem (Debian 12 bookworm, amd64) os caminhos reais são:
#   /usr/lib/x86_64-linux-gnu/libgdal.so.32
#   /usr/lib/x86_64-linux-gnu/libgeos_c.so.1
#
# Só definimos a constante se a variável vier preenchida — assim o autodetect
# continua sendo o caminho padrão e o override fica disponível sem editar código.
_gdal_path = os.environ.get("GDAL_LIBRARY_PATH")
if _gdal_path:
    GDAL_LIBRARY_PATH = _gdal_path

_geos_path = os.environ.get("GEOS_LIBRARY_PATH")
if _geos_path:
    GEOS_LIBRARY_PATH = _geos_path


# ---------------------------------------------------------------------------
# Validação de senha
# ---------------------------------------------------------------------------

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]


# ---------------------------------------------------------------------------
# Internacionalização
# ---------------------------------------------------------------------------

LANGUAGE_CODE = "pt-br"

# America/Recife: Pernambuco NÃO adota horário de verão. Usar esta zona (e não
# America/Sao_Paulo) evita defasagem de 1h em datas históricas.
TIME_ZONE = "America/Recife"

USE_I18N = True

# USE_TZ=True faz o Django gravar TUDO em UTC no banco e converter para
# America/Recife só na exibição. É o comportamento correto: o dado no banco
# fica sem ambiguidade, independentemente de onde o servidor roda.
USE_TZ = True


# ---------------------------------------------------------------------------
# Arquivos estáticos
# ---------------------------------------------------------------------------

STATIC_URL = "/static/"

# STATIC_ROOT é o destino do `collectstatic`. Em dev o runserver serve os
# estáticos do admin sozinho; definimos assim mesmo porque o nginx já faz
# proxy de /static/ e, na hora de rodar em produção, nada precisa mudar aqui.
STATIC_ROOT = BASE_DIR / "staticfiles"


# ---------------------------------------------------------------------------
# Django REST Framework
# ---------------------------------------------------------------------------

REST_FRAMEWORK = {
    # Leitura pública: os dados de edificação vêm de fonte aberta da Prefeitura.
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.AllowAny"],
    # Paginação por padrão: são centenas de milhares de registros. Sem isso, um
    # GET sem filtro tentaria serializar a base inteira e derrubaria o servidor.
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.LimitOffsetPagination",
    "PAGE_SIZE": 100,
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
}

SPECTACULAR_SETTINGS = {
    "TITLE": "Recife 3D",
    "DESCRIPTION": "Edificações do Recife a partir da base aberta da Prefeitura "
                   "(ODbL). Altura derivada de LiDAR.",
    "VERSION": "0.2.0",
    "SERVE_INCLUDE_SCHEMA": False,
}


# ---------------------------------------------------------------------------
# Log
# ---------------------------------------------------------------------------
# Joga tudo no console para aparecer em `docker compose logs -f web`.

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {
        "console": {"class": "logging.StreamHandler"},
    },
    "root": {
        "handlers": ["console"],
        "level": "INFO",
    },
}
