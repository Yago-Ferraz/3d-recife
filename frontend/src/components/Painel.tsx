import { CAMADAS_BASE } from "../cesium/camadasBase";
import type { Estatisticas, Modo } from "../cesium/useEdificacoes";
import type { EstatisticasTiles, Fonte } from "../cesium/useTiles3D";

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
  fonte: Fonte;
  onFonte: (f: Fonte) => void;
  statsTiles: EstatisticasTiles | null;
  detalhe: number;
  onDetalhe: (d: number) => void;
  desenhando: boolean;
  vertices: number;
  temArea: boolean;
  onDesenhar: () => void;
  onCancelarDesenho: () => void;
  onPesquisar: () => void;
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
  fonte,
  onFonte,
  statsTiles,
  detalhe,
  onDetalhe,
  desenhando,
  vertices,
  temArea,
  onDesenhar,
  onCancelarDesenho,
  onPesquisar,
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

        {fonte === "tiles3d" && (
          <div className="grupo">
            <span className="rotulo">Detalhe dos tiles</span>
            <select value={detalhe} onChange={(e) => onDetalhe(Number(e.target.value))}>
              <option value={8}>Máximo (pesado)</option>
              <option value={16}>Alto</option>
              <option value={32}>Equilibrado</option>
              <option value={64}>Leve</option>
              <option value={128}>Mínimo (rápido)</option>
            </select>
          </div>
        )}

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
            <button
              type="button"
              className={`opcao ${fonte === "postgis" ? "ativa" : ""}`}
              onClick={() => onFonte("postgis")}
              title="Consulta o banco a cada movimento da câmera"
            >
              PostGIS ao vivo
            </button>
            <button
              type="button"
              className={`opcao ${fonte === "tiles3d" ? "ativa" : ""}`}
              onClick={() => onFonte("tiles3d")}
              title="Malha pré-calculada, servida como arquivo estático"
            >
              3D Tiles
            </button>
          </div>
        </div>


        <div className="grupo">
          <span className="rotulo">Analisar área</span>
          {desenhando || temArea ? (
            <>
              <p className="aviso pequeno">
                {desenhando
                  ? vertices < 3
                    ? `Clique no mapa para marcar os cantos (${vertices}/3 mínimo).`
                    : `${vertices} pontos. Clique duplo fecha a área.`
                  : `Área com ${vertices} pontos pronta.`}
              </p>
              <div className="opcoes">
                <button
                  type="button"
                  className="opcao principal"
                  onClick={onPesquisar}
                  disabled={vertices < 3}
                >
                  Pesquisar
                </button>
                <button type="button" className="opcao" onClick={onCancelarDesenho}>
                  Cancelar
                </button>
              </div>
            </>
          ) : (
            <button type="button" className="opcao largo" onClick={onDesenhar}>
              Desenhar polígono
            </button>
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
        {fonte === "tiles3d" ? (
          statsTiles ? (
            <table>
              <tbody>
                <tr>
                  <th>Tiles baixados</th>
                  <td>{statsTiles.tilesCarregados.toLocaleString("pt-BR")}</td>
                </tr>
                <tr>
                  <th>Na memória</th>
                  <td>{(statsTiles.bytes / 1024 / 1024).toFixed(1)} MB</td>
                </tr>
                <tr>
                  <th>Até estabilizar</th>
                  <td>{statsTiles.msCarga} ms</td>
                </tr>
                <tr>
                  <th>Consultas ao banco</th>
                  <td>0</td>
                </tr>
              </tbody>
            </table>
          ) : (
            <p className="aviso pequeno">Carregando os tiles…</p>
          )
        ) : stats?.foraDeAlcance ? (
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
