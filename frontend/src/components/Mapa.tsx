import { useMemo, useRef } from "react";
import { useCamadaBase } from "../cesium/useCamadaBase";
import { useCesiumViewer } from "../cesium/useCesiumViewer";
import { useEdificacoes, type Estatisticas, type Modo } from "../cesium/useEdificacoes";
import { useSelecao } from "../cesium/useSelecao";
import { useTerreno } from "../cesium/useTerreno";

interface Props {
  mostrarEdificacoes: boolean;
  modo: Modo;
  limite: number;
  onEstatisticas: (s: Estatisticas | null) => void;
  onCarregando: (b: boolean) => void;
  onSelecionar: (id: number | null) => void;
  camadaBase: string;
  terrenoUrl: string | null;
  terrenoAtivo: boolean;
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
  useTerreno(viewerRef, pronto, props.terrenoUrl, props.terrenoAtivo);
  useEdificacoes(viewerRef, pronto, opcoes);
  useSelecao(viewerRef, pronto, props.onSelecionar);

  return <div ref={container} className="mapa" />;
}
