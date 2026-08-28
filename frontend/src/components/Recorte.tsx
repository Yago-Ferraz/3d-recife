import type { ResumoRecorte } from "../api/edificacoes";

function n(v: number | null | undefined, sufixo = "", casas = 0) {
  if (v === null || v === undefined) return "—";
  return v.toLocaleString("pt-BR", { maximumFractionDigits: casas }) + sufixo;
}

function reais(v: number | null | undefined) {
  if (v === null || v === undefined) return "—";
  if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  return `R$ ${v.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
}

/** Barra proporcional para distribuições categóricas. */
function Distribuicao({ itens }: { itens: Array<{ rotulo: string; n: number }> }) {
  const total = itens.reduce((s, i) => s + i.n, 0) || 1;
  return (
    <ul className="distribuicao">
      {itens.map((i) => (
        <li key={i.rotulo}>
          <div className="linha">
            <span>{i.rotulo.toLowerCase()}</span>
            <b>{Math.round((i.n / total) * 100)}%</b>
          </div>
          <i style={{ width: `${(i.n / total) * 100}%` }} />
        </li>
      ))}
    </ul>
  );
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

  const e = resumo.edificacoes ?? ({ total: 0 } as ResumoRecorte["edificacoes"]);
  const i = resumo.iptu ?? ({ total: 0 } as ResumoRecorte["iptu"]);
  const decadas = i.por_decada ?? [];
  const maiorDecada = Math.max(1, ...decadas.map((d) => d.n));
  const densidade = resumo.area_km2 ? Math.round(e.total / resumo.area_km2) : null;

  return (
    <aside className="recorte">
      <button className="fechar" type="button" onClick={onFechar} aria-label="Fechar">×</button>
      <h2>Área selecionada</h2>
      <p className="sub">{n(resumo.area_km2, " km²", 2)}</p>

      <div className="cartoes">
        <div>
          <strong>{n(e.total)}</strong>
          <span>construções</span>
        </div>
        <div>
          <strong>{n(i.total)}</strong>
          <span>imóveis no IPTU</span>
        </div>
        <div>
          <strong>{n(e.altura_mediana, "", 1)}<em> m</em></strong>
          <span>altura mediana</span>
        </div>
        <div>
          <strong>{reais(i.valor_m2_mediano)}</strong>
          <span>por m² construído</span>
        </div>
      </div>

      <section>
        <h3>Construções <em>LiDAR</em></h3>
        <dl>
          <div><dt>Área construída</dt><dd>{n(e.area_construida, " m²")}</dd></div>
          <div><dt>Densidade</dt><dd>{n(densidade, "/km²")}</dd></div>
          <div><dt>Mais alta</dt><dd>{n(e.altura_maxima, " m", 1)}</dd></div>
          <div><dt>Acima de 30 m</dt><dd>{n(e.acima_de_30m)}</dd></div>
          <div><dt>Declividade</dt><dd>{n(e.declividade, "%", 1)}</dd></div>
          <div className="destaque">
            <dt>Com lote cadastrado</dt>
            <dd>{n(e.pct_cadastrado, "%", 1)}</dd>
          </div>
        </dl>
      </section>

      {i.total === 0 ? (
        <section>
          <h3>Cadastro fiscal</h3>
          <p className="aviso pequeno">Nenhum imóvel do IPTU nesta área.</p>
        </section>
      ) : (
        <>
          <section>
            <h3>Mercado <em>valores do IPTU</em></h3>
            <dl>
              <div><dt>Mediana do m²</dt><dd>{reais(i.valor_m2_mediano)}</dd></div>
              <div><dt>Imóvel típico</dt><dd>{reais(i.valor_total_medio)}</dd></div>
              <div><dt>Estoque na área</dt><dd>{reais(i.valor_estoque)}</dd></div>
              <div><dt>Carga do IPTU</dt><dd>{n(i.carga_iptu_pct, "% a.a.", 2)}</dd></div>
              <div><dt>Construídos em 10 anos</dt><dd>{n(i.construidos_10a)}</dd></div>
              <div><dt>IPTU médio</dt><dd>{reais(i.iptu_medio)}</dd></div>
              <div className="destaque"><dt>IPTU da área</dt><dd>{reais(i.iptu_total)}</dd></div>
            </dl>

            {i.valor_m2_p10 !== null && i.valor_m2_p90 !== null && (
              <div className="faixa">
                <span className="rotulo">Faixa de preço do m²</span>
                <div className="escala">
                  <span>{reais(i.valor_m2_p10)}</span>
                  <i />
                  <span>{reais(i.valor_m2_p90)}</span>
                </div>
                <small>80% dos imóveis estão nesta faixa</small>
              </div>
            )}
          </section>

          <section>
            <h3>Imóveis</h3>
            <dl>
              <div><dt>Área mediana</dt><dd>{n(i.area_mediana, " m²")}</dd></div>
              <div><dt>Idade média</dt><dd>{n(i.idade_media, " anos")}</dd></div>
              <div><dt>Mais antigo</dt><dd>{i.ano_mais_antigo ?? "—"}</dd></div>
              <div><dt>Mais recente</dt><dd>{i.ano_recente ?? "—"}</dd></div>
              {(i.pct_precario ?? 0) > 0 && (
                <div className="alerta">
                  <dt>Habitação precária</dt>
                  <dd>{n(i.pct_precario, "%", 1)}</dd>
                </div>
              )}
            </dl>

            {(i.tipos?.length ?? 0) > 0 && (
              <Distribuicao itens={i.tipos!.map((t) => ({ rotulo: t.tipo, n: t.n }))} />
            )}
          </section>

          <section>
            <h3>Padrão construtivo</h3>
            {(i.padroes?.length ?? 0) > 0 && (
              <Distribuicao itens={i.padroes!.map((p) => ({ rotulo: p.padrao, n: p.n }))} />
            )}
            {(i.valor_por_padrao?.length ?? 0) > 0 && (
              <dl className="compacta">
                {i.valor_por_padrao!.map((v) => (
                  <div key={v.padrao}>
                    <dt>{v.padrao}</dt>
                    <dd>{reais(v.valor_m2)}<em> /m²</em></dd>
                  </div>
                ))}
              </dl>
            )}
          </section>

          <section>
            <h3>Uso</h3>
            {(i.usos?.length ?? 0) > 0 && (
              <Distribuicao
                itens={i.usos!.map((u) => ({
                  rotulo: u.uso.replace(" COM LIXO ORGANICO", " (c/ lixo org.)")
                    .replace(" SEM LIXO ORGANICO", " (s/ lixo org.)"),
                  n: u.n,
                }))}
              />
            )}
          </section>

          {decadas.length > 1 && (
            <section>
              <h3>Quando foi construído</h3>
              <div className="barras">
                {decadas.map((d) => (
                  <div key={d.decada} title={`${d.decada}: ${d.n.toLocaleString("pt-BR")} imóveis`}>
                    <i style={{ height: `${(d.n / maiorDecada) * 100}%` }} />
                    <small>{String(d.decada).slice(2)}</small>
                  </div>
                ))}
              </div>
              <p className="legenda-barras">
                Pico em {decadas.reduce((a, b) => (b.n > a.n ? b : a)).decada}
              </p>
            </section>
          )}

          {(i.valor_por_decada?.length ?? 0) > 1 && (
            <section>
              <h3>Valor do m² por época <em>construção</em></h3>
              <ul className="serie">
                {i.valor_por_decada!.map((v) => {
                  const maior = Math.max(...i.valor_por_decada!.map((x) => x.valor_m2));
                  return (
                    <li key={v.decada}>
                      <span>{v.decada}</span>
                      <i style={{ width: `${(v.valor_m2 / maior) * 100}%` }} />
                      <b>{reais(v.valor_m2)}</b>
                    </li>
                  );
                })}
              </ul>
              <p className="legenda-barras">
                Área média das unidades caiu de {n(i.valor_por_decada![0].area, " m²")} para{" "}
                {n(i.valor_por_decada![i.valor_por_decada!.length - 1].area, " m²")}
              </p>
            </section>
          )}
        </>
      )}

      <p className="nota">
        As duas fontes contam coisas diferentes: o LiDAR conta telhados, o IPTU conta
        unidades tributáveis. Um prédio de apartamentos é uma edificação e dezenas de
        lançamentos — por isso os totais não se comparam diretamente.
      </p>
    </aside>
  );
}
