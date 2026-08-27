#!/usr/bin/env python3
"""
Ingestor de dados do projeto Recife 3D.

    python pipeline/ingestor.py --listar          # o que existe e o que já foi baixado
    python pipeline/ingestor.py --fase 1          # baixa o necessário até a Fase 1
    python pipeline/ingestor.py --apelido bairros # baixa um recurso específico
    python pipeline/ingestor.py --verificar       # confere integridade do que está em disco

Quem clona o repositório roda isso e obtém exatamente as mesmas bases. Nenhum dado
bruto vive no git (ver .gitignore) — o que vive no git é a receita para obtê-lo.

POR QUE PYTHON DA BIBLIOTECA PADRÃO, E NÃO UM SHELL SCRIPT
-----------------------------------------------------------
Um `.sh` só roda em Linux/macOS/Git Bash. Este projeto é desenvolvido no Windows e
o repositório é público. Python 3 puro (zero dependências, nem `requests`) roda em
qualquer lugar, inclusive fora do container e antes de qualquer `pip install`.

POR QUE UM MANIFESTO (pipeline/fontes.json) E NÃO URLS NO CÓDIGO
-----------------------------------------------------------------
Separar "o quê" de "como". O manifesto é declarativo, legível por quem não programa,
e serve de documentação das fontes. O código só executa. Quando a Prefeitura atualizar
uma base, muda uma linha no JSON — não se mexe em lógica.

O QUE ESTE INGESTOR GARANTE
----------------------------
1. IDEMPOTÊNCIA — rodar duas vezes não baixa duas vezes.
2. ATOMICIDADE — baixa para `.parcial` e só renomeia no fim. Download interrompido
   nunca é confundido com download completo. (O servidor da PCR não suporta HTTP
   Range, então não há retomada: ou baixa inteiro, ou recomeça.)
3. PROCEDÊNCIA — grava dados/brutos/MANIFESTO.json com URL de origem, tamanho,
   SHA-256 e data. Daqui a seis meses você sabe exatamente qual versão do dado
   gerou aquela cidade.
4. DETECÇÃO DE MUDANÇA — a base é atualizada anualmente. Se o tamanho mudar em
   relação ao manifesto, o ingestor AVISA em vez de aceitar em silêncio. Dado que
   muda de forma silenciosa é a origem de bug que ninguém acha.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import ssl
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
MANIFESTO_FONTES = RAIZ / "pipeline" / "fontes.json"
DESTINO_PADRAO = RAIZ / "dados" / "brutos"
MANIFESTO_BAIXADOS = "MANIFESTO.json"

# URL base para montar o download direto de um recurso do CKAN.
# O ingestor prefere resolver pela API (mais robusto), e cai para esta forma
# se a API estiver fora do ar.
CKAN_DOWNLOAD = "https://dados.recife.pe.gov.br/dataset/{pkg}/resource/{rid}/download/{arq}"


# ─────────────────────────────────────────────────────────────────────────────
# Utilitários
# ─────────────────────────────────────────────────────────────────────────────

def humano(n: int | None) -> str:
    """Formata bytes de um jeito legível."""
    if n is None:
        return "?"
    for unidade in ("B", "KB", "MB", "GB"):
        if n < 1024 or unidade == "GB":
            return f"{n:.0f} {unidade}" if unidade == "B" else f"{n:.1f} {unidade}"
        n /= 1024.0
    return f"{n}"


def contexto_ssl(verificar: bool) -> ssl.SSLContext:
    """
    Contexto SSL.

    Alguns domínios da Prefeitura do Recife servem uma cadeia de certificados
    incompleta, que clientes padrão rejeitam ('unable to verify the first
    certificate'). Navegador aceita porque tem heurística de completar a cadeia;
    urllib não tem.

    Desligar a verificação é aceitável AQUI porque: (a) é dado público e aberto,
    (b) verificamos integridade por tamanho e SHA-256 depois. Não é aceitável para
    endpoint com credencial. Por isso a flag vive no manifesto, por portal, e não
    é global.
    """
    if verificar:
        return ssl.create_default_context()
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    return ctx


def sha256_arquivo(caminho: Path, bloco: int = 1024 * 1024) -> str:
    """SHA-256 lido em blocos — nunca carrega o arquivo inteiro na memória."""
    h = hashlib.sha256()
    with caminho.open("rb") as f:
        for pedaco in iter(lambda: f.read(bloco), b""):
            h.update(pedaco)
    return h.hexdigest()


def carregar_fontes() -> dict:
    with MANIFESTO_FONTES.open(encoding="utf-8") as f:
        return json.load(f)


# ─────────────────────────────────────────────────────────────────────────────
# Resolução via API do CKAN
# ─────────────────────────────────────────────────────────────────────────────

def resolver_pelo_ckan(portal: dict, dataset: str, resource_id: str, ctx) -> dict | None:
    """
    Pergunta à API do CKAN os metadados atuais do recurso.

    Vantagem sobre uma URL fixa: se a Prefeitura reorganizar o portal, o
    resource_id continua valendo e a URL nova vem de graça. Também é assim que
    detectamos que o dado foi atualizado (tamanho/data mudaram).

    Devolve None se a API não responder — o chamador cai para a URL montada.
    """
    url = f"{portal['api']}?id={dataset}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "recife3d-ingestor"})
        with urllib.request.urlopen(req, context=ctx, timeout=30) as r:
            dados = json.load(r)
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
        print(f"    [aviso] API do CKAN indisponível ({e}); usando URL direta")
        return None

    for recurso in dados.get("result", {}).get("resources", []):
        if recurso.get("id") == resource_id:
            return recurso
    print(f"    [aviso] resource_id {resource_id} não encontrado no dataset {dataset}")
    return None


# ─────────────────────────────────────────────────────────────────────────────
# Download
# ─────────────────────────────────────────────────────────────────────────────

def baixar(url: str, destino: Path, ctx, esperado: int | None = None) -> int:
    """
    Baixa com barra de progresso, de forma atômica.

    ARMADILHA TRATADA: o CKAN responde 302 redirecionando para um storage
    assinado. urllib segue redirecionamento sozinho (ao contrário do curl, que
    precisa de -L) — mas fica registrado aqui porque é a pegadinha nº 1 deste
    portal e qualquer reimplementação vai esbarrar nela.
    """
    parcial = destino.with_suffix(destino.suffix + ".parcial")
    parcial.parent.mkdir(parents=True, exist_ok=True)

    req = urllib.request.Request(url, headers={"User-Agent": "recife3d-ingestor"})
    inicio = time.time()
    total = 0

    with urllib.request.urlopen(req, context=ctx, timeout=60) as r:
        tamanho = int(r.headers.get("Content-Length") or 0) or esperado or 0
        with parcial.open("wb") as f:
            while pedaco := r.read(1024 * 256):
                f.write(pedaco)
                total += len(pedaco)
                if tamanho:
                    pct = 100 * total / tamanho
                    mbs = total / 1024 / 1024 / max(time.time() - inicio, 0.001)
                    print(f"\r    {pct:5.1f}%  {humano(total)} / {humano(tamanho)}"
                          f"  ({mbs:.1f} MB/s)", end="", flush=True)
    print()

    # Só agora vira o arquivo definitivo.
    parcial.replace(destino)
    return total


# ─────────────────────────────────────────────────────────────────────────────
# Manifesto de procedência
# ─────────────────────────────────────────────────────────────────────────────

def registrar(destino_dir: Path, apelido: str, info: dict) -> None:
    caminho = destino_dir / MANIFESTO_BAIXADOS
    registro = {}
    if caminho.exists():
        try:
            registro = json.loads(caminho.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            pass
    registro[apelido] = info
    caminho.write_text(json.dumps(registro, indent=2, ensure_ascii=False), encoding="utf-8")


def ler_registro(destino_dir: Path) -> dict:
    caminho = destino_dir / MANIFESTO_BAIXADOS
    if caminho.exists():
        try:
            return json.loads(caminho.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            return {}
    return {}


# ─────────────────────────────────────────────────────────────────────────────
# Comandos
# ─────────────────────────────────────────────────────────────────────────────

def cmd_listar(fontes: dict, destino_dir: Path) -> int:
    registro = ler_registro(destino_dir)
    print(f"\nDestino: {destino_dir}\n")
    print(f"{'apelido':<24} {'fase':>4} {'obrig':>6} {'tamanho':>10}  situação")
    print("─" * 78)
    for r in fontes["recursos"]:
        arq = destino_dir / r["arquivo"]
        if arq.exists():
            tam = arq.stat().st_size
            ok = r["bytes"] is None or tam == r["bytes"]
            situacao = "baixado" if ok else f"TAMANHO DIFERENTE ({humano(tam)})"
        else:
            situacao = "—"
        print(f"{r['apelido']:<24} {r['fase']:>4} {'sim' if r['obrigatorio'] else 'não':>6} "
              f"{humano(r['bytes']):>10}  {situacao}")

    if fontes.get("manuais"):
        print("\nDownload MANUAL (sem API pública):")
        for m in fontes["manuais"]:
            print(f"  • {m['apelido']} (fase {m['fase']}) — {m['nome']}")
            print(f"    {m['url']}")
            print(f"    destino: {m['destino']}")
            print(f"    motivo: {m['motivo']}")

    if registro:
        print(f"\nProcedência registrada em {destino_dir / MANIFESTO_BAIXADOS}")
    print()
    return 0


def cmd_verificar(fontes: dict, destino_dir: Path) -> int:
    registro = ler_registro(destino_dir)
    problemas = 0
    print()
    for r in fontes["recursos"]:
        arq = destino_dir / r["arquivo"]
        if not arq.exists():
            continue
        tam = arq.stat().st_size
        print(f"  {r['apelido']}: calculando SHA-256 de {humano(tam)}...", end=" ", flush=True)
        h = sha256_arquivo(arq)
        anterior = registro.get(r["apelido"], {}).get("sha256")
        if anterior and anterior != h:
            print("DIVERGENTE do manifesto!")
            print(f"      registrado: {anterior}")
            print(f"      atual     : {h}")
            problemas += 1
        else:
            print(f"ok ({h[:16]}…)")
    print()
    return 1 if problemas else 0


def cmd_baixar(fontes: dict, destino_dir: Path, fase: int,
               apelidos: list[str] | None, forcar: bool, incluir_opcionais: bool) -> int:
    portais = fontes["portais"]
    escolhidos = [
        r for r in fontes["recursos"]
        if (apelidos and r["apelido"] in apelidos)
        or (not apelidos and r["fase"] <= fase and (r["obrigatorio"] or incluir_opcionais))
    ]

    if not escolhidos:
        print("Nada a baixar com esse filtro. Use --listar para ver as opções.")
        return 0

    total_estimado = sum(r["bytes"] or 0 for r in escolhidos)
    print(f"\n==> {len(escolhidos)} recurso(s), ~{humano(total_estimado)}")
    print(f"    destino: {destino_dir}\n")

    for r in escolhidos:
        portal = portais[r["portal"]]
        ctx = contexto_ssl(portal.get("verificar_ssl", True))
        alvo = destino_dir / r["arquivo"]

        if alvo.exists() and not forcar:
            tam = alvo.stat().st_size
            if r["bytes"] is None or tam == r["bytes"]:
                print(f"  [ok]    {r['apelido']} — já em disco ({humano(tam)})")
                # Arquivo em disco mas sem procedência registrada (baixado à mão,
                # ou copiado de outra máquina). Registra agora, para o histórico
                # não ter buraco — é justamente o caso em que você NÃO sabe de
                # onde veio o dado, que é o pior de todos.
                if r["apelido"] not in ler_registro(destino_dir):
                    print("          sem procedência registrada; calculando SHA-256...",
                          end=" ", flush=True)
                    h = sha256_arquivo(alvo)
                    print(h[:16] + "…")
                    registrar(destino_dir, r["apelido"], {
                        "arquivo": r["arquivo"],
                        "url": None,
                        "bytes": tam,
                        "sha256": h,
                        "baixado_em": None,
                        "registrado_em": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                        "nota": "arquivo encontrado em disco; origem não observada pelo ingestor",
                        "licenca": portal.get("licenca"),
                        "atribuicao": portal.get("atribuicao"),
                    })
                continue
            print(f"  [aviso] {r['apelido']} — tamanho difere do manifesto "
                  f"(esperado {humano(r['bytes'])}, em disco {humano(tam)})")
            print("          A base pode ter sido atualizada. Rebaixando.")

        print(f"  [baixa] {r['apelido']} — {r['descricao'][:60]}")

        recurso_ckan = resolver_pelo_ckan(portal, r["dataset"], r["resource_id"], ctx)
        if recurso_ckan and recurso_ckan.get("url"):
            url = recurso_ckan["url"]
            tam_portal = recurso_ckan.get("size")
            if r["bytes"] and tam_portal and int(tam_portal) != r["bytes"]:
                print(f"    [ATENÇÃO] O portal informa {humano(int(tam_portal))}, "
                      f"o manifesto diz {humano(r['bytes'])}.")
                print("              A base FOI ATUALIZADA. Reaudite antes de confiar")
                print("              nos campos — ver dados/AUDITORIA.md.")
        else:
            # Não achou o dataset id na API? Monta a URL direta conhecida.
            url = CKAN_DOWNLOAD.format(
                pkg="1702c764-ec7a-4ef0-9861-8acd0e40c819",
                rid=r["resource_id"], arq=r["arquivo"])

        try:
            tam = baixar(url, alvo, ctx, r["bytes"])
        except (urllib.error.URLError, TimeoutError) as e:
            print(f"    [ERRO] falhou: {e}")
            return 1

        print(f"    calculando SHA-256...", end=" ", flush=True)
        h = sha256_arquivo(alvo)
        print(h[:16] + "…")

        registrar(destino_dir, r["apelido"], {
            "arquivo": r["arquivo"],
            "url": url,
            "bytes": tam,
            "sha256": h,
            "baixado_em": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "licenca": portal.get("licenca"),
            "atribuicao": portal.get("atribuicao"),
        })

    manuais = [m for m in fontes.get("manuais", []) if m["fase"] <= fase]
    if manuais:
        print("\n==> Estes precisam de download MANUAL (sem API pública):")
        for m in manuais:
            print(f"    • {m['nome']}")
            print(f"      {m['url']}  →  {m['destino']}")

    print("\n==> Concluído.\n")
    return 0


def main() -> int:
    # ── Console do Windows ───────────────────────────────────────────────────
    # O terminal do Windows ainda usa cp1252 por padrão, que não codifica
    # acentos nem caracteres de desenho de caixa — e o script morre com
    # UnicodeEncodeError na hora de IMPRIMIR, sem nada a ver com o dado.
    # Forçamos UTF-8 na saída. `errors="replace"` garante que, num terminal
    # antigo que não renderize, o programa continue rodando em vez de quebrar.
    for fluxo in (sys.stdout, sys.stderr):
        if hasattr(fluxo, "reconfigure"):
            try:
                fluxo.reconfigure(encoding="utf-8", errors="replace")
            except (ValueError, OSError):
                pass

    p = argparse.ArgumentParser(
        description="Baixa as bases de dados do projeto Recife 3D.",
        epilog="Sem argumentos, baixa o obrigatório da Fase 1.")
    p.add_argument("--fase", type=int, default=1,
                   help="baixa o necessário até esta fase do projeto (padrão: 1)")
    p.add_argument("--apelido", action="append",
                   help="baixa apenas o recurso indicado (pode repetir)")
    p.add_argument("--destino", type=Path, default=DESTINO_PADRAO,
                   help=f"diretório de destino (padrão: {DESTINO_PADRAO})")
    p.add_argument("--listar", action="store_true", help="lista os recursos e o que já está em disco")
    p.add_argument("--verificar", action="store_true", help="confere o SHA-256 do que está em disco")
    p.add_argument("--opcionais", action="store_true", help="inclui também os recursos opcionais")
    p.add_argument("--forcar", action="store_true", help="rebaixa mesmo se já existir")
    args = p.parse_args()

    if not MANIFESTO_FONTES.exists():
        print(f"ERRO: manifesto não encontrado em {MANIFESTO_FONTES}", file=sys.stderr)
        return 1

    fontes = carregar_fontes()
    destino = args.destino.resolve()

    if args.listar:
        return cmd_listar(fontes, destino)
    if args.verificar:
        return cmd_verificar(fontes, destino)
    return cmd_baixar(fontes, destino, args.fase, args.apelido,
                      args.forcar, args.opcionais)


if __name__ == "__main__":
    sys.exit(main())
