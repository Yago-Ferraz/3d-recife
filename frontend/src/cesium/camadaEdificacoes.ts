import * as Cesium from "cesium";
import type { GeoJSONEdificacoes } from "../api/edificacoes";

const ESCALA: Array<[limite: number, cor: string]> = [
  [80, "#d62828"],
  [30, "#f77f00"],
  [12, "#fcbf49"],
  [0, "#8ecae6"],
];

function corPorAltura(h: number): Cesium.Color {
  const faixa = ESCALA.find(([limite]) => h > limite) ?? ESCALA[ESCALA.length - 1];
  return Cesium.Color.fromCssColorString(faixa[1]).withAlpha(0.95);
}

/** Camada de edificações desenhada com a API de Entity do Cesium. */
export function criarCamadaEdificacoes(viewer: Cesium.Viewer) {
  const fonte = new Cesium.CustomDataSource("edificacoes");
  viewer.dataSources.add(fonte);

  return {
    /** Substitui o conteúdo da camada. Devolve quantas entidades foram criadas. */
    desenhar(geojson: GeoJSONEdificacoes): number {
      // Sem suspendEvents, cada entidade adicionada dispara notificação e o
      // Cesium reavalia a cena. Com milhares, trava.
      fonte.entities.suspendEvents();
      fonte.entities.removeAll();

      for (const feicao of geojson.features) {
        const { h, z } = feicao.properties;
        const cor = corPorAltura(h);

        for (const poligono of feicao.geometry.coordinates) {
          const [contorno, ...buracos] = poligono;
          fonte.entities.add({
            id: `${feicao.id}:${fonte.entities.values.length}`,
            properties: { edificacaoId: feicao.id, altura: h },
            polygon: {
              hierarchy: new Cesium.PolygonHierarchy(
                Cesium.Cartesian3.fromDegreesArray(contorno.flat()),
                buracos.map(
                  (b) => new Cesium.PolygonHierarchy(Cesium.Cartesian3.fromDegreesArray(b.flat())),
                ),
              ),
              // height = onde a base se apoia (cota do terreno)
              // extrudedHeight = onde o telhado termina
              height: z,
              extrudedHeight: z + h,
              material: cor,
              outline: false,
            },
          });
        }
      }

      fonte.entities.resumeEvents();
      return fonte.entities.values.length;
    },

    limpar() {
      fonte.entities.removeAll();
    },

    mostrar(visivel: boolean) {
      fonte.show = visivel;
    },

    destruir() {
      // O viewer pode já ter sido destruído (ordem de cleanup do React).
      if (!viewer.isDestroyed()) viewer.dataSources.remove(fonte, true);
    },
  };
}

export type CamadaEdificacoes = ReturnType<typeof criarCamadaEdificacoes>;
