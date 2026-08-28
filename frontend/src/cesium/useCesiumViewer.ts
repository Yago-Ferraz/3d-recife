import * as Cesium from "cesium";
import { useEffect, useRef, useState, type RefObject } from "react";

const RECIFE = { lon: -34.895, lat: -8.125, altura: 2500 };

/**
 * Cria o Viewer do Cesium uma única vez e devolve a referência a ele.
 *
 * O viewer NUNCA é estado do React: quem manda no canvas, na câmera e no loop
 * de renderização é o Cesium. `pronto` existe só para avisar os outros hooks
 * que a referência já foi preenchida.
 */
export function useCesiumViewer(container: RefObject<HTMLDivElement | null>) {
  const viewerRef = useRef<Cesium.Viewer | null>(null);
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    if (!container.current || viewerRef.current) return;

    const viewer = new Cesium.Viewer(container.current, {
      // Passar baseLayer explicitamente é o que impede o Cesium de criar a
      // camada padrão do ion (que exigiria conta e token).
      baseLayer: new Cesium.ImageryLayer(
        new Cesium.OpenStreetMapImageryProvider({
          url: "https://tile.openstreetmap.org/",
        }),
      ),
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      fullscreenButton: false,
      animation: false,
      timeline: false,
      infoBox: false,
      selectionIndicator: false,
    });

    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(RECIFE.lon, RECIFE.lat, RECIFE.altura),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(-35), roll: 0 },
    });

    // Por padrão o duplo clique voa até o objeto. Como ele fecha o polígono na
    // ferramenta de recorte, a câmera saltaria junto.
    viewer.screenSpaceEventHandler.removeInputAction(
      Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK,
    );

    viewerRef.current = viewer;
    setPronto(true);

    return () => {
      setPronto(false);
      viewer.destroy();
      viewerRef.current = null;
    };
  }, [container]);

  return { viewerRef, pronto };
}
