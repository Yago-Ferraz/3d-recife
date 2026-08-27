#!/usr/bin/env python3
"""
Desfaz a terraplanagem: amostra o MDT do PE3D sob cada footprint e substitui a
cota única da Prefeitura por um plano inclinado ajustado ao terreno real.

A base municipal traz UMA cota por edificação — o raster foi colapsado num número.
Numa encosta isso deixa o prédio enterrado de um lado e flutuando do outro; medido
em ~24% das edificações do Recife (ver dados/AUDITORIA.md).

Por que um PLANO AJUSTADO e não a cota de cada pixel:
prédio real tem fundação, não acompanha cada ondulação do chão. Recortar o raster
fielmente produziria um prédio derretido sobre o morro. O ajuste por mínimos
quadrados nos pontos do contorno dá a inclinação da fundação.

Uso (dentro do container web):
    python /pipeline/09_cotas.py [--limite N] [--lote N]
"""

from __future__ import annotations

import argparse
import os
import sys

try:
    import numpy as np
    import rasterio
    from rasterio.errors import RasterioIOError
except ImportError:
    sys.exit("Faltam dependências: pip install rasterio numpy")

import psycopg

MDT = os.environ.get("MDT", "/dados/derivados/mdt_recife.tif")

# O PE3D entrega em UTM SIRGAS 2000, fusos 24S ou 25S. O Recife fica no 25S.
SRID_PE3D = 31985

CONEXAO = (
    f"host={os.environ.get('POSTGRES_HOST', 'db')} "
    f"dbname={os.environ.get('POSTGRES_DB', 'recife')} "
    f"user={os.environ.get('POSTGRES_USER', 'recife')} "
    f"password={os.environ.get('POSTGRES_PASSWORD', 'recife')}"
)


def ajustar_plano(x: np.ndarray, y: np.ndarray, z: np.ndarray):
    """
    Ajusta z = a·x + b·y + c por mínimos quadrados.

    Devolve (a, b, c) ou None se o sistema for degenerado — o que acontece
    quando os pontos são colineares, por exemplo num footprint muito estreito.
    """
    A = np.column_stack([x, y, np.ones_like(x)])
    try:
        coef, *_ = np.linalg.lstsq(A, z, rcond=None)
    except np.linalg.LinAlgError:
        return None
    return coef


def processar(limite: int | None, tamanho_lote: int) -> None:
    try:
        raster = rasterio.open(MDT)
    except RasterioIOError:
        sys.exit(
            f"MDT não encontrado em {MDT}\n"
            "Rode antes: make terreno  (e veja lá as instruções de download)"
        )

    print(f"MDT: {raster.width}x{raster.height} px, "
          f"resolução {abs(raster.transform.a):.2f} m, CRS {raster.crs}")

    # DUAS conexões de propósito: o cursor nomeado (server-side) que percorre
    # as 523 mil linhas vive dentro de uma transação, e o commit dos UPDATEs a
    # encerraria — matando o cursor no meio da leitura.
    #   leitura  = cursor nomeado, streaming, transação longa
    #   escrita  = conexão própria, commit a cada lote
    conn = psycopg.connect(CONEXAO)
    cur = conn.cursor()

    # A coluna nova guarda o resultado sem destruir a cota original: dá para
    # comparar as duas e medir quanto a correção mudou.
    cur.execute("""
        ALTER TABLE edificacoes_edificacao
            ADD COLUMN IF NOT EXISTS cota_terreno_mdt numeric(8,3),
            ADD COLUMN IF NOT EXISTS declividade_pct  numeric(5,2)
    """)
    conn.commit()

    # O MDT do PE3D vem em UTM SIRGAS 2000 25S (EPSG:31985), em METROS.
    # Os footprints estão em graus (4326). Amostrar sem reprojetar leria o
    # raster no lugar errado — e sem erro nenhum, só valores absurdos.
    # Pedimos a geometria já no CRS do raster.
    srid_raster = raster.crs.to_epsg() or 31985

    sql = f"""
        SELECT id, ST_AsText(ST_Transform(ST_Force2D(geom), {srid_raster}))
        FROM edificacoes_edificacao
        WHERE cota_terreno_mdt IS NULL
        ORDER BY id
    """
    if limite:
        sql += f" LIMIT {limite}"

    conn_leitura = psycopg.connect(CONEXAO)
    leitura = conn_leitura.cursor(name="footprints")
    leitura.itersize = 5000
    leitura.execute(sql)

    atualizados = falhas = 0
    lote: list[tuple] = []

    for id_, wkt in leitura:
        # Extrai os vértices do WKT sem depender de GEOS no cliente.
        pontos = []
        for parte in wkt.replace("MULTIPOLYGON", "").replace("(", " ").replace(")", " ").split(","):
            campos = parte.split()
            if len(campos) >= 2:
                try:
                    pontos.append((float(campos[0]), float(campos[1])))
                except ValueError:
                    pass
        if len(pontos) < 3:
            falhas += 1
            continue

        # Amostra o raster em cada vértice do contorno.
        try:
            amostras = np.array([v[0] for v in raster.sample(pontos)], dtype=float)
        except Exception:
            falhas += 1
            continue

        validos = amostras != raster.nodata if raster.nodata is not None else np.isfinite(amostras)
        validos &= np.isfinite(amostras)
        if validos.sum() < 3:
            falhas += 1
            continue

        xy = np.array(pontos)[validos]
        z = amostras[validos]

        coef = ajustar_plano(xy[:, 0], xy[:, 1], z)
        if coef is None:
            falhas += 1
            continue

        # Declividade: quanto o plano sobe por metro percorrido. Como as
        # coordenadas já estão em metros (UTM), o gradiente sai direto.
        a, b, _ = coef
        grad = float(np.hypot(a, b))
        lote.append((float(np.median(z)), round(min(grad * 100, 999.99), 2), id_))

        if len(lote) >= tamanho_lote:
            cur.executemany(
                "UPDATE edificacoes_edificacao "
                "SET cota_terreno_mdt = %s, declividade_pct = %s WHERE id = %s",
                lote,
            )
            conn.commit()
            atualizados += len(lote)
            lote.clear()
            print(f"\r  {atualizados} edificações...", end="", flush=True)

    if lote:
        cur.executemany(
            "UPDATE edificacoes_edificacao "
            "SET cota_terreno_mdt = %s, declividade_pct = %s WHERE id = %s",
            lote,
        )
        conn.commit()
        atualizados += len(lote)

    print(f"\r  {atualizados} edificações atualizadas, {falhas} sem amostra válida")

    cur.execute("""
        SELECT ROUND(AVG(abs(cota_terreno_mdt - cota_terreno)), 3) AS dif_media,
               ROUND(MAX(abs(cota_terreno_mdt - cota_terreno)), 2) AS dif_max,
               ROUND(AVG(declividade_pct), 2) AS decliv_media,
               count(*) FILTER (WHERE declividade_pct > 10) AS em_encosta
        FROM edificacoes_edificacao WHERE cota_terreno_mdt IS NOT NULL
    """)
    dif_media, dif_max, decliv, encosta = cur.fetchone()
    print()
    print(f"  diferença para a cota da Prefeitura: média {dif_media} m, máxima {dif_max} m")
    print(f"  declividade média sob o footprint  : {decliv}%")
    print(f"  edificações em encosta (>10%)      : {encosta}")

    conn.close()
    raster.close()


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--limite", type=int, help="processa só N edificações (teste)")
    p.add_argument("--lote", type=int, default=2000, help="tamanho do lote de UPDATE")
    args = p.parse_args()
    processar(args.limite, args.lote)
