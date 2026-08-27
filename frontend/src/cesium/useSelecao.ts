import * as Cesium from "cesium";
import { useEffect, useRef } from "react";

const COR_SELECAO = Cesium.Color.fromCssColorString("#ff6b35");

export function useSelecao(
  viewerRef: React.RefObject<Cesium.Viewer | null>,
  pronto: boolean,
  onSelecionar: (id: number | null) => void,
) {
  const anterior = useRef<{ entidade: Cesium.Entity; material: Cesium.MaterialProperty } | null>(null);
  const aviso = useRef(onSelecionar);
  useEffect(() => {
    aviso.current = onSelecionar;
  }, [onSelecionar]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!pronto || !viewer) return;

    function restaurar() {
      if (!anterior.current) return;
      anterior.current.entidade.polygon!.material = anterior.current.material;
      anterior.current = null;
    }

    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
    handler.setInputAction((mov: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
      // pick() devolve o objeto sob o cursor. O Cesium resolve isso renderizando
      // a cena numa textura oculta onde cada objeto tem uma cor única.
      const alvo = viewer.scene.pick(mov.position);
      restaurar();

      const entidade = alvo?.id;
      if (!(entidade instanceof Cesium.Entity) || !entidade.polygon) {
        aviso.current(null);
        return;
      }

      anterior.current = { entidade, material: entidade.polygon.material! };
      entidade.polygon.material = new Cesium.ColorMaterialProperty(COR_SELECAO);

      const edificacaoId = entidade.properties?.edificacaoId?.getValue();
      aviso.current(typeof edificacaoId === "number" ? edificacaoId : null);
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

    return () => {
      restaurar();
      handler.destroy();
    };
  }, [viewerRef, pronto]);
}
