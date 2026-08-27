import { useCallback, useState } from "react";
import { CAMADA_PADRAO } from "./cesium/camadasBase";
import type { Estatisticas, Modo } from "./cesium/useEdificacoes";
import { useEstadoTerreno } from "./cesium/useTerreno";
import { AvisoTerreno } from "./components/AvisoTerreno";
import { Detalhes } from "./components/Detalhes";
import { Mapa } from "./components/Mapa";
import { Painel } from "./components/Painel";

export default function App() {
  const [mostrar, setMostrar] = useState(true);
  const [limite, setLimite] = useState(4000);
  const [stats, setStats] = useState<Estatisticas | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const [camadaBase, setCamadaBase] = useState(CAMADA_PADRAO.id);
  const [modo, setModo] = useState<Modo>("caixas");
  const [terrenoAtivo, setTerrenoAtivo] = useState(true);
  const { estado: terreno, verificando, consultar, dispensar, mostrarAviso } =
    useEstadoTerreno();

  const onEstatisticas = useCallback((s: Estatisticas | null) => setStats(s), []);
  const onCarregando = useCallback((b: boolean) => setCarregando(b), []);
  const onSelecionar = useCallback((id: number | null) => setSelecionado(id), []);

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
        terrenoUrl={terreno?.url ?? null}
        terrenoAtivo={terrenoAtivo}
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
        terreno={terreno}
        terrenoAtivo={terrenoAtivo}
        onTerreno={setTerrenoAtivo}
      />
      {selecionado !== null && (
        <Detalhes key={selecionado} id={selecionado} onFechar={() => setSelecionado(null)} />
      )}
      {mostrarAviso && terreno && (
        <AvisoTerreno
          terreno={terreno}
          verificando={verificando}
          onVerificar={consultar}
          onDispensar={dispensar}
        />
      )}
    </>
  );
}
