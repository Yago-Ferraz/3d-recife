import { useCallback, useState } from "react";
import type { Estatisticas } from "./cesium/useEdificacoes";
import { Detalhes } from "./components/Detalhes";
import { Mapa } from "./components/Mapa";
import { Painel } from "./components/Painel";

export default function App() {
  const [mostrar, setMostrar] = useState(true);
  const [limite, setLimite] = useState(4000);
  const [stats, setStats] = useState<Estatisticas | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [selecionado, setSelecionado] = useState<number | null>(null);

  const onEstatisticas = useCallback((s: Estatisticas | null) => setStats(s), []);
  const onCarregando = useCallback((b: boolean) => setCarregando(b), []);
  const onSelecionar = useCallback((id: number | null) => setSelecionado(id), []);

  return (
    <>
      <Mapa
        mostrarEdificacoes={mostrar}
        limite={limite}
        onEstatisticas={onEstatisticas}
        onCarregando={onCarregando}
        onSelecionar={onSelecionar}
      />
      <Painel
        mostrar={mostrar}
        onMostrar={setMostrar}
        limite={limite}
        onLimite={setLimite}
        stats={stats}
        carregando={carregando}
      />
      {selecionado !== null && (
        <Detalhes key={selecionado} id={selecionado} onFechar={() => setSelecionado(null)} />
      )}
    </>
  );
}
