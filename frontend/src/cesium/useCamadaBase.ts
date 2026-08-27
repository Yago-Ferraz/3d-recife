import * as Cesium from "cesium";
import { useEffect } from "react";
import { CAMADAS_BASE } from "./camadasBase";

/** Troca a imagem de fundo sem mexer no resto da cena. */
export function useCamadaBase(
  viewerRef: React.RefObject<Cesium.Viewer | null>,
  pronto: boolean,
  id: string,
) {
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!pronto || !viewer || viewer.isDestroyed()) return;

    const camada = CAMADAS_BASE.find((c) => c.id === id);
    if (!camada) return;

    // A camada base é sempre o índice 0 da pilha. Remover e adicionar na mesma
    // posição preserva qualquer sobreposição que venha a existir por cima.
    const camadas = viewer.imageryLayers;
    const nova = Cesium.ImageryLayer.fromProviderAsync(
      Promise.resolve(camada.criar()),
      {},
    );
    camadas.add(nova, 0);
    if (camadas.length > 1) camadas.remove(camadas.get(1), true);
  }, [viewerRef, pronto, id]);
}
