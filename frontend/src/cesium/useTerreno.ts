import * as Cesium from "cesium";
import { useEffect, useState } from "react";

export interface EstadoTerreno {
  estado: "pronto" | "processando" | "ausente";
  detalhe: string;
  url: string | null;
  fonte: string;
}

/** Consulta se o terreno próprio do PE3D está disponível. */
export function useEstadoTerreno() {
  const [estado, setEstado] = useState<EstadoTerreno | null>(null);
  useEffect(() => {
    fetch("/api/terreno/")
      .then((r) => r.json())
      .then(setEstado)
      .catch(() => setEstado(null));
  }, []);
  return estado;
}

/**
 * Liga ou desliga o relevo.
 *
 * Sem terreno o Cesium desenha o elipsoide liso — o Recife fica achatado, sem os
 * morros de Casa Amarela e Dois Irmãos.
 */
export function useTerreno(
  viewerRef: React.RefObject<Cesium.Viewer | null>,
  pronto: boolean,
  url: string | null,
  ativo: boolean,
) {
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!pronto || !viewer || viewer.isDestroyed()) return;

    let cancelado = false;

    async function aplicar() {
      if (!ativo || !url) {
        viewer!.terrainProvider = new Cesium.EllipsoidTerrainProvider();
        return;
      }
      try {
        const provedor = await Cesium.CesiumTerrainProvider.fromUrl(url);
        if (!cancelado && !viewer!.isDestroyed()) viewer!.terrainProvider = provedor;
      } catch (e) {
        console.error("terreno indisponível:", e);
      }
    }

    void aplicar();
    return () => {
      cancelado = true;
    };
  }, [viewerRef, pronto, url, ativo]);
}
