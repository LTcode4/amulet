// 御守底圖（/images/result/*.webp）上白色書寫框的位置，以底圖寬高的比例表示。
// 繪圖會完整填滿這個框（含圓角），不留白邊。
export const DRAWING_AREA = {
  left: 0.2225,
  top: 0.7045,
  width: 0.555,
  height: 0.178,
} as const;

// 書寫框的圓角半徑，以框的寬度比例表示
export const DRAWING_AREA_RADIUS = 0.0384;

// 畫布像素尺寸，比例與書寫框相同
export const DRAWING_CANVAS_WIDTH = 480;
export const DRAWING_CANVAS_HEIGHT = Math.round(
  DRAWING_CANVAS_WIDTH / (DRAWING_AREA.width / DRAWING_AREA.height),
);

// CSS 用的圓角（水平 % / 垂直 %），讓畫布與預覽的圓角和書寫框一致
export const DRAWING_AREA_BORDER_RADIUS = `${DRAWING_AREA_RADIUS * 100}% / ${
  ((DRAWING_AREA_RADIUS * DRAWING_AREA.width) / DRAWING_AREA.height) * 100
}%`;
