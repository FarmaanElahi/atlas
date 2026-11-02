/**
 * Label renderer for chart-stored drawing commands.
 *
 * The chart stores the `label` background carrier emitted by studies. This
 * source paints the text the library cannot draw. It is study-agnostic: any
 * study in the main pane that speaks the carrier contract is rendered. It does
 * not inspect study IDs.
 *
 * Contract: docs/api/indicators.md
 */

import { onChartWidget } from "../../patch/tradingview";
import { chartGeometry } from "./label-geometry";

const SIZE_TO_PX: Record<string, number> = {
  auto: 12,
  tiny: 9,
  small: 11,
  normal: 13,
  large: 16,
  huge: 21,
};

const FONT_STACK = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
const PAD_X = 5;
const PAD_Y = 3;
const RADIUS = 3;
const GAP = 4;
const MAX_LABELS = 1000;

const NO_COLOR = new Set(["", "na", "NaN", "transparent"]);
const hasColor = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && !NO_COLOR.has(value);

let installed = false;

interface CarrierLabel {
  id?: string;
  start?: number;
  stop?: number;
  timeMs?: number;
  level?: number;
  text?: string | number;
  style?: string;
  size?: string;
  color?: string;
  textColor?: string;
  align?: string;
}

function safeModel<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

function modelOf(chart: any): any {
  return safeModel(() => chart?.chartModel?.()) ?? safeModel(() => chart?._chartWidget?.model?.());
}

/** All studies in the main pane. The renderer's coordinate space is that pane. */
function mainPaneStudies(model: any): any[] {
  return (
    safeModel(() => {
      const studies = model.allStudies?.(true) ?? [];
      const series = model.mainSeries?.();
      const mainPane = series ? model.paneForSource?.(series) : null;
      if (!mainPane || !model.paneForSource) return studies;
      return studies.filter((study: any) => model.paneForSource(study) === mainPane);
    }) ?? []
  );
}

