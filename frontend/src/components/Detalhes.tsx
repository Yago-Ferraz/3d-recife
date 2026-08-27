import { useEffect, useState } from "react";
import { buscarEdificacao, type Edificacao } from "../api/edificacoes";

function num(v: string | null, sufixo = "") {
  if (v === null) return "—";
  return `${Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}${sufixo}`;
}

/** Renderizado com key={id}: o React recria o painel a cada prédio, então o
 *  estado já nasce limpo e não é preciso zerá-lo à mão. */
export function Detalhes({ id, onFechar }: { id: number; onFechar: () => void }) {
  const [dados, setDados] = useState<Edificacao | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let cancelado = false;
    buscarEdificacao(id)
      .then((d) => !cancelado && setDados(d))
      .catch(() => !cancelado && setErro(true));
    return () => {
      cancelado = true;
    };
  }, [id]);

  // Chave com menos de 14 dígitos significa lote = 0: o imóvel existe
  // fisicamente mas não está no cadastro de lotes da Prefeitura.
  const semLote = dados !== null && dados.dsqfl.length < 14;

  // Quanto a cota amostrada no MDT do PE3D difere da que a Prefeitura publicou.
  const correcao =
    dados?.cota_terreno_pcr != null
      ? Number(dados.cota_terreno) - Number(dados.cota_terreno_pcr)
      : null;

  return (
    <aside className="detalhes">
      <button className="fechar" type="button" onClick={onFechar} aria-label="Fechar">
        ×
      </button>

      {erro ? (
        <p className="aviso">Não foi possível carregar.</p>
      ) : !dados ? (
        <p className="aviso">Carregando…</p>
      ) : (
        <>
          <h2>{dados.endereco ?? (semLote ? "Imóvel sem lote cadastrado" : "Endereço não disponível")}</h2>
          <p className="sub">{dados.bairro ?? "bairro não identificado"}</p>

          <dl>
            <div>
              <dt>Altura</dt>
              <dd>{num(dados.altura_m, " m")}</dd>
            </div>
            <div>
              <dt>Pavimentos</dt>
              <dd>{dados.pavimentos ?? "—"}</dd>
            </div>
            <div>
              <dt>Área construída</dt>
              <dd>{num(dados.area_m2, " m²")}</dd>
            </div>
            <div>
              <dt>Cota do terreno</dt>
              <dd>{num(dados.cota_terreno, " m")}</dd>
            </div>
            {correcao !== null && Math.abs(correcao) >= 0.01 && (
              <div className="correcao">
                <dt>Correção pelo LiDAR</dt>
                <dd title={`O cadastro dizia ${dados.cota_terreno_pcr} m`}>
                  {correcao > 0 ? "+" : ""}
                  {correcao.toFixed(2)} m
                </dd>
              </div>
            )}
            {dados.declividade_pct !== null && (
              <div>
                <dt>Declividade do lote</dt>
                <dd>{num(dados.declividade_pct, "%")}</dd>
              </div>
            )}
            <div>
              <dt>Cota do topo</dt>
              <dd>{num(dados.cota_topo, " m")}</dd>
            </div>
          </dl>

          <p className="chave">Inscrição {dados.dsqfl}</p>

          <p className="nota">
            Altura medida por LiDAR.{" "}
            {semLote
              ? "Este imóvel não tem lote no cadastro municipal, então endereço e pavimentos não existem para ele."
              : "Pavimentos vêm do cadastro do lote e descrevem a construção mais alta dele — não necessariamente esta."}
          </p>
        </>
      )}
    </aside>
  );
}
