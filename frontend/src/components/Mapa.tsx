import { useRef } from "react";
import { useCesiumViewer } from "../cesium/useCesiumViewer";

export function Mapa() {
  const container = useRef<HTMLDivElement>(null);
  useCesiumViewer(container);

  return <div ref={container} className="mapa" />;
}
