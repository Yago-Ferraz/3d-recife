import * as Cesium from "cesium";
import { useEffect } from "react";
import { CAMADAS_BASE } from "./camadasBase";

/**
 * Troca a imagem de fundo.
 *
 * A camada base é sempre a de índice 0. Em vez de adicionar uma e remover a
 * outra — o que dependia de ordem entre efeitos e deixava a pilha vazia se
 * algo saísse fora de sequência — removemos a de baixo e inserimos a nova na
 * mesma posição, num passo só.
 */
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

    const camadas = viewer.imageryLayers;
    const antiga = camadas.length > 0 ? camadas.get(0) : null;

    camadas.addImageryProvider(camada.criar(), 0);
    if (antiga) camadas.remove(antiga, true);

    // Sem cleanup: a camada base nunca deve ser removida sozinha, senão o
    // globo fica sem textura. A próxima execução deste efeito é que a
    // substitui.
  }, [viewerRef, pronto, id]);
}
