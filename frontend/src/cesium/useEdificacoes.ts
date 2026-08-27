import * as Cesium from "cesium";
import { useEffect, useRef } from "react";
import { buscarGeoJSON, type Bbox } from "../api/edificacoes";
import { criarCamadaEdificacoes, type CamadaEdificacoes } from "./camadaEdificacoes";

/** Acima disso a câmera está longe demais para valer a pena pedir prédios. */
const ALTITUDE_MAXIMA = 12000;

export interface Estatisticas {
  desenhados: number;
  msBusca: number;
  msDesenho: number;
  bytes: number;
  foraDeAlcance: boolean;
}

interface Opcoes {
  ativo: boolean;
  limite: number;
  onEstatisticas: (s: Estatisticas | null) => void;
  onCarregando: (b: boolean) => void;
}

export function useEdificacoes(
  viewerRef: React.RefObject<Cesium.Viewer | null>,
  pronto: boolean,
  opcoes: Opcoes,
) {
  const camadaRef = useRef<CamadaEdificacoes | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Os valores atuais ficam num ref para o listener da câmera não precisar ser
  // reinstalado a cada mudança de opção.
  const atual = useRef(opcoes);
  useEffect(() => {
    atual.current = opcoes;
  }, [opcoes]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!pronto || !viewer) return;

    const camada = criarCamadaEdificacoes(viewer);
    camadaRef.current = camada;

    async function atualizar() {
      const v = viewerRef.current;
      const { ativo, limite, onEstatisticas, onCarregando } = atual.current;
      if (!v || v.isDestroyed() || !ativo) return;

      const altitude = v.camera.positionCartographic.height;
      const retangulo = v.camera.computeViewRectangle();
      if (!retangulo || altitude > ALTITUDE_MAXIMA) {
        camada.limpar();
        onEstatisticas({ desenhados: 0, msBusca: 0, msDesenho: 0, bytes: 0, foraDeAlcance: true });
        return;
      }

      const bbox: Bbox = [
        Cesium.Math.toDegrees(retangulo.west),
        Cesium.Math.toDegrees(retangulo.south),
        Cesium.Math.toDegrees(retangulo.east),
        Cesium.Math.toDegrees(retangulo.north),
      ];

      // Descarta a busca anterior: arrastando rápido, uma resposta velha pode
      // chegar depois da nova e desenhar a área errada.
      abortRef.current?.abort();
      const controle = new AbortController();
      abortRef.current = controle;

      onCarregando(true);
      try {
        const t0 = performance.now();
        const geojson = await buscarGeoJSON(bbox, limite, controle.signal);
        const t1 = performance.now();
        const desenhados = camada.desenhar(geojson);
        const t2 = performance.now();

        onEstatisticas({
          desenhados,
          msBusca: Math.round(t1 - t0),
          msDesenho: Math.round(t2 - t1),
          bytes: JSON.stringify(geojson).length,
          foraDeAlcance: false,
        });
      } catch (e) {
        if ((e as Error).name !== "AbortError") console.error(e);
      } finally {
        if (abortRef.current === controle) onCarregando(false);
      }
    }

    // moveEnd: dispara quando a câmera PARA. Buscar durante o movimento seria
    // centenas de requisições por segundo.
    const remover = viewer.camera.moveEnd.addEventListener(atualizar);
    atualizar();

    return () => {
      remover();
      abortRef.current?.abort();
      camada.destruir();
      camadaRef.current = null;
    };
  }, [viewerRef, pronto]);

  // Liga/desliga a camada sem refazer nada.
  useEffect(() => {
    camadaRef.current?.mostrar(opcoes.ativo);
    if (opcoes.ativo) viewerRef.current?.camera.moveEnd.raiseEvent();
  }, [opcoes.ativo, viewerRef]);
}
