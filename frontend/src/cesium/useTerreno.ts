import * as Cesium from "cesium";
import { useCallback, useEffect, useState } from "react";

export interface EstadoTerreno {
  estado: "pronto" | "processar_tiles" | "processar_mdt" | "ausente";
  detalhe: string;
  url: string | null;
  fonte: string;
  portal: string;
  pasta: string;
  instrucoes: string[];
  por_que: string;
  escala: string;
}

const CHAVE_DISPENSA = "recife3d:terreno-dispensado";

function leuDispensa(): boolean {
  try {
    return localStorage.getItem(CHAVE_DISPENSA) === "1";
  } catch {
    return false;
  }
}

export function useEstadoTerreno() {
  const [estado, setEstado] = useState<EstadoTerreno | null>(null);
  const [verificando, setVerificando] = useState(false);
  const [dispensado, setDispensado] = useState(leuDispensa);

  // Consulta inicial: sem indicador de carregamento, para o setState não
  // acontecer de forma síncrona dentro do efeito.
  useEffect(() => {
    let cancelado = false;
    fetch("/api/terreno/")
      .then((r) => r.json())
      .then((d) => !cancelado && setEstado(d))
      .catch(() => !cancelado && setEstado(null));
    return () => {
      cancelado = true;
    };
  }, []);

  // Reconsulta manual, disparada pelo botão "já coloquei".
  const consultar = useCallback(async () => {
    setVerificando(true);
    try {
      const r = await fetch("/api/terreno/");
      setEstado(await r.json());
    } catch {
      setEstado(null);
    } finally {
      setVerificando(false);
    }
  }, []);

  const dispensar = useCallback(() => {
    try {
      localStorage.setItem(CHAVE_DISPENSA, "1");
    } catch {
      /* modo privado: a dispensa vale só nesta sessão */
    }
    setDispensado(true);
  }, []);

  // O aviso só aparece quando o terreno não está pronto e a pessoa ainda não
  // decidiu. Se o dado aparecer depois, o mapa liga o relevo sozinho.
  const mostrarAviso = estado !== null && estado.estado !== "pronto" && !dispensado;

  return { estado, verificando, consultar, dispensar, mostrarAviso };
}

/**
 * Liga ou desliga o relevo.
 *
 * Sem terreno o Cesium desenha o elipsoide liso — o Recife fica achatado, sem os
 * morros de Casa Amarela e Dois Irmãos.
 */
export function useTerreno(
  viewerRef: React.RefObject<Cesium.Viewer | null>,
  pronto: boolean,
  url: string | null,
  ativo: boolean,
) {
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!pronto || !viewer || viewer.isDestroyed()) return;

    let cancelado = false;

    async function aplicar() {
      if (!viewer) return;
      if (!ativo || !url) {
        viewer.terrainProvider = new Cesium.EllipsoidTerrainProvider();
        viewer.scene.globe.enableLighting = false;
        return;
      }
      try {
        const provedor = await Cesium.CesiumTerrainProvider.fromUrl(url, {
          requestVertexNormals: true,
        });
        if (!cancelado && !viewer.isDestroyed()) {
          viewer.terrainProvider = provedor;
          // A luz não segue o relógio da cena: se o Recife caísse no lado
          // noturno, a imagem de fundo ficaria preta e pareceria ter sumido.
          // Uma luz fixa e oblíqua marca as encostas sem escurecer nada.
          viewer.scene.light = new Cesium.DirectionalLight({
            direction: new Cesium.Cartesian3(0.35, -0.5, -0.79),
          });
          viewer.scene.globe.enableLighting = true;
          console.info("terreno do PE3D ativo");
        }
      } catch (e) {
        // Falha comum: o servidor devolve o index.html no lugar do layer.json,
        // com HTTP 200. O Cesium não reclama sozinho — daí o log explícito.
        console.error("terreno indisponível:", e);
      }
    }

    void aplicar();
    return () => {
      cancelado = true;
    };
  }, [viewerRef, pronto, url, ativo]);
}
