import { useCallback, useState } from "react";
import type { Estatisticas } from "./cesium/useEdificacoes";
import { Mapa } from "./components/Mapa";
import { Painel } from "./components/Painel";

export default function App() {
  const [mostrar, setMostrar] = useState(true);
  const [limite, setLimite] = useState(4000);
  const [stats, setStats] = useState<Estatisticas | null>(null);
  const [carregando, setCarregando] = useState(false);

  const onEstatisticas = useCallback((s: Estatisticas | null) => setStats(s), []);
  const onCarregando = useCallback((b: boolean) => setCarregando(b), []);

  return (
    <>
      <Mapa
        mostrarEdificacoes={mostrar}
        limite={limite}
        onEstatisticas={onEstatisticas}
        onCarregando={onCarregando}
      />
      <Painel
        mostrar={mostrar}
        onMostrar={setMostrar}
        limite={limite}
        onLimite={setLimite}
        stats={stats}
        carregando={carregando}
      />
    </>
  );
}
