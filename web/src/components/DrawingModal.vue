<template>
  <q-dialog v-model="showModal" persistent>
    <q-card class="w-[95vw] max-w-[500px] bg-white rounded-[15px] pt-5 pb-4 px-4 text-black">
      <!-- 繪圖區域：比例與圓角和御守上的書寫框相同，畫多少就呈現多少 -->
      <div class="w-full mb-3">
        <canvas
          ref="canvasRef"
          :width="DRAWING_CANVAS_WIDTH"
          :height="DRAWING_CANVAS_HEIGHT"
          class="drawing-canvas w-full block bg-[#f6f6f4] cursor-crosshair"
          :style="{ borderRadius: DRAWING_AREA_BORDER_RADIUS }"
          @pointerdown="startDrawing"
          @pointermove="draw"
          @pointerup="stopDrawing"
          @pointercancel="stopDrawing"
          @pointerleave="stopDrawing"></canvas>
      </div>

      <!-- 復原 / 清除 -->
      <div class="flex justify-end gap-2 mb-2">
        <button
          id="btn-drawing-undo"
          class="tool-action"
          :disabled="!canUndo"
          aria-label="復原"
          @click="undo">
          <q-icon name="undo" size="18px" />
          <span>復原</span>
        </button>
        <button id="btn-drawing-clear" class="tool-action" aria-label="清除" @click="clearAll">
          <q-icon name="delete_outline" size="18px" />
          <span>清除</span>
        </button>
      </div>

      <!-- 筆刷樣式：手機可左右滑動 -->
      <div class="tool-row mb-3">
        <button
          v-for="tool in tools"
          :key="tool.value"
          :id="`btn-brush-${tool.value}`"
          class="tool-chip"
          :class="{ 'tool-chip--active': currentTool === tool.value }"
          @click="currentTool = tool.value">
          <q-icon v-if="tool.icon" :name="tool.icon" size="22px" />
          <svg
            v-else
            class="w-[22px] h-[22px]"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 576 512"
            fill="currentColor">
            <path
              d="M290.7 57.4L57.4 290.7c-25 25-25 65.5 0 90.5l80 80c12 12 28.3 18.7
                45.3 18.7L288 480l9.4 0L512 480c17.7 0 32-14.3
                32-32s-14.3-32-32-32l-124.1 0L518.6 285.3c25-25 25-65.5 0-90.5L381.3
                57.4c-25-25-65.5-25-90.5 0zM297.4 416l-9.4 0-105.4 0-80-80L227.3 211.3
                364.7 348.7 297.4 416z" />
          </svg>
          <span class="text-[12px] leading-none mt-1">{{ tool.label }}</span>
        </button>
      </div>

      <!-- 筆刷粗細：拉桿 + 即時預覽 -->
      <div class="flex items-center gap-3 mb-3 px-1">
        <span class="text-sm shrink-0">粗細</span>
        <q-slider
          id="slider-brush-size"
          v-model="currentBrushSize"
          class="flex-1"
          :min="2"
          :max="40"
          :step="1"
          color="black"
          thumb-size="24px"
          track-size="6px" />
        <div class="size-preview shrink-0">
          <div
            class="rounded-full"
            :style="{
              width: `${previewDotSize}px`,
              height: `${previewDotSize}px`,
              backgroundColor: currentTool === 'eraser' ? '#ffffff' : currentColor,
              border: currentTool === 'eraser' ? '1px solid #999' : 'none',
              opacity: currentTool === 'marker' ? 0.45 : 1,
            }"></div>
        </div>
      </div>

      <!-- 顏色：常用色 + 自訂色 -->
      <div
        class="tool-row mb-5"
        :class="{ 'opacity-40 pointer-events-none': currentTool === 'eraser' }">
        <button
          v-for="color in palette"
          :key="color"
          class="color-swatch"
          :class="{ 'color-swatch--active': currentColor === color }"
          :style="{ backgroundColor: color }"
          :aria-label="`顏色 ${color}`"
          @click="currentColor = color"></button>
        <button
          id="btn-color"
          class="color-swatch color-swatch--custom"
          :class="{ 'color-swatch--active': !palette.includes(currentColor) }"
          :style="!palette.includes(currentColor) ? { background: currentColor } : {}"
          aria-label="自訂顏色">
          <q-icon
            name="palette"
            size="18px"
            :color="palette.includes(currentColor) ? 'black' : 'white'" />
          <q-menu v-model="showColorPicker" anchor="top middle" self="bottom middle">
            <div>
              <q-color v-model="currentColor" format-model="hex" no-header-tabs />
              <button @click="showColorPicker = false" class="w-full py-1">
                <q-icon name="done" size="1.6rem" />
              </button>
            </div>
          </q-menu>
        </button>
      </div>

      <!-- 按鈕區域 -->
      <div class="flex justify-between gap-4">
        <ZoomOut
          id="btn-drawing-cancel"
          class="flex-1 py-3 px-6 border border-black rounded-[10px] text-black font-black cursor-pointer hover:bg-gray-50"
          @emit="cancel">
          取消
        </ZoomOut>
        <ZoomOut
          id="btn-drawing-confirm"
          class="flex-1 py-3 px-6 bg-black text-white rounded-[10px] cursor-pointer hover:bg-gray-800"
          @emit="confirm">
          確定
        </ZoomOut>
      </div>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { ref, computed, onBeforeUnmount } from 'vue';
