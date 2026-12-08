<template>
  <q-dialog v-model="showModal" persistent @show="onDialogShow" @hide="onDialogHide">
    <q-card
      class="drawing-card w-[95vw] max-w-[500px] bg-white rounded-[15px] text-black"
      @contextmenu.prevent>
      <div ref="scrollRef" class="drawing-scroll pt-5 pb-4 px-4" @scroll="updateScrollbar">
        <div class="w-full mb-3">
          <canvas
            ref="canvasRef"
            :width="DRAWING_CANVAS_WIDTH"
            :height="DRAWING_CANVAS_HEIGHT"
            class="drawing-canvas w-full block bg-[#f6f6f4] cursor-crosshair"
            :style="{ borderRadius: DRAWING_AREA_BORDER_RADIUS }"
            @mousedown="onCanvasMouseDown"
            @touchstart="onCanvasTouchStart"
            @touchmove="onCanvasTouchMove"
            @touchend="onCanvasTouchEnd"
            @touchcancel="onCanvasTouchEnd"
            @contextmenu.prevent></canvas>
        </div>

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

        <div class="tool-grid mb-3">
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

        <div class="flex items-center gap-3 mb-3 px-1">
          <span class="text-sm shrink-0">粗細</span>
          <div
            id="slider-brush-size"
            ref="sliderRef"
            class="size-slider flex-1"
            role="slider"
            aria-label="筆刷粗細"
            :aria-valuemin="MIN_BRUSH_SIZE"
            :aria-valuemax="MAX_BRUSH_SIZE"
            :aria-valuenow="currentBrushSize"
            @mousedown="onSliderMouseDown"
            @touchstart="onSliderTouchStart"
            @touchmove="onSliderTouchMove">
            <div class="size-slider__track">
              <div class="size-slider__fill" :style="{ width: `${sliderRatio * 100}%` }"></div>
            </div>
            <div
              class="size-slider__thumb"
              :style="{ left: `calc(${sliderRatio} * (100% - 24px))` }"></div>
          </div>
          <div class="size-preview shrink-0">
            <div
              class="rounded-full"
              :style="{
                width: `${previewDotSize}px`,
                height: `${previewDotSize}px`,
                backgroundColor: currentTool === 'eraser' ? '#ffffff' : currentColor,
                border: currentTool === 'eraser' ? '1px solid #999' : 'none',
              }"></div>
          </div>
        </div>

        <div v-if="currentTool !== 'eraser'" class="color-grid mb-5">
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

        <p v-else class="text-center text-sm text-gray-500 mb-5 leading-[34px]">
          拖曳即可擦除，粗細用上方拉桿調整
        </p>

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
      </div>
      <div v-show="scrollbar.visible" class="drawing-scrollbar">
        <div
          class="drawing-scrollbar__thumb"
          :style="{ height: `${scrollbar.height}px`, transform: `translateY(${scrollbar.top}px)` }"
          @mousedown="onThumbMouseDown"
          @touchstart="onThumbTouchStart"
          @touchmove="onThumbTouchMove"></div>
      </div>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue';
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

type Tool = 'pen' | 'brush' | 'star' | 'spray' | 'eraser';
type Point = { x: number; y: number };

const props = defineProps<DrawingModalProps>();
const emit = defineEmits<DrawingModalEmits>();

const tools: { value: Tool; label: string; icon?: string }[] = [
  { value: 'pen', label: '原子筆', icon: 'edit' },
  { value: 'brush', label: '毛筆', icon: 'brush' },
  { value: 'star', label: '星星筆', icon: 'star' },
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

const canvasRef = ref<HTMLCanvasElement | null>(null);
const currentTool = ref<Tool>('pen');
const currentColor = ref('#000000');
const MIN_BRUSH_SIZE = 2;
const MAX_BRUSH_SIZE = 40;
const currentBrushSize = ref(8);
const showColorPicker = ref(false);

const showModal = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

const previewDotSize = computed(() => {
  const canvas = canvasRef.value;
  const scale = canvas ? canvas.clientWidth / DRAWING_CANVAS_WIDTH || 1 : 1;
  return Math.max(3, Math.min(36, currentBrushSize.value * scale));
});

let isDrawing = false;
let activeTouchId: number | null = null;
let lastPoint: Point | null = null;
let lastWidth = 0;
let distanceSinceStar = 0;
let sprayTimer: ReturnType<typeof setInterval> | null = null;

const undoStack: ImageData[] = [];
const undoCount = ref(0);
const canUndo = computed(() => undoCount.value > 0);

const getCanvas = () => canvasRef.value;
const getContext = () => getCanvas()?.getContext('2d') ?? null;

const getPos = (clientX: number, clientY: number): Point => {
  const canvas = getCanvas();
  if (!canvas) return { x: 0, y: 0 };
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) * canvas.width) / rect.width,
    y: ((clientY - rect.top) * canvas.height) / rect.height,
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

const drawStar = (ctx: CanvasRenderingContext2D, p: Point, radius: number) => {
  const spikes = 5;
  const inner = radius * 0.45;
  const rotation = Math.random() * Math.PI * 2;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i += 1) {
    const r = i % 2 === 0 ? radius : inner;
    const angle = rotation + (i * Math.PI) / spikes;
    const x = p.x + Math.cos(angle) * r;
    const y = p.y + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
};

