export type Bbox = [oeste: number, sul: number, leste: number, norte: number];

export interface GeoJSONEdificacoes {
  type: "FeatureCollection";
  features: Array<{
    id: number;
    geometry: { type: "MultiPolygon"; coordinates: number[][][][] };
    properties: { h: number; z: number };
  }>;
}

export interface Edificacao {
  id: number;
  objectid: number;
  dsqfl: string;
  bairro: string | null;
  altura_m: string;
  cota_terreno: string;
  cota_topo: string;
  area_m2: string;
  endereco: string | null;
  pavimentos: number | null;
}

export async function buscarGeoJSON(bbox: Bbox, limite = 4000, signal?: AbortSignal) {
  const url = `/api/geojson/?bbox=${bbox.join(",")}&limite=${limite}`;
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`geojson ${r.status}`);
  return (await r.json()) as GeoJSONEdificacoes;
}

export async function buscarEdificacao(id: number) {
  const r = await fetch(`/api/edificacoes/${id}/`);
  if (!r.ok) throw new Error(`edificacao ${r.status}`);
  return (await r.json()) as Edificacao;
}

export interface RespostaPavimentos {
  pavimentos: Array<{
    geometry: { type: "MultiPolygon"; coordinates: number[][][][] };
    properties: { b: number; t: number; n: number };
  }>;
  caixas: Array<{
    id: number;
    geometry: { type: "MultiPolygon"; coordinates: number[][][][] };
    properties: { h: number; z: number };
  }>;
}

export async function buscarPavimentos(bbox: Bbox, limite = 8000, signal?: AbortSignal) {
  const r = await fetch(`/api/pavimentos/?bbox=${bbox.join(",")}&limite=${limite}`, { signal });
  if (!r.ok) throw new Error(`pavimentos ${r.status}`);
  return (await r.json()) as RespostaPavimentos;
}

export interface ResumoRecorte {
  area_km2: number;
  edificacoes: {
    total: number;
    area_construida: number | null;
    altura_media: number | null;
    altura_maxima: number | null;
    altura_mediana: number | null;
    acima_de_30m: number;
    pct_cadastrado: number | null;
    declividade: number | null;
  };
  iptu: {
    total: number;
    ano_mediano: number | null;
    ano_mais_antigo: number | null;
    ano_recente: number | null;
    idade_media: number | null;
    valor_m2_medio: number | null;
    valor_m2_mediano: number | null;
    valor_m2_p10: number | null;
    valor_m2_p90: number | null;
    area_media: number | null;
    area_mediana: number | null;
    valor_total_medio: number | null;
    iptu_medio: number | null;
    iptu_total: number | null;
    pct_apartamento: number | null;
    pct_precario: number | null;
    carga_iptu_pct: number | null;
    valor_estoque: number | null;
    construidos_10a: number | null;
    valor_por_padrao: Array<{ padrao: string; valor_m2: number; n: number }> | null;
    valor_por_decada: Array<{ decada: number; valor_m2: number; area: number }> | null;
    usos: Array<{ uso: string; n: number }> | null;
    padroes: Array<{ padrao: string; n: number }> | null;
    tipos: Array<{ tipo: string; n: number }> | null;
    por_decada: Array<{ decada: number; n: number }> | null;
  };
  erro?: string;
}

export async function analisarArea(coordenadas: [number, number][], signal?: AbortSignal) {
  // GeoJSON exige o anel fechado: primeiro ponto repetido no fim.
  const anel = [...coordenadas, coordenadas[0]];
  const r = await fetch("/api/recorte/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ geometry: { type: "Polygon", coordinates: [anel] } }),
    signal,
  });
  // O fetch não lança em 4xx/5xx. Sem isto, a mensagem de erro do servidor
  // chega como objeto e o painel a ignora — o usuário vê "nada aconteceu".
  const dados = (await r.json()) as ResumoRecorte;
  if (!r.ok && !dados.erro) dados.erro = `falha ${r.status}`;
  return dados;
}
