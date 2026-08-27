#!/usr/bin/env python3
"""
Baixa dados do PE3D (Pernambuco Tridimensional).

    python pipeline/pe3d.py --produto mdt --municipio RECIFE

O portal protege o login com CAPTCHA — de propósito. Resolver isso por script seria
contornar um controle de acesso, então o fluxo é: o script mostra o captcha, você
digita, e daí em diante tudo é automático (seleção do produto, do município, download
e extração).

Credenciais e sessão:
  PE3D_USUARIO / PE3D_SENHA no ambiente, ou --usuario / --senha.
  O cookie de sessão fica em dados/brutos/pe3d/.sessao (fora do git) e é reaproveitado
  enquanto valer — assim o captcha não é pedido a cada execução.

Cadastro gratuito em https://www.pe3d.pe.gov.br/mapa.php
"""

from __future__ import annotations

import argparse
import http.cookiejar
import json
import os
import re
import ssl
import sys
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

BASE = "https://www.pe3d.pe.gov.br"
RAIZ = Path(__file__).resolve().parent.parent
DESTINO = RAIZ / "dados" / "brutos" / "pe3d"
SESSAO = DESTINO / ".sessao"

# Códigos do formulário do portal (radio "chktipo_arquivos").
PRODUTOS = {
    "mdt":      ("4", "Modelo Digital de Terreno (RASTER)", "mdt"),
    "mdt_xyz":  ("5", "Modelo Digital de Terreno (XYZ)", "mdt_xyz"),
    "mds":      ("2", "Modelo Digital de Elevação (RASTER)", "mds"),
    "mds_xyzi": ("3", "Modelo Digital de Elevação (XYZI)", "mds_xyzi"),
    "orto":     ("1", "Ortoimagem", "orto"),
    "hipso":    ("6", "Intensidade-Hipsometria", "hipso"),
}


def contexto() -> ssl.SSLContext:
    """O certificado do portal não valida em cliente padrão (cadeia incompleta)."""
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    return ctx


def abridor():
    jar = http.cookiejar.MozillaCookieJar(SESSAO)
    if SESSAO.exists():
        try:
            jar.load(ignore_discard=True)
        except (OSError, http.cookiejar.LoadError):
            pass
    op = urllib.request.build_opener(
        urllib.request.HTTPCookieProcessor(jar),
        urllib.request.HTTPSHandler(context=contexto()),
    )
    op.addheaders = [("User-Agent", "recife3d-pipeline")]
    op.jar = jar
    return op


def post(op, caminho: str, dados: dict) -> str:
    req = urllib.request.Request(
        f"{BASE}/{caminho}",
        data=urllib.parse.urlencode(dados).encode(),
        headers={"X-Requested-With": "XMLHttpRequest"},
    )
    with op.open(req, timeout=120) as r:
        return r.read().decode("utf-8", "replace")


def logado(op) -> bool:
    try:
        return "sair" in post(op, "login.php", {"tela": "logado"}).lower()
    except OSError:
        return False


def entrar(op, usuario: str, senha: str) -> bool:
    """Login com CAPTCHA resolvido pelo usuário — é um controle de acesso, não um bug."""
    captcha_img = DESTINO / "captcha.png"
    captcha_img.parent.mkdir(parents=True, exist_ok=True)

    with op.open(f"{BASE}/get_captcha.php", timeout=60) as r:
        captcha_img.write_bytes(r.read())

    print(f"\n  CAPTCHA salvo em: {captcha_img}")
    print("  Abra a imagem e digite o código.\n")
    try:
        codigo = input("  código: ").strip()
    except EOFError:
        print("\n  [ERRO] Sem terminal interativo. Rode este script direto no seu")
        print("         terminal, nao via 'docker compose exec -T'.")
        return False

    resposta = post(op, "login.php", {
        "tela": "login", "usuario": usuario, "senha": senha, "captcha": codigo,
    }).strip()

    if resposta.lower() == "ok":
        op.jar.save(ignore_discard=True)
        captcha_img.unlink(missing_ok=True)
        print("  login ok — sessão salva\n")
        return True

    limpo = re.sub(r"<[^>]+>", " ", resposta).strip()
    print(f"  [ERRO] login recusado: {limpo[:200]}")
    return False


