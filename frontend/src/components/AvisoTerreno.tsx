import type { EstadoTerreno } from "../cesium/useTerreno";

interface Props {
  terreno: EstadoTerreno;
  verificando: boolean;
  onVerificar: () => void;
  onDispensar: () => void;
}

export function AvisoTerreno({ terreno, verificando, onVerificar, onDispensar }: Props) {
  const faltaProcessar = terreno.estado !== "ausente";

  return (
    <div className="cobertura">
      <section className="aviso-terreno">
        <h2>O relevo do Recife está faltando</h2>
        <p className="motivo">{terreno.por_que}</p>

        {faltaProcessar ? (
          <>
            <p className="destaque">{terreno.detalhe}</p>
            <p className="passo-unico">
              Rode <code>make terreno &amp;&amp; make cotas</code> e clique em verificar.
            </p>
          </>
        ) : (
          <>
            <a className="portal" href={terreno.portal} target="_blank" rel="noreferrer">
              Abrir o portal do PE3D ↗
            </a>
            <p className="escala">{terreno.escala} Download gratuito.</p>

            <ol>
              {terreno.instrucoes.map((passo, i) => (
                <li key={i} dangerouslySetInnerHTML={{ __html: passo }} />
              ))}
            </ol>
          </>
        )}

        <div className="acoes">
          <button type="button" className="principal" onClick={onVerificar} disabled={verificando}>
            {verificando ? "Verificando…" : "Já coloquei — verificar"}
          </button>
          <button type="button" className="secundario" onClick={onDispensar}>
            Seguir sem relevo
          </button>
        </div>

        <p className="rodape">
          Dá para seguir sem o terreno: os prédios aparecem sobre uma superfície lisa.
          A opção volta no painel, em Relevo.
        </p>
      </section>
    </div>
  );
}
