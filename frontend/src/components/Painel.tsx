import { useEffect, useState } from "react";

export function Painel() {
  const [total, setTotal] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/edificacoes/?limit=1")
      .then((r) => r.json())
      .then((d) => setTotal(d.count))
      .catch((e) => setErro(String(e)));
  }, []);

  return (
    <aside className="painel">
      <h1>Recife 3D</h1>
      <dl>
        <dt>Edificações no banco</dt>
        <dd>
          {erro ? <span className="erro">API sem resposta</span> : total?.toLocaleString("pt-BR") ?? "…"}
        </dd>
      </dl>
      <p className="credito">
        Dados: Prefeitura do Recife (ODbL) · Imagem: OpenStreetMap
      </p>
    </aside>
  );
}