import ZoomOut from 'src/components/ZoomOut.vue';
import {
  DRAWING_CANVAS_WIDTH,
  DRAWING_CANVAS_HEIGHT,
  DRAWING_AREA_BORDER_RADIUS,
} from 'src/data/drawing-area';

interface DrawingModalProps {
  modelValue: boolean;
}

interface DrawingModalEmits {
  (e: 'update:modelValue', value: boolean): void;
  (e: 'confirm', imageData: string): void;
  (e: 'cancel'): void;
}

type Tool = 'pen' | 'brush' | 'marker' | 'spray' | 'eraser';
type Point = { x: number; y: number };

const props = defineProps<DrawingModalProps>();
const emit = defineEmits<DrawingModalEmits>();

const tools: { value: Tool; label: string; icon?: string }[] = [
  { value: 'pen', label: '原子筆', icon: 'edit' },
  { value: 'brush', label: '毛筆', icon: 'brush' },
  { value: 'marker', label: '螢光筆', icon: 'border_color' },
  { value: 'spray', label: '噴漆', icon: 'blur_on' },
  { value: 'eraser', label: '橡皮擦' },
];

const palette = [
  '#000000',
  '#e53935',
  '#fb8c00',
  '#fdd835',
  '#43a047',
  '#1e88e5',
  '#8e24aa',
  '#ffffff',
];

// 響應式資料
const canvasRef = ref<HTMLCanvasElement | null>(null);
const currentTool = ref<Tool>('pen');
const currentColor = ref('#000000');
const currentBrushSize = ref(8);
const showColorPicker = ref(false);

// 計算屬性
const showModal = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

// 預覽圓點依畫布實際顯示比例縮放，與畫出來的粗細一致
const previewDotSize = computed(() => {
  const canvas = canvasRef.value;
  const scale = canvas ? canvas.clientWidth / DRAWING_CANVAS_WIDTH || 1 : 1;
  return Math.max(3, Math.min(36, currentBrushSize.value * scale));
});

// 繪圖狀態
let isDrawing = false;
let activePointerId: number | null = null;
let lastPoint: Point | null = null;
let lastWidth = 0;
let strokePoints: Point[] = [];
let strokeSnapshot: ImageData | null = null; // 螢光筆每次重畫整條線，避免重疊處變深
let sprayTimer: ReturnType<typeof setInterval> | null = null;

