<template>
  <div class="relative w-full h-full overflow-hidden">
    <q-img
      no-spinner
      src="~/assets/images/result/bg.webp"
      alt="首頁背景"
      class="absolute inset-0 w-full h-full"
      fit="cover" />
    <div class="page-scroll">
      <div class="relative w-full min-h-full flex flex-col flex-nowrap items-center pb-[6%]">
        <q-img
          no-spinner
          src="~/assets/images/result/title.webp"
          alt="圖片生成成功"
          class="w-full shrink-0 mt-[4%]" />
        <div class="flex-1 w-full flex flex-col justify-center items-center">
          <div v-if="store.userImage" class="w-[80.8%] shrink-0 mt-[3%]">
            <img
              :src="store.userImage"
              alt="結果御守"
              id="btn-download-img"
              class="shadow w-full downloadable" />
            <p v-if="isLineApp()" class="mt-2">可長按下載圖片</p>
          </div>
          <article class="w-[81%] shrink-0 mt-[7%] space-y-5">
            <ZoomOut
              id="btn-share"
              :can-animate="false"
              @emit="share()"
              class="btn share relative h3 w-full cursor-pointer text-white bg-black p-[5%] rounded-[10px]">
              分享
            </ZoomOut>
            <div class="w-full flex flex-nowrap items-center justify-center space-x-5">
              <ZoomOut
                id="btn-go-home"
                class="btn w-full h3 cursor-pointer text-white bg-black py-[3%] rounded-[10px]"
                @emit="toHome()">
                回至首頁
              </ZoomOut>
              <ZoomOut
                v-if="!isLineApp()"
                id="btn-download"
                class="btn w-full h3 cursor-pointer text-black border border-black font-black py-[3%] rounded-[10px] relative"
                @emit="download()">
                下載
                <q-img
                  no-spinner
                  src="~/assets/images/home/star.webp"
                  alt="星星"
                  class="w-[30%] absolute -right-[13px] top-[5px] pointer-events-none -translate-y-1/2" />
              </ZoomOut>
            </div>
          </article>
        </div>
      </div>
    </div>

    <q-dialog v-model="showSharePanel">
      <q-card class="w-[90vw] max-w-[360px] rounded-[15px] p-5 text-black">
        <p class="text-center font-black text-lg mb-1">分享給好友</p>
        <p class="text-center text-sm text-gray-600 mb-4">把御守的祝福傳給朋友吧</p>
        <div class="grid grid-cols-2 gap-3">
          <button
            id="btn-share-line"
            class="share-option bg-[#06C755] text-white"
            @click="openShareWindow('line')">
            LINE
          </button>
          <button
            id="btn-share-facebook"
            class="share-option bg-[#1877F2] text-white"
            @click="openShareWindow('facebook')">
            Facebook
          </button>
          <button
            id="btn-share-copy"
            class="share-option bg-black text-white"
            @click="copyShareLink()">
            複製連結
          </button>
          <button
            id="btn-share-download"
            class="share-option border border-black text-black"
            @click="download()">
            下載圖片
          </button>
        </div>
      </q-card>
    </q-dialog>
  </div>
</template>
<script setup lang="ts">
import * as Sentry from '@sentry/vue';
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { copyToClipboard, Notify } from 'quasar';
import { useCounterStore } from 'src/stores/store';
import ZoomOut from 'src/components/ZoomOut.vue';
import { colors } from 'src/data/balls-message';

const store = useCounterStore();
const router = useRouter();
const useColor = computed(() => {
  return colors.find((color) => color.id === store.userCardId);
});
const toHome = () => {
  router.push({ name: 'HomePage' });
};
const download = () => {
  const a = document.createElement('a');
  const src = store.userImageData ?? store.userImage;
  if (src) {
    a.href = src;
    a.download = `${useColor.value ? useColor.value.name : '專屬御守'}.jpg`;
    a.click();
  }
};
const shareText =
  '我幫你求了一個御守🙏 五行能量加持，願你平安順心、好運連連！點開收下你的專屬祝福吧～';
let shareFiles: File[] | null = null;
const prepareShareFiles = async () => {
  const src = store.userImageData ?? store.userImage;
  if (!src) return;
  try {
    const blob = await (await fetch(src)).blob();
    const ext = blob.type === 'image/png' ? 'png' : 'jpg';
    shareFiles = [new File([blob], `amulet.${ext}`, { type: blob.type || 'image/jpeg' })];
  } catch (e) {
    Sentry.captureException(`分享圖片讀取失敗:${e}`);
  }
};

const getShareUrl = () => store.shareUrl ?? `${window.location.origin}?openExternalBrowser=1`;

const showSharePanel = ref(false);
const fallbackShare = () => {
  showSharePanel.value = true;
};

const openShareWindow = (target: 'line' | 'facebook') => {
  const url = encodeURIComponent(getShareUrl());
  const text = encodeURIComponent(shareText);
  const shareLink =
    target === 'line'
      ? `https://social-plugins.line.me/lineit/share?url=${url}&text=${text}`
      : `https://www.facebook.com/sharer/sharer.php?u=${url}`;
  window.open(shareLink, '_blank', 'noopener,noreferrer,width=600,height=640');
};

const copyShareLink = async () => {
  try {
    await copyToClipboard(`${shareText} ${getShareUrl()}`);
    Notify.create({ message: '已複製分享連結，貼給朋友吧！', position: 'top' });
  } catch {
    Notify.create({ message: '複製失敗，請手動複製網址', position: 'top' });
  }
};

const share = () => {
  const text = shareText;
  const url = getShareUrl();
  if (!navigator.share) {
    fallbackShare();
    return;
  }
  const withFiles = shareFiles ? { text, url, files: shareFiles } : null;
  const canShareFiles = withFiles && (!navigator.canShare || navigator.canShare(withFiles));
  const shareData = canShareFiles && withFiles ? withFiles : { text, url };
  navigator.share(shareData).catch((e) => {
    if ((e as DOMException)?.name === 'AbortError') return;
    Sentry.captureException(`分享失敗:${e}`);
    fallbackShare();
  });
};

const isLineApp = () => {
  return /Line/i.test(navigator.userAgent);
};

onMounted(() => {
  if (!store.userImage) {
    toHome();
    return;
  }
  void prepareShareFiles();
});
</script>
<style lang="scss" scoped>
.share-option {
  padding: 12px 0;
  border-radius: 10px;
  font-weight: 700;
  cursor: pointer;
}
.share::before {
  content: '';
  position: absolute;
  width: calc(100% - 5px);
  height: calc(100% - 5px);
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  border: 1px solid #fff;
  border-radius: 10px;
}
</style>
