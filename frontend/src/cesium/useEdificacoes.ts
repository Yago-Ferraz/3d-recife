import * as Cesium from "cesium";
import { useEffect, useRef, useState } from "react";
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

export function useEdificacoes(
  viewerRef: React.RefObject<Cesium.Viewer | null>,
  pronto: boolean,
  ativo: boolean,
  limite: number,
) {
  const camadaRef = useRef<CamadaEdificacoes | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [stats, setStats] = useState<Estatisticas | null>(null);

  // Guarda os valores atuais sem re-registrar o listener a cada mudança deles.
  // A escrita vai num efeito: mexer em ref durante o render é desaconselhado.
  const opcoes = useRef({ ativo, limite });
  useEffect(() => {
    opcoes.current = { ativo, limite };
  }, [ativo, limite]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!pronto || !viewer) return;

    const camada = criarCamadaEdificacoes(viewer);
    camadaRef.current = camada;

    async function atualizar() {
      const v = viewerRef.current;
      if (!v || !opcoes.current.ativo) return;

      const altitude = v.camera.positionCartographic.height;
      const retangulo = v.camera.computeViewRectangle();
      if (!retangulo || altitude > ALTITUDE_MAXIMA) {
        camada.limpar();
        setStats({ desenhados: 0, msBusca: 0, msDesenho: 0, bytes: 0, foraDeAlcance: true });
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

      setCarregando(true);
      try {
        const t0 = performance.now();
        const geojson = await buscarGeoJSON(bbox, opcoes.current.limite, controle.signal);
        const t1 = performance.now();
        const desenhados = camada.desenhar(geojson);
        const t2 = performance.now();

        setStats({
          desenhados,
          msBusca: Math.round(t1 - t0),
          msDesenho: Math.round(t2 - t1),
          bytes: JSON.stringify(geojson).length,
          foraDeAlcance: false,
        });
      } catch (e) {
        if ((e as Error).name !== "AbortError") console.error(e);
      } finally {
        if (abortRef.current === controle) setCarregando(false);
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
    camadaRef.current?.mostrar(ativo);
    if (ativo) {
      const viewer = viewerRef.current;
      if (viewer) viewer.camera.moveEnd.raiseEvent();
    }
  }, [ativo, viewerRef]);

  return { stats, carregando };
}
