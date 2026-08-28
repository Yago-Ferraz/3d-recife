import * as Cesium from "cesium";
import { useEffect, useRef } from "react";

export interface EstatisticasTiles {
  tilesCarregados: number;
  bytes: number;
  msCarga: number;
}

/**
 * Camada de edificações servida como 3D Tiles.
 *
 * A diferença para a camada do PostGIS não é só de formato: aqui o Cesium
 * decide sozinho o que baixar, a partir do `geometricError` de cada nó e da
 * posição da câmera. Não há evento de "câmera parou", não há consulta ao banco,
 * não há montagem de entidade — o cliente lê a árvore e busca só as folhas que
 * a vista exige.
 */
export function useTiles3D(
  viewerRef: React.RefObject<Cesium.Viewer | null>,
  pronto: boolean,
  ativo: boolean,
  onEstatisticas: (s: EstatisticasTiles | null) => void,
) {
  const tilesetRef = useRef<Cesium.Cesium3DTileset | null>(null);
  const aviso = useRef(onEstatisticas);
  useEffect(() => {
    aviso.current = onEstatisticas;
  }, [onEstatisticas]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!pronto || !viewer || viewer.isDestroyed() || !ativo) return;

    let cancelado = false;
    // Capturado em variável local: no cleanup o ref pode já ter mudado.
    let criado: Cesium.Cesium3DTileset | null = null;
    const inicio = performance.now();

    async function carregar() {
      const v = viewerRef.current;
      if (!v || v.isDestroyed()) return;

      try {
        const tileset = await Cesium.Cesium3DTileset.fromUrl(
          "/tiles/edificacoes/tileset.json",
          {
            // Quanto maior, menos detalhe o Cesium exige — e menos tiles baixa.
            // 16 é o padrão; valores altos aliviam a rede às custas de nitidez.
            maximumScreenSpaceError: 16,
            // Teto de memória do cache de tiles, em MB.
            cacheBytes: 256 * 1024 * 1024,
          },
        );
        if (cancelado || v.isDestroyed()) return;

        // Cor por faixa de altura, avaliada NO CLIENTE — a mesma escala da
        // camada do PostGIS, para a comparação ser justa.
        tileset.style = new Cesium.Cesium3DTileStyle({
          color: {
            conditions: [
              ["${altura_m} > 80", "color('#d62828')"],
              ["${altura_m} > 30", "color('#f77f00')"],
              ["${altura_m} > 12", "color('#fcbf49')"],
              ["true", "color('#8ecae6')"],
            ],
          },
        });

        v.scene.primitives.add(tileset);
        tilesetRef.current = tileset;
        criado = tileset;

        // `statistics` é privado nos tipos, então contamos pelos eventos
        // públicos: tileLoad dispara uma vez por tile efetivamente baixado.
        let carregados = 0;
        tileset.tileLoad.addEventListener(() => {
          carregados += 1;
        });

        // Dispara quando o carregamento se estabiliza — é onde dá para ler
        // quanto a cena custou de verdade.
        tileset.allTilesLoaded.addEventListener(() => {
          const t = tilesetRef.current;
          if (!t) return;
          aviso.current({
            tilesCarregados: carregados,
            bytes: t.totalMemoryUsageInBytes,
            msCarga: Math.round(performance.now() - inicio),
          });
        });
      } catch (e) {
        console.error("3D Tiles indisponíveis:", e);
        aviso.current(null);
      }
    }

    void carregar();

    return () => {
      cancelado = true;
      if (criado && !viewer.isDestroyed()) viewer.scene.primitives.remove(criado);
      tilesetRef.current = null;
    };
  }, [viewerRef, pronto, ativo]);

  return tilesetRef;
}

export type Fonte = "postgis" | "tiles3d";
