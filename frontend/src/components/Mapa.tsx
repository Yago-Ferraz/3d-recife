import { useMemo, useRef } from "react";
import { useCamadaBase } from "../cesium/useCamadaBase";
import { useCesiumViewer } from "../cesium/useCesiumViewer";
import { useDesenho, type Poligono } from "../cesium/useDesenho";
import { useEdificacoes, type Estatisticas, type Modo } from "../cesium/useEdificacoes";
import { useSelecao } from "../cesium/useSelecao";

interface Props {
  mostrarEdificacoes: boolean;
  modo: Modo;
  limite: number;
  onEstatisticas: (s: Estatisticas | null) => void;
  onCarregando: (b: boolean) => void;
  onSelecionar: (id: number | null) => void;
  camadaBase: string;
  desenhando: boolean;
  onDesenhoPronto: (p: Poligono) => void;
}

export function Mapa(props: Props) {
  const container = useRef<HTMLDivElement>(null);
  const { viewerRef, pronto } = useCesiumViewer(container);

  const opcoes = useMemo(
    () => ({
      ativo: props.mostrarEdificacoes,
      modo: props.modo,
      limite: props.limite,
      onEstatisticas: props.onEstatisticas,
      onCarregando: props.onCarregando,
    }),
    [props.mostrarEdificacoes, props.modo, props.limite, props.onEstatisticas, props.onCarregando],
  );

  useCamadaBase(viewerRef, pronto, props.camadaBase);
  useEdificacoes(viewerRef, pronto, opcoes);
  useSelecao(viewerRef, pronto, props.onSelecionar);
  useDesenho(viewerRef, pronto, props.desenhando, props.onDesenhoPronto);

  return <div ref={container} className="mapa" />;
}
