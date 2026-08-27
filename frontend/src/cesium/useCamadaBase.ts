import * as Cesium from "cesium";
import { useEffect, useRef } from "react";
import { CAMADAS_BASE } from "./camadasBase";

/** Troca a imagem de fundo sem mexer no resto da cena. */
export function useCamadaBase(
  viewerRef: React.RefObject<Cesium.Viewer | null>,
  pronto: boolean,
  id: string,
) {
  // Guarda a camada que ESTE hook criou. Remover por índice era frágil: o
  // efeito do terreno roda em separado e o React não garante ordem entre eles,
  // então o índice 1 nem sempre era a camada antiga — e a imagem sumia.
  const atual = useRef<Cesium.ImageryLayer | null>(null);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!pronto || !viewer || viewer.isDestroyed()) return;

    const camada = CAMADAS_BASE.find((c) => c.id === id);
    if (!camada) return;

    const camadas = viewer.imageryLayers;
    const nova = Cesium.ImageryLayer.fromProviderAsync(
      Promise.resolve(camada.criar()),
      {},
    );
    camadas.add(nova, 0);

    const anterior = atual.current;
    atual.current = nova;
    if (anterior && camadas.contains(anterior)) camadas.remove(anterior, true);

    return () => {
      // Só remove no desmonte se ainda for a camada corrente; numa troca
      // rápida, o efeito seguinte já assumiu a responsabilidade.
      if (atual.current === nova && !viewer.isDestroyed() && camadas.contains(nova)) {
        camadas.remove(nova, true);
        atual.current = null;
      }
    };
  }, [viewerRef, pronto, id]);
}
