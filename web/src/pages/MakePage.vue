<template>
  <div class="relative w-full h-full overflow-hidden">
    <q-img
      no-spinner
      src="~/assets/images/home/bg.webp"
      alt="首頁背景"
      class="absolute inset-0 w-full h-full"
      fit="cover" />
    <div
      v-if="isLoading"
      class="w-full h-full flex justify-center absolute inset-0 items-center z-50">
      <LoadingIcon />
    </div>

    <div class="page-scroll" :class="{ 'opacity-0 !pointer-events-none': isLoading }">
      <div
        class="relative w-full min-h-full overflow-hidden flex flex-col flex-nowrap justify-between items-center gap-y-[2%] pb-[4%]">
        <q-img
          no-spinner
          src="~/assets/images/make/title.webp"
          alt="您的御守"
          class="w-full shrink-0" />
        <div ref="captureArea" class="w-[70%] shrink-0 z-10 relative [container-type:inline-size]">
          <q-img
            ref="baseImage"
            :src="`/images/result/${store.userCardId}.webp`"
            alt="扭蛋御守"
            class="shadow w-full z-10"
            @load="onBaseImageLoad" />
          <img
            v-if="currentImg"
            ref="overlayImage"
            :src="currentImg"
            alt="繪圖"
            class="absolute z-10 high-quality-image"
            :style="drawingAreaStyle"
            @load="onImageLoad" />
          <div
            v-else
            ref="overlayText"
            class="w-[53%] absolute z-10 bottom-[13%] h-[15%] left-1/2 -translate-x-1/2 text-[4.2cqw] text-center text-black font-bold flex items-center justify-center"
            v-html="currentText.replace(/\n/g, '<br>')"></div>
        </div>
        <div class="w-full relative shrink-0">
          <q-img
            no-spinner
            src="~/assets/images/home/start.webp"
            alt="使用者操作區域"
            class="w-[150%] absolute -translate-x-1/2 aspect-auto -translate-y-[20%] left-1/2 top-0 opacity-[0.1]" />
          <SecondStep
            class="w-full relative"
            :cardID="cardID"
            :currentImg="currentImg"
            @back="back"
            @text-change="updateCurrentText"
            @img-change="updateCurrentImg"
            @make="make" />
        </div>
      </div>
    </div>

    <canvas
      ref="canvas"
      style="display: none; position: absolute; top: -9999px; left: -9999px"></canvas>
  </div>
</template>

<script setup lang="ts">
import * as Sentry from '@sentry/vue';
import { useQuasar } from 'quasar';
import { ref, nextTick, onUnmounted, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useCounterStore } from 'src/stores/store';
import SecondStep from 'src/components/SecondStep.vue';
import LoadingIcon from 'src/components/LoadingIcon.vue';
import {
  DRAWING_AREA,
  DRAWING_AREA_RADIUS,
  DRAWING_AREA_BORDER_RADIUS,
} from 'src/data/drawing-area';

const drawingAreaStyle = {
  left: `${DRAWING_AREA.left * 100}%`,
  top: `${DRAWING_AREA.top * 100}%`,
  width: `${DRAWING_AREA.width * 100}%`,
  height: `${DRAWING_AREA.height * 100}%`,
  borderRadius: DRAWING_AREA_BORDER_RADIUS,
};

const store = useCounterStore();
const $q = useQuasar();
const router = useRouter();
const step = ref(1);
const cardID = ref(1);
const currentText = ref('');
const currentImg = ref('');
const isLoading = ref(false);

const captureArea = ref<HTMLDivElement>();
const baseImage = ref();
const overlayImage = ref<HTMLImageElement>();
const overlayText = ref<HTMLParagraphElement>();
const canvas = ref<HTMLCanvasElement>();
const screenshotDataUrl = ref('');

const totalImages = ref(1);
const loadedImages = ref(0);

let routerTimeout: ReturnType<typeof setTimeout> | null = null;

const onBaseImageLoad = () => {
  loadedImages.value = Math.max(loadedImages.value, 1);
};

const onImageLoad = () => {
  if (currentImg.value) {
    loadedImages.value = 2;
  }
};

const waitForImagesLoad = (): Promise<void> => {
  return new Promise((resolve) => {
    const checkImages = () => {
      if (loadedImages.value >= totalImages.value) {
        resolve();
        return;
      }
      setTimeout(checkImages, 100);
    };
    checkImages();
  });
};

const updateCurrentText = (text: string) => {
  currentText.value = text;
};

const updateCurrentImg = (value: string) => {
  currentImg.value = value;
  if (value) {
    totalImages.value = 2;
    loadedImages.value = 1;
  } else {
    totalImages.value = 1;
    loadedImages.value = 1;
  }
};

const loadImageToCanvas = (src: string): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      resolve(img);
    };
    img.onerror = (error) => {
      reject(error);
    };
    img.src = src;
  });
};