const stampStars = (ctx: CanvasRenderingContext2D, from: Point, to: Point, isFirst: boolean) => {
  resetContext(ctx);
  ctx.fillStyle = currentColor.value;
  const radius = Math.max(4, currentBrushSize.value * 0.9);
  const spacing = radius * 1.8;
  const randomRadius = () => radius * (0.6 + Math.random() * 0.6);
  if (isFirst) {
    drawStar(ctx, to, randomRadius());
    distanceSinceStar = 0;
    return;
  }
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  let travelled = spacing - distanceSinceStar;
  while (travelled <= distance) {
    const t = travelled / distance;
    drawStar(
      ctx,
      { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t },
      randomRadius(),
    );
    travelled += spacing;
  }
  distanceSinceStar = distance - (travelled - spacing);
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
    case 'star': {
      stampStars(ctx, from, to, isFirst);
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

const startDrawing = (clientX: number, clientY: number) => {
  const ctx = getContext();
  if (!ctx) return;
  isDrawing = true;
  pushUndo();
  lastPoint = null;
  paint(getPos(clientX, clientY), true);
  if (currentTool.value === 'spray') {
    stopSpray();
    sprayTimer = setInterval(() => {
      if (isDrawing && lastPoint) spray(ctx, lastPoint);
    }, 40);
  }
};

const draw = (clientX: number, clientY: number) => {
  if (!isDrawing) return;
  paint(getPos(clientX, clientY), false);
};

const stopDrawing = () => {
  if (!isDrawing) return;
  isDrawing = false;
  activeTouchId = null;
  lastPoint = null;
  stopSpray();
  const ctx = getContext();
  if (ctx) resetContext(ctx);
};

const findTouch = (event: TouchEvent, id: number | null) =>
  Array.from(event.changedTouches).find((touch) => touch.identifier === id);

const onCanvasTouchStart = (event: TouchEvent) => {
  event.preventDefault();
  if (isDrawing) return;
  const touch = event.changedTouches[0];
  activeTouchId = touch.identifier;
  startDrawing(touch.clientX, touch.clientY);
};

const onCanvasTouchMove = (event: TouchEvent) => {
  event.preventDefault();
  const touch = findTouch(event, activeTouchId);
  if (touch) draw(touch.clientX, touch.clientY);
};

const onCanvasTouchEnd = (event: TouchEvent) => {
  if (findTouch(event, activeTouchId)) stopDrawing();
};

const onWindowMouseMove = (event: MouseEvent) => draw(event.clientX, event.clientY);

const onWindowMouseUp = () => {
  stopDrawing();
  window.removeEventListener('mousemove', onWindowMouseMove);
  window.removeEventListener('mouseup', onWindowMouseUp);
};

const onCanvasMouseDown = (event: MouseEvent) => {
  if (event.button !== 0 || isDrawing) return;
  event.preventDefault();
  startDrawing(event.clientX, event.clientY);
  window.addEventListener('mousemove', onWindowMouseMove);
  window.addEventListener('mouseup', onWindowMouseUp);
};

const sliderRef = ref<HTMLDivElement | null>(null);
const SLIDER_EDGE = 12;
const sliderRatio = computed(
  () => (currentBrushSize.value - MIN_BRUSH_SIZE) / (MAX_BRUSH_SIZE - MIN_BRUSH_SIZE),
);

const setSizeFromX = (clientX: number) => {
  const slider = sliderRef.value;
  if (!slider) return;
  const rect = slider.getBoundingClientRect();
  const usable = rect.width - SLIDER_EDGE * 2;
  const ratio = Math.min(1, Math.max(0, (clientX - rect.left - SLIDER_EDGE) / usable));
  currentBrushSize.value = Math.round(MIN_BRUSH_SIZE + ratio * (MAX_BRUSH_SIZE - MIN_BRUSH_SIZE));
};

const onSliderTouchStart = (event: TouchEvent) => {
  event.preventDefault();
  setSizeFromX(event.touches[0].clientX);
};

const onSliderTouchMove = (event: TouchEvent) => {
  event.preventDefault();
  setSizeFromX(event.touches[0].clientX);
};

const onSliderMouseMove = (event: MouseEvent) => setSizeFromX(event.clientX);

const onSliderMouseUp = () => {
  window.removeEventListener('mousemove', onSliderMouseMove);
  window.removeEventListener('mouseup', onSliderMouseUp);
};

const onSliderMouseDown = (event: MouseEvent) => {
  if (event.button !== 0) return;
  event.preventDefault();
  setSizeFromX(event.clientX);
  window.addEventListener('mousemove', onSliderMouseMove);
  window.addEventListener('mouseup', onSliderMouseUp);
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
};

const scrollRef = ref<HTMLDivElement | null>(null);
const scrollbar = ref({ visible: false, top: 0, height: 0 });
const SCROLLBAR_INSET = 10;
let resizeObserver: ResizeObserver | null = null;
let thumbStartY = 0;
let thumbStartScroll = 0;

const getTrackHeight = (el: HTMLElement) => el.clientHeight - SCROLLBAR_INSET * 2;

const updateScrollbar = () => {
  const el = scrollRef.value;
  if (!el) return;
  const { scrollHeight, clientHeight, scrollTop } = el;
  if (scrollHeight <= clientHeight + 1) {
    scrollbar.value = { visible: false, top: 0, height: 0 };
    return;
  }
  const track = getTrackHeight(el);
  const height = Math.max(36, (track * clientHeight) / scrollHeight);
  const top = ((track - height) * scrollTop) / (scrollHeight - clientHeight);
  scrollbar.value = { visible: true, top, height };
};

const scrollByThumb = (clientY: number) => {
  const el = scrollRef.value;
  if (!el) return;
  const movable = getTrackHeight(el) - scrollbar.value.height;
  if (movable <= 0) return;
  const ratio = (el.scrollHeight - el.clientHeight) / movable;
  el.scrollTop = thumbStartScroll + (clientY - thumbStartY) * ratio;
};

const onThumbTouchStart = (event: TouchEvent) => {
  event.preventDefault();
  thumbStartY = event.touches[0].clientY;
  thumbStartScroll = scrollRef.value?.scrollTop ?? 0;
};

const onThumbTouchMove = (event: TouchEvent) => {
  event.preventDefault();
  scrollByThumb(event.touches[0].clientY);
};

const onThumbMouseMove = (event: MouseEvent) => scrollByThumb(event.clientY);

const onThumbMouseUp = () => {
  window.removeEventListener('mousemove', onThumbMouseMove);
  window.removeEventListener('mouseup', onThumbMouseUp);
};

const onThumbMouseDown = (event: MouseEvent) => {
  if (event.button !== 0) return;
  event.preventDefault();
  thumbStartY = event.clientY;
  thumbStartScroll = scrollRef.value?.scrollTop ?? 0;
  window.addEventListener('mousemove', onThumbMouseMove);
  window.addEventListener('mouseup', onThumbMouseUp);
};

const onDialogShow = () => {
  updateScrollbar();
  if (scrollRef.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(updateScrollbar);
    resizeObserver.observe(scrollRef.value);
    Array.from(scrollRef.value.children).forEach((child) => resizeObserver?.observe(child));
  }
  window.addEventListener('resize', updateScrollbar);
};

const onDialogHide = () => {
  resizeObserver?.disconnect();
  resizeObserver = null;
  window.removeEventListener('resize', updateScrollbar);
};

watch([() => currentTool.value], () => nextTick(updateScrollbar));

onBeforeUnmount(() => {
  onDialogHide();
  onThumbMouseUp();
  stopSpray();
  onWindowMouseUp();
  onSliderMouseUp();
});
</script>

<style lang="scss" scoped>
.drawing-card,
.drawing-card * {
  -webkit-touch-callout: none;
  -webkit-user-select: none;
  user-select: none;
}

.drawing-card {
  position: relative;
  overflow: hidden !important;
  max-height: none !important;
  pointer-events: auto;
}

.drawing-scroll {
  max-height: calc(100vh - 24px);
  max-height: calc(100dvh - 24px);
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  pointer-events: auto;
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
}

.drawing-scrollbar {
  position: absolute;
  top: 10px;
  bottom: 10px;
  right: 2px;
  width: 14px;
  pointer-events: none;
  &::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 5px;
    width: 4px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.08);
  }
  &__thumb {
    position: absolute;
    top: 0;
    left: 0;
    width: 14px;
    pointer-events: auto;
    touch-action: none;
    cursor: grab;
    &::before {
      content: '';
      position: absolute;
      top: 0;
      bottom: 0;
      left: 4px;
      width: 6px;
      border-radius: 999px;
      background: rgba(0, 0, 0, 0.45);
    }
  }
}

