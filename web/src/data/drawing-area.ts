export const DRAWING_AREA = {
  left: 0.2225,
  top: 0.7045,
  width: 0.555,
  height: 0.178,
} as const;

export const DRAWING_AREA_RADIUS = 0.0384;

export const DRAWING_CANVAS_WIDTH = 480;
export const DRAWING_CANVAS_HEIGHT = Math.round(
  DRAWING_CANVAS_WIDTH / (DRAWING_AREA.width / DRAWING_AREA.height),
);

export const DRAWING_AREA_BORDER_RADIUS = `${DRAWING_AREA_RADIUS * 100}% / ${
  ((DRAWING_AREA_RADIUS * DRAWING_AREA.width) / DRAWING_AREA.height) * 100
}%`;
