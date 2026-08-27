import * as Cesium from "cesium";

export interface CamadaBase {
  id: string;
  nome: string;
  criar: () => Cesium.ImageryProvider;
}

/** Imagens de fundo. Todas gratuitas e sem chave de API. */
export const CAMADAS_BASE: CamadaBase[] = [
  {
    id: "osm",
    nome: "Mapa",
    criar: () =>
      new Cesium.OpenStreetMapImageryProvider({
        url: "https://tile.openstreetmap.org/",
        credit: new Cesium.Credit("© OpenStreetMap contributors", true),
      }),
  },
  {
    id: "satelite",
    nome: "Satélite",
    criar: () =>
      // Serviço público de imagem da Esri. Note a ordem {z}/{y}/{x} — o padrão
      // ArcGIS inverte y e x em relação ao esquema XYZ comum.
      new Cesium.UrlTemplateImageryProvider({
        url: "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        maximumLevel: 19,
        credit: new Cesium.Credit("Imagem © Esri, Maxar, Earthstar Geographics", true),
      }),
  },
  {
    id: "claro",
    nome: "Claro",
    criar: () =>
      new Cesium.UrlTemplateImageryProvider({
        url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png",
        subdomains: ["a", "b", "c"],
        maximumLevel: 19,
        credit: new Cesium.Credit("© OpenStreetMap contributors © CARTO", true),
      }),
  },
  {
    id: "escuro",
    nome: "Escuro",
    criar: () =>
      new Cesium.UrlTemplateImageryProvider({
        url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
        subdomains: ["a", "b", "c"],
        maximumLevel: 19,
        credit: new Cesium.Credit("© OpenStreetMap contributors © CARTO", true),
      }),
  },
];

export const CAMADA_PADRAO = CAMADAS_BASE[0];
