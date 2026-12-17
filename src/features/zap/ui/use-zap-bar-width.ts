import useZapPanelStore from "../model/zap-panel-store";

/**
 * The width of the compact chat column: the zap icon when zap mode shows its
 * bar as an icon, else the full panel. The map controls sit next to it.
 * `ChatPanelCompact` sets it.
 */
export const useZapBarWidthPx = (): number =>
  useZapPanelStore((s) => s.barWidthPx);
