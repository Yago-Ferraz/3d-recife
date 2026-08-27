import * as Cesium from "cesium";
import type { RespostaPavimentos } from "../api/edificacoes";

const ESCALA: Array<[limite: number, cor: string]> = [
  [80, "#d62828"],
  [30, "#f77f00"],
  [12, "#fcbf49"],
  [0, "#8ecae6"],
];

function cor(altura: number, alpha = 0.95): Cesium.Color {
  const faixa = ESCALA.find(([l]) => altura > l) ?? ESCALA[ESCALA.length - 1];
  return Cesium.Color.fromCssColorString(faixa[1]).withAlpha(alpha);
}

function hierarquia(poligono: number[][][]) {
  const [contorno, ...buracos] = poligono;
  return new Cesium.PolygonHierarchy(
    Cesium.Cartesian3.fromDegreesArray(contorno.flat()),
    buracos.map((b) => new Cesium.PolygonHierarchy(Cesium.Cartesian3.fromDegreesArray(b.flat()))),
  );
}

/** Camada detalhada: andares empilhados onde há cadastro, caixa onde não há. */
export function criarCamadaPavimentos(viewer: Cesium.Viewer) {
  const fonte = new Cesium.CustomDataSource("pavimentos");
  viewer.dataSources.add(fonte);

  return {
    desenhar(dados: RespostaPavimentos): number {
      fonte.entities.suspendEvents();
      fonte.entities.removeAll();

      // Cada andar vira um sólido próprio, da sua cota de base até a de topo.
      // É isso que produz os recuos: o contorno muda de um andar para o outro.
      for (const f of dados.pavimentos) {
        const { b, t } = f.properties;
        for (const poligono of f.geometry.coordinates) {
          fonte.entities.add({
            polygon: {
              hierarchy: hierarquia(poligono),
              height: b,
              extrudedHeight: t,
              material: cor(t - b > 0 ? t : 0),
              outline: false,
            },
          });
        }
      }

      // Lotes sem pavimentos cadastrados continuam como bloco único.
      for (const f of dados.caixas) {
        const { h, z } = f.properties;
        for (const poligono of f.geometry.coordinates) {
          fonte.entities.add({
            id: `cx:${f.id}:${fonte.entities.values.length}`,
            properties: { edificacaoId: f.id, altura: h },
            polygon: {
              hierarchy: hierarquia(poligono),
              height: z,
              extrudedHeight: z + h,
              material: cor(h),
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
      if (!viewer.isDestroyed()) viewer.dataSources.remove(fonte, true);
    },
  };
}

export type CamadaPavimentos = ReturnType<typeof criarCamadaPavimentos>;
