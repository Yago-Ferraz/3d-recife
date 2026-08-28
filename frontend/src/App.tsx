import { useCallback, useState } from "react";
import { analisarArea, type ResumoRecorte } from "./api/edificacoes";
import { CAMADA_PADRAO } from "./cesium/camadasBase";
import type { Poligono } from "./cesium/useDesenho";
import type { Estatisticas, Modo } from "./cesium/useEdificacoes";
import { Detalhes } from "./components/Detalhes";
import { Mapa } from "./components/Mapa";
import { Painel } from "./components/Painel";
import { Recorte } from "./components/Recorte";

export default function App() {
  const [mostrar, setMostrar] = useState(true);
  const [limite, setLimite] = useState(4000);
  const [stats, setStats] = useState<Estatisticas | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const [camadaBase, setCamadaBase] = useState(CAMADA_PADRAO.id);
  const [modo, setModo] = useState<Modo>("caixas");

  const [desenhando, setDesenhando] = useState(false);
  const [resumo, setResumo] = useState<ResumoRecorte | null>(null);
  const [analisando, setAnalisando] = useState(false);

  const onEstatisticas = useCallback((s: Estatisticas | null) => setStats(s), []);
  const onCarregando = useCallback((b: boolean) => setCarregando(b), []);
  const onSelecionar = useCallback((id: number | null) => setSelecionado(id), []);

  const onDesenhoPronto = useCallback(async (p: Poligono) => {
    setDesenhando(false);
    setAnalisando(true);
    try {
      setResumo(await analisarArea(p));
    } catch {
      setResumo(null);
    } finally {
      setAnalisando(false);
    }
  }, []);

  const desenhar = useCallback(() => {
    setResumo(null);
    setSelecionado(null);
    setDesenhando(true);
  }, []);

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
        desenhando={desenhando}
        onDesenhoPronto={onDesenhoPronto}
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
        desenhando={desenhando}
        onDesenhar={desenhar}
        onCancelarDesenho={() => setDesenhando(false)}
      />
      {selecionado !== null && (
        <Detalhes key={selecionado} id={selecionado} onFechar={() => setSelecionado(null)} />
      )}
      {(analisando || resumo) && (
        <Recorte resumo={resumo} carregando={analisando} onFechar={() => setResumo(null)} />
      )}
    </>
  );
}
