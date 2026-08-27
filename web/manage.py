#!/usr/bin/env python
"""Utilitário de linha de comando do Django (migrate, shell, runserver...)."""
import os
import sys


def main():
    # Aponta para o módulo de settings. Sem isso o Django não sabe qual projeto carregar.
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Não consegui importar o Django. Ele está instalado e o virtualenv/container "
            "está ativo? Verifique a variável PYTHONPATH."
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == "__main__":
    main()