// 復原紀錄
const undoStack: ImageData[] = [];
const undoCount = ref(0);
const canUndo = computed(() => undoCount.value > 0);

const getCanvas = () => canvasRef.value;
const getContext = () => getCanvas()?.getContext('2d') ?? null;

const getPos = (event: PointerEvent): Point => {
  const canvas = getCanvas();
  if (!canvas) return { x: 0, y: 0 };
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) * canvas.width) / rect.width,
    y: ((event.clientY - rect.top) * canvas.height) / rect.height,
  };
};

const pushUndo = () => {
  const ctx = getContext();
  if (!ctx) return;
  undoStack.push(ctx.getImageData(0, 0, DRAWING_CANVAS_WIDTH, DRAWING_CANVAS_HEIGHT));
  if (undoStack.length > 20) undoStack.shift();
  undoCount.value = undoStack.length;
};

const undo = () => {
  const ctx = getContext();
  const snapshot = undoStack.pop();
  undoCount.value = undoStack.length;
  if (ctx && snapshot) ctx.putImageData(snapshot, 0, 0);
};

const clearAll = () => {
  const ctx = getContext();
  if (!ctx) return;
  pushUndo();
  ctx.clearRect(0, 0, DRAWING_CANVAS_WIDTH, DRAWING_CANVAS_HEIGHT);
};

// ===== 各種筆刷 =====
const resetContext = (ctx: CanvasRenderingContext2D) => {
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
};

const drawDot = (ctx: CanvasRenderingContext2D, p: Point, radius: number) => {
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
  ctx.fill();
};

const drawSegment = (ctx: CanvasRenderingContext2D, from: Point, to: Point, width: number) => {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
};

// 噴漆：在筆刷範圍內隨機灑點，按住不動也會持續噴
const spray = (ctx: CanvasRenderingContext2D, p: Point) => {
  resetContext(ctx);
  ctx.fillStyle = currentColor.value;
  const radius = currentBrushSize.value * 1.2;
  const dots = Math.ceil(radius * 1.5);
  for (let i = 0; i < dots; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const r = radius * Math.sqrt(Math.random());
    ctx.fillRect(p.x + Math.cos(angle) * r, p.y + Math.sin(angle) * r, 1.4, 1.4);
  }
};

