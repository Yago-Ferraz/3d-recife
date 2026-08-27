import { useMemo, useRef } from "react";
import { useCamadaBase } from "../cesium/useCamadaBase";
import { useCesiumViewer } from "../cesium/useCesiumViewer";
import { useEdificacoes, type Estatisticas } from "../cesium/useEdificacoes";
import { useSelecao } from "../cesium/useSelecao";

interface Props {
  mostrarEdificacoes: boolean;
  limite: number;
  onEstatisticas: (s: Estatisticas | null) => void;
  onCarregando: (b: boolean) => void;
  onSelecionar: (id: number | null) => void;
  camadaBase: string;
}

export function Mapa(props: Props) {
  const container = useRef<HTMLDivElement>(null);
  const { viewerRef, pronto } = useCesiumViewer(container);

  const opcoes = useMemo(
    () => ({
      ativo: props.mostrarEdificacoes,
      limite: props.limite,
      onEstatisticas: props.onEstatisticas,
      onCarregando: props.onCarregando,
    }),
    [props.mostrarEdificacoes, props.limite, props.onEstatisticas, props.onCarregando],
  );

  useCamadaBase(viewerRef, pronto, props.camadaBase);
  useEdificacoes(viewerRef, pronto, opcoes);
  useSelecao(viewerRef, pronto, props.onSelecionar);

  return <div ref={container} className="mapa" />;
}