const drawTextOnCanvas = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  targetWidth: number,
) => {
  if (!text) return;

  let actualFontSize = 12;
  let letterSpacing = 0;
  let wordSpacing = 0;
  let fontFamily = 'JF, "Noto Sans TC", sans-serif';
  let fontWeight = 'bold';

  if (overlayText.value) {
    const computedStyle = window.getComputedStyle(overlayText.value);
    actualFontSize = parseFloat(computedStyle.fontSize) || 12;
    letterSpacing = parseFloat(computedStyle.letterSpacing) || 0;
    wordSpacing = parseFloat(computedStyle.wordSpacing) || 0;
    fontFamily = computedStyle.fontFamily || fontFamily;
    fontWeight = computedStyle.fontWeight || fontWeight;
  }

  const scaleFactor = targetWidth / 300;
  const fontSize = actualFontSize * scaleFactor;
  const scaledLetterSpacing = letterSpacing * scaleFactor;
  const scaledWordSpacing = wordSpacing * scaleFactor;

  ctx.fillStyle = '#000000';
  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if ('letterSpacing' in ctx) {
    (ctx as any).letterSpacing = `${scaledLetterSpacing}px`;
  }
  if ('wordSpacing' in ctx) {
    (ctx as any).wordSpacing = `${scaledWordSpacing}px`;
  }

  const isEnglishChar = (char: string): boolean => {
    return /[a-zA-Z]/.test(char);
  };

  const isWhitespace = (char: string): boolean => {
    return /\s/.test(char);
  };

  const isPunctuation = (char: string): boolean => {
    return /[.,!?;:，。！？；：]/.test(char);
  };

  const measureTextWidth = (inputText: string): number => {
    let textWidth = ctx.measureText(inputText).width;

    if (scaledLetterSpacing !== 0 && !('letterSpacing' in ctx)) {
      const chars = Array.from(inputText);
      textWidth += (chars.length - 1) * scaledLetterSpacing;
    }

    if (scaledWordSpacing !== 0 && !('wordSpacing' in ctx)) {
      const words = inputText.split(/\s+/);
      if (words.length > 1) {
        textWidth += (words.length - 1) * scaledWordSpacing;
      }
    }

    return textWidth;
  };

  const wrapText = (inputText: string, maxWidth: number): string[] => {
    const lines: string[] = [];
    const paragraphs = inputText.split('\n');

    paragraphs.forEach((paragraph) => {
      if (!paragraph.trim()) {
        lines.push('');
        return;
      }

      let currentLine = '';
      const chars = Array.from(paragraph);
      let i = 0;

      while (i < chars.length) {
        const char = chars[i];
        const testLine = currentLine + char;
        const testWidth = measureTextWidth(testLine);

        if (testWidth > maxWidth && currentLine.length > 0) {
          let breakPoint = currentLine.length;

          if (isEnglishChar(char)) {
            for (
              let j = currentLine.length - 1;
              j >= Math.max(0, currentLine.length - 10);
              j -= 1
            ) {
              const prevChar = currentLine[j];
              if (isWhitespace(prevChar) || isPunctuation(prevChar)) {
                breakPoint = j + 1;
                break;
              }
            }
          }

          if (breakPoint < currentLine.length) {
            lines.push(currentLine.substring(0, breakPoint).trim());
            currentLine = currentLine.substring(breakPoint).trim() + char;
          } else {
            lines.push(currentLine);
            currentLine = char;
          }
        } else {
          currentLine = testLine;
        }

        i += 1;
      }

      if (currentLine.length > 0) {
        lines.push(currentLine);
      }
    });

    return lines;
  };

  const maxTextWidth = width;

  const wrappedLines = wrapText(text, maxTextWidth);

  const lineHeight = fontSize * 1.2;
  const totalHeight = wrappedLines.length * lineHeight;
  const startY = y + height / 2 - totalHeight / 2;

  wrappedLines.forEach((line, index) => {
    if (line.trim()) {
      const lineY = startY + (index + 0.5) * lineHeight;

      if (
        (scaledLetterSpacing !== 0 && !('letterSpacing' in ctx)) ||
        (scaledWordSpacing !== 0 && !('wordSpacing' in ctx))
      ) {
        const chars: string[] = Array.from(line);
        const totalWidth = measureTextWidth(line);
        let currentX = x + width / 2 - totalWidth / 2;

        for (let charIndex = 0; charIndex < chars.length; charIndex += 1) {
          const char = chars[charIndex] as string;
          const charWidth = ctx.measureText(char).width;
          ctx.fillText(char, currentX + charWidth / 2, lineY);
          currentX += charWidth;

          if (charIndex < chars.length - 1) {
            if (isWhitespace(char)) {
              currentX += scaledWordSpacing;
            } else {
              currentX += scaledLetterSpacing;
            }
          }
        }
      } else {
        ctx.fillText(line, x + width / 2, lineY);
      }
    }
  });
};

