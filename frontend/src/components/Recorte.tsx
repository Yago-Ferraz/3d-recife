import type { ResumoRecorte } from "../api/edificacoes";

function n(v: number | null, sufixo = "", casas = 0) {
  if (v === null || v === undefined) return "—";
  return v.toLocaleString("pt-BR", { maximumFractionDigits: casas }) + sufixo;
}

interface Props {
  resumo: ResumoRecorte | null;
  carregando: boolean;
  onFechar: () => void;
}

export function Recorte({ resumo, carregando, onFechar }: Props) {
  if (carregando) {
    return (
      <aside className="recorte">
        <p className="aviso">Analisando a área…</p>
      </aside>
    );
  }
  if (!resumo) return null;

  if (resumo.erro) {
    return (
      <aside className="recorte">
        <button className="fechar" type="button" onClick={onFechar} aria-label="Fechar">×</button>
        <p className="aviso">{resumo.erro}</p>
      </aside>
    );
  }

  // A resposta pode vir sem os blocos se a consulta falhar no meio; sem estes
  // padrões, desestruturar um null derruba a árvore inteira do React e a tela
  // fica em branco.
  const e = resumo.edificacoes ?? ({ total: 0 } as ResumoRecorte["edificacoes"]);
  const i = resumo.iptu ?? ({ total: 0 } as ResumoRecorte["iptu"]);
  const decadas = i.por_decada ?? [];
  const maiorDecada = Math.max(1, ...decadas.map((d) => d.n));

  return (
    <aside className="recorte">
      <button className="fechar" type="button" onClick={onFechar} aria-label="Fechar">×</button>
      <h2>Área selecionada</h2>
      <p className="sub">{n(resumo.area_km2, " km²", 3)}</p>

      <section>
        <h3>Construções <em>medidas por LiDAR</em></h3>
        <dl>
          <div><dt>Edificações</dt><dd>{n(e.total)}</dd></div>
          <div><dt>Área construída</dt><dd>{n(e.area_construida, " m²")}</dd></div>
          <div><dt>Altura mediana</dt><dd>{n(e.altura_mediana, " m", 1)}</dd></div>
          <div><dt>Mais alta</dt><dd>{n(e.altura_maxima, " m", 1)}</dd></div>
          <div><dt>Acima de 30 m</dt><dd>{n(e.acima_de_30m)}</dd></div>
          <div><dt>Declividade</dt><dd>{n(e.declividade, "%", 1)}</dd></div>
          <div className="destaque">
            <dt>Com lote cadastrado</dt>
            <dd>{n(e.pct_cadastrado, "%", 1)}</dd>
          </div>
        </dl>
      </section>

      <section>
        <h3>Cadastro fiscal <em>IPTU</em></h3>
        {i.total === 0 ? (
          <p className="aviso pequeno">Nenhum imóvel do IPTU nesta área.</p>
        ) : (
          <>
            <dl>
              <div><dt>Imóveis</dt><dd>{n(i.total)}</dd></div>
              <div><dt>Ano mediano</dt><dd>{i.ano_mediano ?? "—"}</dd></div>
              <div><dt>Mais antigo</dt><dd>{i.ano_mais_antigo ?? "—"}</dd></div>
              <div><dt>Área média</dt><dd>{n(i.area_media, " m²")}</dd></div>
              <div><dt>Valor do m²</dt><dd>R$ {n(i.valor_m2_medio)}</dd></div>
            </dl>

            {(i.usos?.length ?? 0) > 0 && (
              <ul className="usos">
                {i.usos!.map((u) => (
                  <li key={u.uso}>
                    <span>{u.uso.toLowerCase()}</span>
                    <b>{n(u.n)}</b>
                  </li>
                ))}
              </ul>
            )}

            {decadas.length > 1 && (
              <div className="decadas">
                <span className="rotulo">Construção por década</span>
                <div className="barras">
                  {decadas.map((d) => (
                    <div key={d.decada} title={`${d.decada}: ${d.n} imóveis`}>
                      <i style={{ height: `${(d.n / maiorDecada) * 100}%` }} />
                      <small>{String(d.decada).slice(2)}</small>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <p className="nota">
        As duas fontes contam coisas diferentes: o LiDAR conta telhados, o IPTU conta
        unidades tributáveis. Um prédio de apartamentos é uma edificação e dezenas de
        lançamentos.
      </p>
    </aside>
  );
}
