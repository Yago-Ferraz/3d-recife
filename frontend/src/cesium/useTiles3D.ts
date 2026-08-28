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
  detalhe: number,
  onEstatisticas: (s: EstatisticasTiles | null) => void,
) {
  const tilesetRef = useRef<Cesium.Cesium3DTileset | null>(null);
  const aviso = useRef(onEstatisticas);
  useEffect(() => {
    aviso.current = onEstatisticas;
  }, [onEstatisticas]);

  // O detalhe entra por ref na criação: mudá-lo NÃO deve recarregar o tileset,
  // só ajustar a propriedade (ver o efeito no fim do hook).
  const detalheRef = useRef(detalhe);
  useEffect(() => {
    detalheRef.current = detalhe;
  }, [detalhe]);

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
            // 16 é o padrão; 32 corta o volume pela metade sem perda perceptível
            // em cena urbana de caixas simples.
            maximumScreenSpaceError: detalheRef.current,

            // Teto do cache. Baixo de propósito: o tileset usa refinamento ADD,
            // em que os filhos SOMAM aos pais em vez de substituí-los. Sem um
            // teto apertado, a geometria se acumula e a cena vai travando
            // conforme você navega.
            cacheBytes: 96 * 1024 * 1024,
            maximumCacheOverflowBytes: 32 * 1024 * 1024,

            // Reduz a exigência de detalhe para tiles distantes da câmera.
            // É o que evita carregar o outro lado da cidade em detalhe máximo.
            dynamicScreenSpaceError: true,
            dynamicScreenSpaceErrorDensity: 0.0025,
            dynamicScreenSpaceErrorFactor: 8,

            // Detalhe menor fora do centro da tela, onde o olho não repara.
            foveatedScreenSpaceError: true,
            foveatedConeSize: 0.2,

            // Pula níveis intermediários: vai direto ao detalhe necessário em
            // vez de carregar toda a cadeia até lá.
            skipLevelOfDetail: true,
            baseScreenSpaceError: 1024,
            skipScreenSpaceErrorFactor: 16,
            skipLevels: 1,

            // Não pré-carrega o que está fora de vista.
            preloadWhenHidden: false,
            preferLeaves: true,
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

  // Trocar o detalhe não exige recarregar o tileset — é só uma propriedade que
  // o Cesium relê no próximo quadro.
  useEffect(() => {
    const t = tilesetRef.current;
    if (t) t.maximumScreenSpaceError = detalhe;
  }, [detalhe]);

  return tilesetRef;
}

export type Fonte = "postgis" | "tiles3d";
