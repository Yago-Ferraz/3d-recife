import { CAMADAS_BASE } from "../cesium/camadasBase";
import type { EstadoTerreno } from "../cesium/useTerreno";
import type { Estatisticas, Modo } from "../cesium/useEdificacoes";

const LIMITES = [1000, 4000, 10000, 25000];

const LEGENDA = [
  { cor: "#d62828", texto: "acima de 80 m" },
  { cor: "#f77f00", texto: "30 a 80 m" },
  { cor: "#fcbf49", texto: "12 a 30 m" },
  { cor: "#8ecae6", texto: "até 12 m" },
];

interface Props {
  mostrar: boolean;
  onMostrar: (v: boolean) => void;
  limite: number;
  onLimite: (v: number) => void;
  stats: Estatisticas | null;
  carregando: boolean;
  camadaBase: string;
  onCamadaBase: (id: string) => void;
  modo: Modo;
  onModo: (m: Modo) => void;
  terreno: EstadoTerreno | null;
  terrenoAtivo: boolean;
  onTerreno: (v: boolean) => void;
}

export function Painel({
  mostrar,
  onMostrar,
  limite,
  onLimite,
  stats,
  carregando,
  camadaBase,
  onCamadaBase,
  modo,
  onModo,
  terreno,
  terrenoAtivo,
  onTerreno,
}: Props) {
  return (
    <aside className="painel">
      <h1>Recife 3D</h1>

      <section>
        <div className="grupo primeiro">
          <span className="rotulo">Imagem de fundo</span>
          <div className="opcoes">
            {CAMADAS_BASE.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`opcao ${c.id === camadaBase ? "ativa" : ""}`}
                onClick={() => onCamadaBase(c.id)}
              >
                {c.nome}
              </button>
            ))}
          </div>
        </div>

        <label className="chave">
          <input type="checkbox" checked={mostrar} onChange={(e) => onMostrar(e.target.checked)} />
          <span>Mostrar edificações</span>
        </label>

        <div className="grupo">
          <span className="rotulo">Detalhe</span>
          <div className="opcoes">
            <button
              type="button"
              className={`opcao ${modo === "caixas" ? "ativa" : ""}`}
              onClick={() => onModo("caixas")}
            >
              Caixas
            </button>
            <button
              type="button"
              className={`opcao ${modo === "pavimentos" ? "ativa" : ""}`}
              onClick={() => onModo("pavimentos")}
              title="Empilha o contorno de cada andar, revelando os recuos"
            >
              Por pavimento
            </button>
          </div>
        </div>

        <div className="grupo">
          <span className="rotulo">Fonte</span>
          <div className="opcoes">
            <button className="opcao ativa" type="button">
              PostGIS ao vivo
            </button>
            <button className="opcao" type="button" disabled title="Disponível quando os tiles forem gerados">
              3D Tiles
            </button>
          </div>
        </div>

        <div className="grupo">
          <span className="rotulo">Relevo</span>
          <label className={`chave ${terreno?.estado !== "pronto" ? "desabilitada" : ""}`}>
            <input
              type="checkbox"
              checked={terrenoAtivo}
              disabled={terreno?.estado !== "pronto"}
              onChange={(e) => onTerreno(e.target.checked)}
            />
            <span>Terreno do PE3D</span>
          </label>
          {terreno && terreno.estado !== "pronto" && (
            <p className="aviso pequeno">{terreno.detalhe}</p>
          )}
        </div>

        <div className="grupo">
          <span className="rotulo">Limite por consulta</span>
          <select value={limite} onChange={(e) => onLimite(Number(e.target.value))}>
            {LIMITES.map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString("pt-BR")} prédios
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="medidor">
        <span className="rotulo">Desempenho {carregando && <em>buscando…</em>}</span>
        {stats?.foraDeAlcance ? (
          <p className="aviso">Aproxime a câmera para carregar as edificações.</p>
        ) : stats ? (
          <table>
            <tbody>
              <tr>
                <th>Desenhados</th>
                <td>{stats.desenhados.toLocaleString("pt-BR")}</td>
              </tr>
              <tr>
                <th>Busca</th>
                <td>{stats.msBusca} ms</td>
              </tr>
              <tr>
                <th>Desenho</th>
                <td className={stats.msDesenho > 500 ? "ruim" : undefined}>{stats.msDesenho} ms</td>
              </tr>
              <tr>
                <th>Resposta</th>
                <td>{(stats.bytes / 1024 / 1024).toFixed(2)} MB</td>
              </tr>
            </tbody>
          </table>
        ) : (
          <p className="aviso">—</p>
        )}
      </section>

      <section className="legenda">
        {LEGENDA.map((l) => (
          <div key={l.cor}>
            <i style={{ background: l.cor }} />
            {l.texto}
          </div>
        ))}
      </section>

      <p className="credito">Dados: Prefeitura do Recife (ODbL) · Imagem: OpenStreetMap</p>
    </aside>
  );
}
