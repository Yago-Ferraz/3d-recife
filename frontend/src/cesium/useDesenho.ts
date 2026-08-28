import * as Cesium from "cesium";
import { useCallback, useEffect, useRef, useState } from "react";

export type Poligono = [number, number][];

/**
 * Desenho de polígono no mapa.
 *
 * Clique acrescenta vértice, duplo clique fecha. Enquanto desenha, a área é
 * mostrada em tempo real com um CallbackProperty — sem ele, cada vértice novo
 * exigiria recriar a entidade.
 */
export function useDesenho(
  viewerRef: React.RefObject<Cesium.Viewer | null>,
  pronto: boolean,
  desenhando: boolean,
  onFechar: (p: Poligono) => void,
) {
  const [vertices, setVertices] = useState<Poligono>([]);

  const pontos = useRef<Poligono>([]);
  const entidade = useRef<Cesium.Entity | null>(null);
  const aviso = useRef(onFechar);
  useEffect(() => {
    aviso.current = onFechar;
  }, [onFechar]);

  const limpar = useCallback(() => {
    const viewer = viewerRef.current;
    if (entidade.current && viewer && !viewer.isDestroyed()) {
      viewer.entities.remove(entidade.current);
    }
    entidade.current = null;
    pontos.current = [];
    setVertices([]);
  }, [viewerRef]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!pronto || !viewer || viewer.isDestroyed() || !desenhando) return;

    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);

    // O zoom por duplo clique vive no controlador de câmera, não no handler de
    // eventos. Desligado só enquanto se desenha — fora daí ele é útil.
    const controlador = viewer.scene.screenSpaceCameraController;
    const zoomOriginal = controlador.zoomEventTypes;
    controlador.zoomEventTypes = [
      Cesium.CameraEventType.WHEEL,
      Cesium.CameraEventType.PINCH,
    ];

    function coordenada(posicao: Cesium.Cartesian2): [number, number] | null {
      const v = viewerRef.current;
      if (!v) return null;
      // pickEllipsoid e não pickPosition: queremos o ponto no chão, não no
      // telhado do prédio que estiver na frente.
      const cart = v.camera.pickEllipsoid(posicao, v.scene.globe.ellipsoid);
      if (!cart) return null;
      const c = Cesium.Cartographic.fromCartesian(cart);
      return [Cesium.Math.toDegrees(c.longitude), Cesium.Math.toDegrees(c.latitude)];
    }

    handler.setInputAction((mov: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
      const p = coordenada(mov.position);
      if (!p) return;

      pontos.current = [...pontos.current, p];
      setVertices(pontos.current);

      if (!entidade.current) {
        entidade.current = viewer.entities.add({
          // Sem nome nem descrição: evita que o Cesium a trate como alvo
          // selecionável e prenda a câmera nela.
          polygon: {
            // CallbackProperty: o Cesium relê a cada quadro, então o polígono
            // acompanha os cliques sem recriar a entidade.
            // O callback roda a CADA QUADRO. Com menos de 3 pontos não há
            // polígono possível, e deixar o Cesium tentar mesmo assim lança
            // exceção dentro do loop de renderização — que derruba a cena.
            hierarchy: new Cesium.CallbackProperty(() => {
              const ps = pontos.current;
              if (ps.length < 3) return new Cesium.PolygonHierarchy([]);
              return new Cesium.PolygonHierarchy(
                Cesium.Cartesian3.fromDegreesArray(ps.flat()),
              );
            }, false),
            material: Cesium.Color.fromCssColorString("#ff6b35").withAlpha(0.25),
            outline: false,
          },
          polyline: {
            positions: new Cesium.CallbackProperty(() => {
              const ps = pontos.current;
              if (ps.length < 2) return [];
              return Cesium.Cartesian3.fromDegreesArray([...ps, ps[0]].flat());
            }, false),
            width: 2,
            material: Cesium.Color.fromCssColorString("#ff6b35"),
            clampToGround: true,
          },
        });
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

    handler.setInputAction(() => {
      // Precisa de 3 vértices para haver área. O duplo clique também dispara
      // dois LEFT_CLICK antes, então o último ponto vem duplicado — descartado.
      const ps = pontos.current.slice(0, -1);
      if (ps.length >= 3) {
        pontos.current = ps;
        setVertices(ps);
        aviso.current(ps);
      }
    }, Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);

    return () => {
      controlador.zoomEventTypes = zoomOriginal;
      handler.destroy();
    };
  }, [viewerRef, pronto, desenhando]);

  return { vertices, limpar };
}