// 螢光筆：半透明、平頭，整條線一次重畫，重疊處不會越來越深
const redrawMarkerStroke = (ctx: CanvasRenderingContext2D) => {
  if (!strokeSnapshot) return;
  ctx.putImageData(strokeSnapshot, 0, 0);
  resetContext(ctx);
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = currentColor.value;
  ctx.fillStyle = currentColor.value;
  ctx.lineCap = 'square';
  ctx.lineWidth = currentBrushSize.value * 1.4;
  if (strokePoints.length === 1) {
    const s = ctx.lineWidth;
    ctx.fillRect(strokePoints[0].x - s / 2, strokePoints[0].y - s / 2, s, s);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(strokePoints[0].x, strokePoints[0].y);
  for (let i = 1; i < strokePoints.length; i += 1) {
    ctx.lineTo(strokePoints[i].x, strokePoints[i].y);
  }
  ctx.stroke();
};

const paint = (to: Point, isFirst: boolean) => {
  const ctx = getContext();
  if (!ctx) return;
  const size = currentBrushSize.value;
  const from = lastPoint ?? to;

  switch (currentTool.value) {
    case 'eraser': {
      resetContext(ctx);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      ctx.strokeStyle = '#000';
      if (isFirst) drawDot(ctx, to, size / 2);
      else drawSegment(ctx, from, to, size);
      break;
    }
    case 'brush': {
      // 毛筆：移動越快線條越細，筆畫有粗細變化
      resetContext(ctx);
      ctx.strokeStyle = currentColor.value;
      ctx.fillStyle = currentColor.value;
      const distance = Math.hypot(to.x - from.x, to.y - from.y);
      const target = size * Math.max(0.35, 1.5 - distance / 18);
      const width = isFirst ? size * 0.8 : lastWidth * 0.6 + target * 0.4;
      if (isFirst) drawDot(ctx, to, width / 2);
      else drawSegment(ctx, from, to, width);
      lastWidth = width;
      break;
    }
    case 'marker': {
      strokePoints.push(to);
      redrawMarkerStroke(ctx);
      break;
    }
    case 'spray': {
      spray(ctx, to);
      break;
    }
    default: {
      resetContext(ctx);
      ctx.strokeStyle = currentColor.value;
      ctx.fillStyle = currentColor.value;
      if (isFirst) drawDot(ctx, to, size / 2);
      else drawSegment(ctx, from, to, size);
    }
  }
  lastPoint = to;
};

const stopSpray = () => {
  if (sprayTimer) {
    clearInterval(sprayTimer);
    sprayTimer = null;
  }
};

const startDrawing = (event: PointerEvent) => {
  if (activePointerId !== null) return; // 只處理一根手指
  event.preventDefault();
  const canvas = getCanvas();
  const ctx = getContext();
  if (!canvas || !ctx) return;
  canvas.setPointerCapture(event.pointerId);
  activePointerId = event.pointerId;
  isDrawing = true;
  pushUndo();

  const pos = getPos(event);
  lastPoint = null;
  strokePoints = [];
  strokeSnapshot =
    currentTool.value === 'marker'
      ? ctx.getImageData(0, 0, DRAWING_CANVAS_WIDTH, DRAWING_CANVAS_HEIGHT)
      : null;
  paint(pos, true);

  if (currentTool.value === 'spray') {
    stopSpray();
    sprayTimer = setInterval(() => {
      if (isDrawing && lastPoint) spray(ctx, lastPoint);
    }, 40);
  }
};

const draw = (event: PointerEvent) => {
  if (!isDrawing || event.pointerId !== activePointerId) return;
  event.preventDefault();
  paint(getPos(event), false);
};

const stopDrawing = (event: PointerEvent) => {
  if (event.pointerId !== activePointerId) return;
  isDrawing = false;
  activePointerId = null;
  lastPoint = null;
  strokePoints = [];
  strokeSnapshot = null;
  stopSpray();
  const ctx = getContext();
  if (ctx) resetContext(ctx);
};

const clearCanvas = () => {
  const ctx = getContext();
  if (ctx) ctx.clearRect(0, 0, DRAWING_CANVAS_WIDTH, DRAWING_CANVAS_HEIGHT);
  undoStack.length = 0;
  undoCount.value = 0;
};

const cancel = () => {
  clearCanvas();
  emit('cancel');
  showModal.value = false;
};

const confirm = () => {
  const canvas = getCanvas();
  if (canvas) {
    emit('confirm', canvas.toDataURL('image/png'));
  }
  showModal.value = false;
  // 不再清空畫布，保留繪圖內容
};

onBeforeUnmount(stopSpray);
</script>

<style lang="scss" scoped>
.drawing-canvas {
  touch-action: none; // 在畫布上滑動時不要捲動頁面
  box-shadow: 0 0 0 2px #d1d1d1;
}

.tool-row {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 4px 2px;
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
}

.tool-chip {
  flex: 1 0 58px;
  min-height: 56px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border: 1px solid #d4d4d4;
  border-radius: 12px;
  background: #fff;
  color: #333;
  &--active {
    background: #000;
    border-color: #000;
    color: #fff;
  }
}

.tool-action {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border: 1px solid #d4d4d4;
  border-radius: 999px;
  font-size: 13px;
  &:disabled {
    opacity: 0.35;
  }
}

.size-preview {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.color-swatch {
  flex: 0 0 34px;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1px solid #cfcfcf;
  display: flex;
  align-items: center;
  justify-content: center;
  &--active {
    box-shadow:
      0 0 0 2px #fff,
      0 0 0 4px #000;
  }
  &--custom {
    background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red);
  }
}
</style>
