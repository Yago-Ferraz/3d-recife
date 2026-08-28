import { useEffect, useMemo, useRef } from "react";
import { useCamadaBase } from "../cesium/useCamadaBase";
import { useCesiumViewer } from "../cesium/useCesiumViewer";
import { useDesenho, type Poligono } from "../cesium/useDesenho";
import { useEdificacoes, type Estatisticas, type Modo } from "../cesium/useEdificacoes";
import { useSelecao } from "../cesium/useSelecao";
import { useTiles3D, type EstatisticasTiles, type Fonte } from "../cesium/useTiles3D";

interface Props {
  mostrarEdificacoes: boolean;
  modo: Modo;
  limite: number;
  onEstatisticas: (s: Estatisticas | null) => void;
  onCarregando: (b: boolean) => void;
  onSelecionar: (id: number | null) => void;
  camadaBase: string;
  fonte: Fonte;
  detalhe: number;
  onEstatisticasTiles: (s: EstatisticasTiles | null) => void;
  desenhando: boolean;
  limparDesenho: number;
  onFecharArea: (p: Poligono) => void;
  onVertices: (v: Poligono) => void;
}

export function Mapa(props: Props) {
  const container = useRef<HTMLDivElement>(null);
  const { viewerRef, pronto } = useCesiumViewer(container);

  const opcoes = useMemo(
    () => ({
      // Só uma fonte por vez: as duas juntas desenhariam a cidade duplicada.
      ativo: props.mostrarEdificacoes && props.fonte === "postgis",
      modo: props.modo,
      limite: props.limite,
      onEstatisticas: props.onEstatisticas,
      onCarregando: props.onCarregando,
    }),
    [
      props.mostrarEdificacoes,
      props.fonte,
      props.modo,
      props.limite,
      props.onEstatisticas,
      props.onCarregando,
    ],
  );

  useCamadaBase(viewerRef, pronto, props.camadaBase);
  useEdificacoes(viewerRef, pronto, opcoes);
  useSelecao(viewerRef, pronto, props.onSelecionar);
  useTiles3D(
    viewerRef,
    pronto,
    props.mostrarEdificacoes && props.fonte === "tiles3d",
    props.detalhe,
    props.onEstatisticasTiles,
  );

  const { vertices, limpar } = useDesenho(viewerRef, pronto, props.desenhando, props.onFecharArea);

  // O App pede a limpeza explicitamente (botão Cancelar / novo desenho).
  const pedirLimpeza = props.limparDesenho;
  useEffect(() => {
    if (pedirLimpeza) limpar();
  }, [pedirLimpeza, limpar]);

  // Repassa a contagem para o painel poder habilitar o botão de pesquisar.
  const avisar = props.onVertices;
  useEffect(() => avisar(vertices), [vertices, avisar]);

  return <div ref={container} className="mapa" />;
}