/** Raw carrier entries for one study, or null when the container is not ready. */
function labelsOf(study: any): CarrierLabel[] | null {
  return (
    safeModel(() => {
      if (study.isVisible?.() === false) return null;
      const container = study.graphics?.()?.backgrounds?.()?.get?.("label");
      const raw = container?._primitivesDataById;
      return raw ? ([...raw.values()] as CarrierLabel[]) : null;
    }) ?? null
  );
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function drawLabel(
  ctx: CanvasRenderingContext2D,
  label: CarrierLabel,
  geometry: ReturnType<typeof chartGeometry>,
): void {
  const timeMs = Number(label.timeMs);
  const level = Number(label.level);
  if (!Number.isFinite(timeMs) || !Number.isFinite(level)) return;

  const text = String(label.text ?? "");
  if (!text.trim()) return;

  const x = geometry.timeToX(timeMs / 1000);
  if (x === null) return;
  const y = geometry.priceToY(level);
  if (y === null) return;

  const fontPx = SIZE_TO_PX[String(label.size ?? "auto")] ?? 12;
  const font = `400 ${fontPx}px ${FONT_STACK}`;
  ctx.font = font;

  const lines = text.split(/\r?\n/);
  const lineHeight = Math.round(fontPx * 1.15);

  let textWidth = 0;
  for (const line of lines) {
    const width = ctx.measureText(line).width;
    if (width > textWidth) textWidth = width;
  }

  const boxWidth = textWidth + PAD_X * 2;
  const boxHeight = lines.length * lineHeight + PAD_Y * 2;

  const style = String(label.style ?? "label_down");
  let cx = x;
  let cy = y;

  const below =
    style === "label_up" || style === "label_lower_left" || style === "label_lower_right";
  const above =
    style === "label_down" || style === "label_upper_left" || style === "label_upper_right";

  if (below) cy = y + GAP + boxHeight / 2;
  if (above) cy = y - GAP - boxHeight / 2;
  if (style === "label_left" || style.endsWith("_left")) cx = x - GAP - boxWidth / 2;
  if (style === "label_right" || style.endsWith("_right")) cx = x + GAP + boxWidth / 2;

  const left = cx - boxWidth / 2;
  const top = cy - boxHeight / 2;

  if (hasColor(label.color)) {
    roundRect(ctx, left, top, boxWidth, boxHeight, RADIUS);
    ctx.fillStyle = label.color;
    ctx.fill();
  }

  const align = label.align === "left" || label.align === "right" ? label.align : "center";
  ctx.textAlign = align;
  ctx.fillStyle = hasColor(label.textColor) ? label.textColor : "#000000";

  const tx =
    align === "left"
      ? left + PAD_X
      : align === "right"
        ? left + boxWidth - PAD_X
        : left + boxWidth / 2;

  const firstLineY = cy - ((lines.length - 1) * lineHeight) / 2;
  for (let index = 0; index < lines.length; index += 1) {
    ctx.fillText(lines[index] ?? "", tx, firstLineY + index * lineHeight + 0.5);
  }
}

/** Register the label source on a chart. */
export function attachCarrierLabelSource(
  chart: any,
  options: { name?: string; onAttach?: () => void } = {},
): { detach(): void } | null {
  const model = modelOf(chart);
  if (!model?.addCustomSource) return null;

  const name = options.name ?? "label";
  if (model.hasCustomSource?.(name)) model.removeCustomSource?.(name);

  const geometry = chartGeometry(model);

  const view = {
    update(): void {},
    destroy(): void {},
    renderer(): { draw(ctx: CanvasRenderingContext2D, renderingInfo: any): void } {
      return {
        draw(ctx: CanvasRenderingContext2D, renderingInfo: any): void {
          try {
            const horizontalRatio = renderingInfo?.horizontalPixelRatio || 1;
            const verticalRatio = renderingInfo?.verticalPixelRatio || horizontalRatio;
            const width = renderingInfo?.mediaSize?.width ?? 0;
            const height = renderingInfo?.mediaSize?.height ?? 0;

            let drawn = 0;
            ctx.save();
            try {
              ctx.setTransform(horizontalRatio, 0, 0, verticalRatio, 0, 0);
              ctx.textBaseline = "middle";

              for (const study of mainPaneStudies(model)) {
                const labels = labelsOf(study);
                if (!labels) continue;

                for (const label of labels) {
                  if (drawn >= MAX_LABELS) break;
                  const timeMs = Number(label.timeMs);
                  const level = Number(label.level);
                  if (!Number.isFinite(timeMs) || !Number.isFinite(level)) continue;
                  const x = geometry.timeToX(timeMs / 1000);
                  const y = geometry.priceToY(level);
                  if (x === null || y === null) continue;
                  if (x < -200 || x > width + 200 || y < -200 || y > height + 200) continue;
                  drawLabel(ctx, label, geometry);
                  drawn += 1;
                }
              }
            } finally {
              ctx.restore();
            }
          } catch (error) {
            console.warn("[atlas:labels] Could not draw labels:", error);
          }
        },
      };
    },
  };

  const source = {
    id: () => name,
    priceScale: () => null,
    isHoveredEnabled: () => false,
    isSelectionEnabled: () => false,
    paneViews: (pane: any) => (pane?.containsMainSeries?.() ? [view] : []),
    labelPaneViews: () => [],
    priceAxisViews: () => [],
    updateViewsForPane: () => {},
    destroy: () => {},
  };

  model.addCustomSource(name, () => source, 1);
  options.onAttach?.();

  return {
    detach() {
      try {
        model.removeCustomSource(name);
      } catch {
        return;
      }
    },
  };
}

/** Attach the renderer to the first ready chart. */
export function installIndicatorLabels(): void {
  if (installed) return;
  installed = true;

  onChartWidget((widget) => {
    const chart = widget.activeChart?.();
    if (chart) attachCarrierLabelSource(chart);
  });
}