.drawing-canvas {
  touch-action: none;
  box-shadow: 0 0 0 2px #d1d1d1;
}

.tool-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
}

.tool-chip {
  min-width: 0;
  min-height: 56px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border: 1px solid #d4d4d4;
  border-radius: 12px;
  background: #fff;
  color: #333;
  white-space: nowrap;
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

.size-slider {
  position: relative;
  height: 36px;
  pointer-events: auto;
  touch-action: none;
  cursor: pointer;
  &__track {
    position: absolute;
    left: 12px;
    right: 12px;
    top: 50%;
    height: 6px;
    margin-top: -3px;
    border-radius: 999px;
    background: #d6d6d6;
    overflow: hidden;
  }
  &__fill {
    height: 100%;
    background: #000;
  }
  &__thumb {
    position: absolute;
    top: 50%;
    width: 24px;
    height: 24px;
    margin-top: -12px;
    border-radius: 50%;
    background: #000;
    border: 3px solid #fff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
  }
}

.size-preview {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.color-grid {
  display: grid;
  grid-template-columns: repeat(9, minmax(0, 1fr));
  gap: 6px;
  padding: 4px;
}

.color-swatch {
  width: 100%;
  max-width: 34px;
  aspect-ratio: 1 / 1;
  justify-self: center;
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
