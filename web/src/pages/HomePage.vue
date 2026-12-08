<template>
  <div @click="toGame" class="home-page button cursor-pointer">
    <img
      src="~/assets/images/home/bg.webp"
      alt="首頁背景"
      class="w-full h-full absolute top-0 left-0 object-cover" />
    <div class="page-scroll">
      <article
        class="relative w-full min-h-full flex flex-col flex-nowrap justify-between items-center pb-[4%]">
        <div class="relative w-full shrink-0">
          <q-img
            no-spinner
            src="~/assets/images/home/title.webp"
            alt="五行運轉 扭轉人生"
            class="w-full" />
          <q-img
            no-spinner
            src="~/assets/images/home/egg.webp"
            alt="扭轉人生"
            class="w-[22%] absolute bottom-[4%] left-[23%]" />
        </div>
        <div class="relative w-[90%] shrink-0 -my-[18%]">
          <q-img
            no-spinner
            src="~/assets/images/home/start.webp"
            alt="五行運轉按鈕"
            class="w-full opacity-[0.1]"
            :class="{ start: type === 3 }" />
          <TypeWriter
            v-if="type === 1"
            class="home-text"
            :text="[
              {
                text: '宇宙的能量在此',
                class: 'h3 text-[#000] ',
              },
              {
                text: '&nbsp;凝聚',
                class: 'h2 text-green',
              },
              {
                text: '，五行運轉的',
                class: 'h3 text-[#000]',
              },
              {
                text: '&nbsp;神奇力量&nbsp;',
                class: 'h2 text-primary',
              },
              {
                text: ' 等待著您的探索與發現！',
                class: 'h3',
              },
            ]"
            :speed="100"
            :isCursor="true" />
          <TypeWriter
            v-if="type === 2"
            class="home-text"
            :text="[{ text: '請點擊畫面開始', class: 'h2 text-[#000]' }]"
            :speed="100"
            :isCursor="true" />
        </div>

        <div class="w-[90%] shrink-0 relative z-[1] flex-col flex">
          <div class="justify-center flex">
            <img src="~/assets/images/home/amulet1.webp" alt="健康御守" class="w-[30%] amulet" />
            <img src="~/assets/images/home/amulet2.webp" alt="財富御守" class="w-[32.5%] amulet" />
          </div>
          <div class="flex -mt-[12%]">
            <img
              src="~/assets/images/home/amulet3.webp"
              alt="順利御守"
              style="animation-delay: 0.5s"
              class="w-[33%] relative amulet left-[6%]" />
            <img
              src="~/assets/images/home/amulet4.webp"
              alt="好運御守"
              style="animation-delay: 0.75s"
              class="w-[28%] amulet z-[2]" />
            <img
              src="~/assets/images/home/amulet5.webp"
              alt="平安御守"
              style="animation-delay: 0.5s"
              class="w-[39%] relative amulet right-[8%]" />
          </div>
        </div>
      </article>
    </div>
  </div>
</template>

<script setup lang="ts">
import * as Sentry from '@sentry/vue';
import { useGtm } from '@gtm-support/vue-gtm';
import { ref, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { useCounterStore } from 'src/stores/store';
import { useGyroscope } from 'src/composables/useGyroscope';
import TypeWriter from 'src/components/TypeWriter.vue';

const gtm = useGtm();
const store = useCounterStore();
const router = useRouter();
const timeout1 = ref<ReturnType<typeof setTimeout> | null>(null);
const timeout2 = ref<ReturnType<typeof setTimeout> | null>(null);
const type = ref(1);

const { requestGyroscopePermission } = useGyroscope();

const init = () => {
  timeout1.value = setTimeout(() => {
    type.value = 2;
  }, 4500);
};

const toGame = async () => {
  if (type.value === 2) {
    type.value = 3;

    if (gtm) {
      gtm.trackEvent({
        event: 'manual_button_click',
        click_id: 'btn-home',
      });
    }

    try {
      await requestGyroscopePermission();
    } catch (e) {
      Sentry.captureException(`陀螺儀權限請求失敗:${e}`);
    }

    timeout2.value = setTimeout(() => {
      router.push({ name: 'GamePage' });
    }, 1000);
  }
};

onMounted(() => {
  store.reseat();
  init();
});

onUnmounted(() => {
  if (timeout1.value !== null) {
    clearTimeout(timeout1.value);
    timeout1.value = null;
  }
  if (timeout2.value !== null) {
    clearTimeout(timeout2.value);
    timeout2.value = null;
  }
});
</script>

<style lang="scss" scoped>
@keyframes amulet {
  0% {
    transform: translateY(0%);
  }
  50% {
    transform: translateY(5px);
  }
  100% {
    transform: translateY(0%);
  }
}
@keyframes start {
  0% {
    transform: rotateZ(0deg) scale(1);
    opacity: 0.1;
  }
  100% {
    transform: rotateZ(360deg) scale(0);
    opacity: 1;
  }
}

.home-page {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.home-text {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 111%;
  padding: 0 20px;
  transform: translate(-50%, -50%);
}

.amulet {
  animation: amulet 1s linear forwards infinite;
}
.start {
  position: relative;
  z-index: 2;
  animation: start 1s linear forwards;
}
</style>
