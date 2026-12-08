<template>
  <div class="w-full h-full bg-[#fff] overflow-hidden">
    <q-img
      no-spinner
      src="~/assets/images/home/bg.webp"
      alt="首頁背景"
      class="w-full h-full object-cover object-bottom bg-shadow" />

    <div
      class="absolute z-[2] top-0 overflow-hidden left-0 w-full h-[100%] flex flex-col flex-nowrap">
      <div
        ref="threeContainer"
        class="three-container"
        :class="{ 'scene-scale-animation': sceneScale }" />

      <div ref="glowElement" class="glow-effect" :style="glowStyle" />

      <div
        v-if="showWarning"
        class="warning-effect absolute z-[99999] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
        <div class="text-black text-[12.8cqw]">驚！</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import * as Sentry from '@sentry/vue';
import { ref, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { useCounterStore } from 'src/stores/store';
import { colors } from 'src/data/balls-message';
import { useThreeGashapon } from 'src/composables/play/useThreeGashapon';
import { useGlowEffect } from 'src/composables/play/useGlowEffect';

const router = useRouter();
const store = useCounterStore();

const threeContainer = ref<HTMLDivElement>();
const glowElement = ref<HTMLDivElement>();

const showWarning = ref(false);
const sceneScale = ref(false);

const { initScene, playAnimation, cleanup } = useThreeGashapon(threeContainer);
const { glowStyle, showGlow } = useGlowEffect();

let animationTimeout: ReturnType<typeof setTimeout> | null = null;
let routerTimeout: ReturnType<typeof setTimeout> | null = null;
let isLeaving = false;
const STAY_AFTER_REVEAL = 1500;

const startGashaponSequence = async () => {
  try {
    await playAnimation(() => {
      showGlow(2000);
    });
  } catch (e) {
    Sentry.captureException(`動畫執行失敗:${e}`);
  }
  if (isLeaving) return;
  routerTimeout = setTimeout(() => {
    router.push({ name: 'MakePage' });
  }, STAY_AFTER_REVEAL);
};

onMounted(async () => {
  if (!store.userCardId) {
    router.replace({ name: 'GamePage' });
    return;
  }

  if (store.userCardId === 6) {
    showWarning.value = true;

    setTimeout(() => {
      showWarning.value = false;

      setTimeout(() => {
        initScene({
          color: 0x000000,
          ballRadius: 2,
          cardImage: `/images/cards/${store.userCardId}.webp`,
        });

        sceneScale.value = true;

        animationTimeout = setTimeout(() => {
          startGashaponSequence();
        }, 1000);
      }, 500);
    }, 3000);
  } else {
    const cardColor = colors.find((color) => color.id === store.userCardId);
    if (!cardColor) {
      return;
    }

    initScene({
      color: cardColor.color,
      ballRadius: 2,
      cardImage: `/images/cards/${store.userCardId}.webp`,
    });

    animationTimeout = setTimeout(() => {
      startGashaponSequence();
    }, 500);
  }
});

onUnmounted(() => {
  isLeaving = true;
  if (animationTimeout) {
    clearTimeout(animationTimeout);
    animationTimeout = null;
  }
  if (routerTimeout) {
    clearTimeout(routerTimeout);
    routerTimeout = null;
  }
  cleanup();
});
</script>

<style scoped lang="scss">
.three-container {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
}

.scene-scale-animation {
  animation: scene-scale-up 1s ease-out forwards;
}

@keyframes scene-scale-up {
  0% {
    transform: scale(0.1);
    opacity: 0.5;
  }
  100% {
    transform: scale(1);
    opacity: 1;
  }
}

.glow-effect {
  position: absolute;
  top: 50%;
  left: 50%;
  background: radial-gradient(
    circle,
    rgba(255, 255, 153, 0.98) 0%,
    rgba(255, 255, 102, 0.9) 10%,
    rgba(255, 255, 51, 0.8) 25%,
    rgba(255, 255, 0, 0.6) 40%,
    rgba(255, 255, 0, 0) 70%,
    transparent 100%
  );
  border-radius: 50%;
  transform: translate(-50%, -50%);
  z-index: 0;
  pointer-events: none;
  filter: blur(1px);
  transition: none;
}

.warning-effect {
  animation: warning-sequence 3.5s ease-out forwards;
}

@keyframes warning-sequence {
  0% {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.3);
  }
  28.6% {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
  }
  28.6%,
  85.7% {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
    text-shadow:
      0 0 15px rgba(255, 255, 0, 0.6),
      0 0 25px rgba(255, 255, 0, 0.6),
      0 0 35px rgba(255, 255, 0, 0.6),
      0 0 45px rgba(255, 255, 0, 0.6);
  }
  100% {
    opacity: 0;
    transform: translate(-50%, -50%) scale(1);
    text-shadow:
      0 0 10px rgba(255, 255, 0, 0.6),
      0 0 20px rgba(255, 255, 0, 0.6),
      0 0 30px rgba(255, 255, 0, 0.6),
      0 0 40px rgba(255, 255, 0, 0.6);
  }
}
</style>
