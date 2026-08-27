import { useEffect, useRef } from "react";
import { useCesiumViewer } from "../cesium/useCesiumViewer";
import { useEdificacoes, type Estatisticas } from "../cesium/useEdificacoes";

interface Props {
  mostrarEdificacoes: boolean;
  limite: number;
  onEstatisticas: (s: Estatisticas | null) => void;
  onCarregando: (b: boolean) => void;
}

export function Mapa({ mostrarEdificacoes, limite, onEstatisticas, onCarregando }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const { viewerRef, pronto } = useCesiumViewer(container);
  const { stats, carregando } = useEdificacoes(viewerRef, pronto, mostrarEdificacoes, limite);

  useEffect(() => onEstatisticas(stats), [stats, onEstatisticas]);
  useEffect(() => onCarregando(carregando), [carregando, onCarregando]);

  return <div ref={container} className="mapa" />;
}
