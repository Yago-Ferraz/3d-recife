"""Entrypoint ASGI — necessário se um dia entrar WebSocket/streaming no projeto."""
import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

application = get_asgi_application()
