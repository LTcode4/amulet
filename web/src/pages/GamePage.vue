<template>
  <div class="w-full h-full bg-[#868686]">
    <div class="game-bg">
      <q-img
        no-spinner
        src="~/assets/images/game/bg.webp"
        alt="首頁背景"
        class="w-full h-full bg-shadow" />
      <div class="game-hole">
        <GameBox @click="play()" ref="gameBoxRef" id="btn-play" class="button" />
      </div>
    </div>
    <article
      class="game-article absolute z-[2] left-0 top-0 w-full h-full flex flex-col flex-nowrap">
      <GameHeader ref="gameHeaderRef" />
      <div class="flex-1 relative">
        <div class="start relative mx-auto top-[5%]">
          <q-img
            no-spinner
            ref="startButtonRef"
            src="~/assets/images/home/start.webp"
            alt="五行運轉按鈕"
            class="w-full opacity-1 transform downloadable"
            :style="{
              transform: `rotate(${currentRotation}deg)`,
              transition: 'none',
            }"
            @mousedown="startLongPress"
            @touchstart="startLongPress"
            @mouseup="endLongPress"
            @touchend="endLongPress"
            @mouseleave="endLongPress" />
          <div
            class="absolute h3 pointer-events-none top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-white font-bold text-center shadow-xl"
            style="
              text-shadow:
                0 0 5px #000000,
                0 0 5px #000000,
                0 0 5px #000000;
            ">
            {{ showContinueText ? '請繼續長按' : '扭轉' }}
          </div>
        </div>
      </div>
    </article>
    <div
      v-if="isText"
      class="w-full px-[20px] absolute z-[3] bottom-[2%] text-center animate-fade-in"
      :class="{ 'animate-pulse': showPulse }">
      <div class="h2 text-[#000] font-bold">請取出扭蛋</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useGtm } from '@gtm-support/vue-gtm';
import { ref, onBeforeUnmount, onMounted } from 'vue';
import { useCounterStore } from 'src/stores/store';
import { useRouter } from 'vue-router';
import GameHeader from 'src/components/GameHeader.vue';
import GameBox from 'src/components/GameBox.vue';
import { GameHeaderInstance, GameBoxInstance } from 'src/types';

const gtm = useGtm();
const store = useCounterStore();
const router = useRouter();

const gameHeaderRef = ref<GameHeaderInstance | null>(null);
const gameBoxRef = ref<GameBoxInstance | null>(null);
const startButtonRef = ref(null);
const isText = ref(false);
const showPulse = ref(false);
const isPressed = ref(false);
const isRotating = ref(false);
const showContinueText = ref(false);
const remainingTime = ref(2000);
const totalRequiredTime = 2000;

let pressTimer: ReturnType<typeof setTimeout> | null = null;
let checkInterval: ReturnType<typeof setInterval> | undefined;
let pressStartTime = 0;
let accumulatedTime = 0;
let hasExecuted = false;

const currentRotation = ref(0);
const rotationSpeed = ref(180);
let lastUpdateTime = 0;

const handleStartClick = () => {
  if (hasExecuted) return;
  if (!gameHeaderRef.value || !gameBoxRef.value) return;

  showContinueText.value = false;

  const closestBallData = gameHeaderRef.value.findClosestBallToBottom();
  if (!closestBallData) return;

  store.setUserCardId(closestBallData.ball.id);
  const { ball } = closestBallData;

  ball.body.velocity.set(0, -40, 0);
  ball.body.angularVelocity.set(0, 0, 0);

  ball.body.collisionFilterGroup = 0;
  ball.body.collisionFilterMask = 0;

  ball.isTransferring = true;

  clearInterval(checkInterval);
  checkInterval = setInterval(() => {
    if (ball.body.position.y < -15) {
      clearInterval(checkInterval);

      if (gameBoxRef.value) {
        gameBoxRef.value.receiveBall(ball);
      }
    }
  }, 16);
  setTimeout(() => {
    isText.value = true;
    setTimeout(() => {
      showPulse.value = true;
    }, 500);
  }, 1200);
};

const updateRotation = () => {
  if (!isRotating.value) return;

  const now = Date.now();
  const deltaTime = (now - lastUpdateTime) / 1000;
  lastUpdateTime = now;

  const rotationIncrement = rotationSpeed.value * deltaTime;
  currentRotation.value = (currentRotation.value + rotationIncrement) % 360;

  requestAnimationFrame(updateRotation);
};

const startLongPress = (event: MouseEvent | TouchEvent) => {
  event.preventDefault();

  if (gtm) {
    gtm.trackEvent({
      event: 'manual_button_click',
      click_id: 'btn-start',
    });
  }

  if (hasExecuted) return;

  isPressed.value = true;
  showContinueText.value = false;
  pressStartTime = Date.now();
  lastUpdateTime = Date.now();

  remainingTime.value = totalRequiredTime - accumulatedTime;

  pressTimer = setTimeout(() => {
    if (isPressed.value && !hasExecuted) {
      handleStartClick();
      hasExecuted = true;
    }
  }, remainingTime.value);

  isRotating.value = true;
  requestAnimationFrame(updateRotation);
};

const endLongPress = () => {
  if (!isPressed.value) return;

  isPressed.value = false;
  isRotating.value = false;

  const currentTime = Date.now();
  const pressedTime = currentTime - pressStartTime;
  accumulatedTime += pressedTime;

  if (pressTimer) {
    clearTimeout(pressTimer);
  }

  if (accumulatedTime < totalRequiredTime && !hasExecuted) {
    showContinueText.value = true;
  }
};

const play = () => {
  if (isText.value) {
    if (Math.random() <= 0.1) {
      store.setUserCardId(6);
    }
    router.push({ name: 'PlayPage' });
  }
};

onBeforeUnmount(() => {
  clearInterval(checkInterval);
  if (pressTimer) {
    clearTimeout(pressTimer);
  }
  isRotating.value = false;
});

onMounted(() => {
  currentRotation.value = 0;
  lastUpdateTime = Date.now();
});
</script>

<style scoped>
@keyframes start {
  0% {
    transform: rotateZ(0deg) scale(0);
    opacity: 0;
  }
  100% {
    transform: rotateZ(360deg) scale(1);
    opacity: 1;
  }
}

@keyframes fade-in {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.7;
  }
}

.game-bg {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 100%;
  width: max(100%, calc(100cqh * 1080 / 1727));
  aspect-ratio: 1080 / 1727;
  transform: translate(-50%, -50%);
}

.game-hole {
  position: absolute;
  left: 29.63%;
  top: 60.683%;
  width: 40.741%;
  height: 28.257%;
}

.bg-shadow {
  filter: drop-shadow(0 -20px 10px #00000063);
}

@media screen and (min-width: 768px), screen and (orientation: landscape) {
  .game-article {
    top: 0 !important;
    height: 100% !important;
  }
}

.start {
  width: 30%;
  width: min(30%, 18cqh);
  animation: start 1s linear forwards;
}

.animate-fade-in {
  animation: fade-in 0.8s ease-out forwards;
}

.animate-pulse {
  animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}
</style>