def municipio_valido(op, nome: str):
    with op.open(f"{BASE}/autoComplete.php", timeout=60) as r:
        lista = json.loads(r.read().decode("utf-8", "replace"))
    nomes = [m["municipio"] for m in lista]
    alvo = nome.strip().upper()
    for n in nomes:
        if n.upper() == alvo:
            return n
    parecidos = [n for n in nomes if alvo in n.upper()]
    if parecidos:
        print(f"  [ERRO] '{nome}' nao encontrado. Talvez: {', '.join(parecidos[:5])}")
    else:
        print(f"  [ERRO] municipio '{nome}' nao existe no PE3D.")
    return None


def baixar(op, produto: str, municipio: str) -> int:
    codigo, rotulo, pasta = PRODUTOS[produto]
    print(f"==> {rotulo} — {municipio}")

    resposta = post(op, "baixararquivo.php", {
        "tipo": codigo, "id": municipio, "mun_quad": "muni",
    })

    urls = re.findall(r'https?://[^\s"\'<>]+\.(?:zip|rar|tif|tiff)', resposta)
    if not urls:
        limpo = re.sub(r"<[^>]+>", " ", resposta).strip()
        print(f"  [ERRO] o portal nao devolveu arquivos: {limpo[:300] or '(resposta vazia)'}")
        print("         Verifique no mapa se o municipio esta em verde (dados disponiveis).")
        return 1

    saida = DESTINO / pasta
    saida.mkdir(parents=True, exist_ok=True)
    print(f"  {len(urls)} arquivo(s) → {saida}")

    for i, url in enumerate(sorted(set(urls)), 1):
        nome = Path(urllib.parse.urlparse(url).path).name
        alvo = saida / nome
        if alvo.exists():
            print(f"  [{i}] {nome} — ja baixado")
            continue

        parcial = alvo.with_suffix(alvo.suffix + ".parcial")
        print(f"  [{i}] {nome}", end="", flush=True)
        with op.open(url, timeout=600) as r, parcial.open("wb") as f:
            total = 0
            while True:
                pedaco = r.read(1024 * 256)
                if not pedaco:
                    break
                f.write(pedaco)
                total += len(pedaco)
                print(f"\r  [{i}] {nome} — {total/1048576:.1f} MB", end="", flush=True)
        parcial.replace(alvo)
        print()

        if alvo.suffix == ".zip":
            try:
                with zipfile.ZipFile(alvo) as z:
                    z.extractall(saida)
                    print(f"      extraido: {len(z.namelist())} arquivo(s)")
            except zipfile.BadZipFile:
                print("      [aviso] ZIP invalido — extraia a mao")

    tifs = list(saida.glob("**/*.tif")) + list(saida.glob("**/*.tiff"))
    print(f"\n==> {len(tifs)} raster(s) em {saida}")
    return 0


def main() -> int:
    for fluxo in (sys.stdout, sys.stderr):
        if hasattr(fluxo, "reconfigure"):
            try:
                fluxo.reconfigure(encoding="utf-8", errors="replace")
            except (ValueError, OSError):
                pass

    p = argparse.ArgumentParser(description="Baixa dados do PE3D.")
    p.add_argument("--produto", default="mdt", choices=sorted(PRODUTOS))
    p.add_argument("--municipio", default="RECIFE")
    p.add_argument("--usuario", default=os.environ.get("PE3D_USUARIO"))
    p.add_argument("--senha", default=os.environ.get("PE3D_SENHA"))
    p.add_argument("--listar", action="store_true", help="lista os produtos e sai")
    args = p.parse_args()

    if args.listar:
        print("\nProdutos do PE3D:\n")
        for k in sorted(PRODUTOS):
            print(f"  {k:10s} {PRODUTOS[k][1]}")
        print("\n  mdt = chao nu (e o que o projeto usa)")
        print("  mds = topo de tudo — no portal chama-se 'Elevacao'\n")
        return 0

    DESTINO.mkdir(parents=True, exist_ok=True)
    op = abridor()

    if not logado(op):
        if not (args.usuario and args.senha):
            print("\n  Credenciais do PE3D nao informadas.\n")
            print("  Cadastro gratuito: https://www.pe3d.pe.gov.br/mapa.php\n")
            print("  Depois, no seu terminal:")
            print("    export PE3D_USUARIO='seu@email'    # PowerShell: $env:PE3D_USUARIO=...")
            print("    export PE3D_SENHA='sua-senha'")
            print("    make pe3d\n")
            return 1
        if not entrar(op, args.usuario, args.senha):
            return 1

    municipio = municipio_valido(op, args.municipio)
    if not municipio:
        return 1

    return baixar(op, args.produto, municipio)


if __name__ == "__main__":
    sys.exit(main())
