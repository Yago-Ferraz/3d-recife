import * as Cesium from "cesium";
import { useEffect, useRef, type RefObject } from "react";

const RECIFE = { lon: -34.88, lat: -8.05, altura: 4000 };

/**
 * Cria o Viewer do Cesium uma única vez e devolve a referência a ele.
 *
 * O viewer NUNCA é estado do React: quem manda no canvas, na câmera e no loop
 * de renderização é o Cesium.
 */
export function useCesiumViewer(container: RefObject<HTMLDivElement | null>) {
  const viewerRef = useRef<Cesium.Viewer | null>(null);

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
      destination: Cesium.Cartesian3.fromDegrees(
        RECIFE.lon,
        RECIFE.lat,
        RECIFE.altura,
      ),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(-40), roll: 0 },
    });

    viewerRef.current = viewer;

    return () => {
      viewer.destroy();
      viewerRef.current = null;
    };
  }, [container]);

  return viewerRef;
}
