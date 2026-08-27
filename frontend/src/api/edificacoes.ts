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
  cota_terreno_pcr: string | null;
  declividade_pct: string | null;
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
