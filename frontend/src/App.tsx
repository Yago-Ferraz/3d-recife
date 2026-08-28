import { useCallback, useState } from "react";
import { analisarArea, type ResumoRecorte } from "./api/edificacoes";
import { CAMADA_PADRAO } from "./cesium/camadasBase";
import type { Poligono } from "./cesium/useDesenho";
import type { Estatisticas, Modo } from "./cesium/useEdificacoes";
import type { EstatisticasTiles, Fonte } from "./cesium/useTiles3D";
import { Detalhes } from "./components/Detalhes";
import { Mapa } from "./components/Mapa";
import { Painel } from "./components/Painel";
import { LimiteErro } from "./components/LimiteErro";
import { Recorte } from "./components/Recorte";

export default function App() {
  const [mostrar, setMostrar] = useState(true);
  const [limite, setLimite] = useState(4000);
  const [stats, setStats] = useState<Estatisticas | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const [camadaBase, setCamadaBase] = useState(CAMADA_PADRAO.id);
  const [modo, setModo] = useState<Modo>("caixas");
  const [fonte, setFonte] = useState<Fonte>("postgis");
  const [detalhe, setDetalhe] = useState(32);
  const [statsTiles, setStatsTiles] = useState<EstatisticasTiles | null>(null);

  const [desenhando, setDesenhando] = useState(false);
  const [area, setArea] = useState<Poligono>([]);
  const [resumo, setResumo] = useState<ResumoRecorte | null>(null);
  const [analisando, setAnalisando] = useState(false);
  // Contador como comando: cada incremento manda o mapa apagar o desenho.
  const [limpezas, setLimpezas] = useState(0);

  const onEstatisticas = useCallback((s: Estatisticas | null) => setStats(s), []);
  const onCarregando = useCallback((b: boolean) => setCarregando(b), []);
  const onSelecionar = useCallback((id: number | null) => setSelecionado(id), []);
  const onEstatisticasTiles = useCallback((s: EstatisticasTiles | null) => setStatsTiles(s), []);
  const onVertices = useCallback((v: Poligono) => setArea(v), []);

  // Duplo clique encerra o desenho, mas não consulta: a busca só sai quando
  // você clicar em Pesquisar — dá para conferir a área antes.
  const onFecharArea = useCallback(() => setDesenhando(false), []);

  const desenhar = useCallback(() => {
    setResumo(null);
    setSelecionado(null);
    setArea([]);
    setLimpezas((n) => n + 1);
    setDesenhando(true);
  }, []);

  const cancelar = useCallback(() => {
    setDesenhando(false);
    setArea([]);
    setResumo(null);
    setLimpezas((n) => n + 1);
  }, []);

  const pesquisar = useCallback(async () => {
    if (area.length < 3) return;
    setDesenhando(false);
    setAnalisando(true);
    try {
      setResumo(await analisarArea(area));
    } catch (err) {
      console.error("falha ao analisar area:", err);
      setResumo({ erro: String(err) } as ResumoRecorte);
    } finally {
      setAnalisando(false);
    }
  }, [area]);

  return (
    <>
      <Mapa
        mostrarEdificacoes={mostrar}
        modo={modo}
        limite={limite}
        onEstatisticas={onEstatisticas}
        onCarregando={onCarregando}
        onSelecionar={onSelecionar}
        camadaBase={camadaBase}
        fonte={fonte}
        detalhe={detalhe}
        onEstatisticasTiles={onEstatisticasTiles}
        desenhando={desenhando}
        limparDesenho={limpezas}
        onFecharArea={onFecharArea}
        onVertices={onVertices}
      />
      <Painel
        mostrar={mostrar}
        onMostrar={setMostrar}
        limite={limite}
        onLimite={setLimite}
        stats={stats}
        carregando={carregando}
        camadaBase={camadaBase}
        onCamadaBase={setCamadaBase}
        modo={modo}
        onModo={setModo}
        fonte={fonte}
        onFonte={setFonte}
        statsTiles={statsTiles}
        detalhe={detalhe}
        onDetalhe={setDetalhe}
        desenhando={desenhando}
        vertices={area.length}
        temArea={area.length > 0}
        onDesenhar={desenhar}
        onCancelarDesenho={cancelar}
        onPesquisar={pesquisar}
      />
      {selecionado !== null && (
        <Detalhes key={selecionado} id={selecionado} onFechar={() => setSelecionado(null)} />
      )}
      {(analisando || resumo) && (
        <LimiteErro>
          <Recorte resumo={resumo} carregando={analisando} onFechar={() => setResumo(null)} />
        </LimiteErro>
      )}
    </>
  );
}