const captureAreaAsImage = async (): Promise<string> => {
  if (!captureArea.value || !canvas.value) {
    throw new Error('DOM 元素未準備就緒');
  }

  const ctx = canvas.value.getContext('2d');
  if (!ctx) {
    throw new Error('無法獲取 Canvas 2D 上下文');
  }

  const targetWidth = 600;
  const targetHeight = 600;
  const actualScale = 1;

  const canvasWidth = targetWidth * actualScale;
  const canvasHeight = targetHeight * actualScale;

  canvas.value.width = canvasWidth;
  canvas.value.height = canvasHeight;

  canvas.value.style.width = `${targetWidth}px`;
  canvas.value.style.height = `${targetHeight}px`;

  ctx.scale(actualScale, actualScale);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  try {
    const baseImg = await loadImageToCanvas(`/images/result/${store.userCardId}.webp`);
    ctx.drawImage(baseImg, 0, 0, targetWidth, targetHeight);
  } catch (e) {
    Sentry.captureException(
      `載入/images/result/${store.userCardId}.webp圖片並轉換為 Canvas 失敗:${e}`,
    );
  }
  if (currentImg.value) {
    try {
      const overlayImg = await loadImageToCanvas(currentImg.value);
      const overlayX = targetWidth * DRAWING_AREA.left;
      const overlayY = targetHeight * DRAWING_AREA.top;
      const overlayWidth = targetWidth * DRAWING_AREA.width;
      const overlayHeight = targetHeight * DRAWING_AREA.height;
      const radius = overlayWidth * DRAWING_AREA_RADIUS;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      ctx.save();
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(overlayX, overlayY, overlayWidth, overlayHeight, radius);
      } else {
        ctx.rect(overlayX, overlayY, overlayWidth, overlayHeight);
      }
      ctx.clip();
      ctx.drawImage(overlayImg, overlayX, overlayY, overlayWidth, overlayHeight);
      ctx.restore();
    } catch (e) {
      Sentry.captureException(`載入${currentImg.value}圖片並轉換為 Canvas 失敗:${e}`);
    }
  } else if (currentText.value) {
    const textWidth = targetWidth * 0.53;
    const textHeight = targetHeight * 0.15;
    const textX = (targetWidth - textWidth) / 2;
    const textY = targetHeight * 0.72;

    drawTextOnCanvas(ctx, currentText.value, textX, textY, textWidth, textHeight, targetWidth);
  }

  const shadowCanvas = document.createElement('canvas');
  const shadowCtx = shadowCanvas.getContext('2d')!;
  shadowCanvas.width = canvasWidth;
  shadowCanvas.height = canvasHeight;
  shadowCtx.scale(actualScale, actualScale);

  shadowCtx.shadowColor = 'rgba(0, 0, 0, 0.44)';
  shadowCtx.shadowBlur = 5 * actualScale;
  shadowCtx.shadowOffsetX = 5 * actualScale;
  shadowCtx.shadowOffsetY = 5 * actualScale;

  shadowCtx.drawImage(canvas.value, 0, 0, targetWidth, targetHeight);

  return shadowCanvas.toDataURL('image/jpeg', 0.9);
};

const back = () => {
  if (step.value === 1) {
    router.push({ name: 'HomePage' });
  } else {
    step.value = 1;
  }
};

const make = async () => {
  if (!captureArea.value || !canvas.value) {
    $q.notify({
      type: 'warning',
      message: '系統錯誤，請重新整理頁面',
    });
    return;
  }

  isLoading.value = true;

  await nextTick();
  try {
    await waitForImagesLoad();
  } catch (e) {
    Sentry.captureException(`等待所有圖片載入錯誤:${e}`);
  }
  await new Promise<void>((resolve) => {
    setTimeout(() => {
      resolve();
    }, 200);
  });

  try {
    screenshotDataUrl.value = await captureAreaAsImage();
  } catch (e) {
    Sentry.captureException(`截圖功能失敗:${e}`);
  }
  await store.uploadAndSetImage(screenshotDataUrl.value);
  const preloadUserImage = (): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (!store.userImage) {
        resolve();
        return;
      }
      const img = new Image();
      img.onload = () => {
        resolve();
      };
      img.onerror = (error) => {
        reject(error);
      };
      img.src = store.userImage;
    });
  };
  await preloadUserImage();
  routerTimeout = setTimeout(() => {
    isLoading.value = false;
    router.push({ name: 'ResultPage' });
  }, 5000);
};

onMounted(() => {
  loadedImages.value = 1;
});

onUnmounted(() => {
  if (routerTimeout) {
    clearTimeout(routerTimeout);
    routerTimeout = null;
  }
});
</script>

<style lang="scss" scoped>
.shadow {
  box-shadow: 10px 10px 10px #00000070;
}

.high-quality-image {
  image-rendering: -webkit-optimize-contrast;
  image-rendering: -moz-crisp-edges;
  image-rendering: pixelated;
  image-rendering: smooth;
  image-rendering: auto;
  image-rendering: high-quality;
  -ms-interpolation-mode: bicubic;
}
</style>
