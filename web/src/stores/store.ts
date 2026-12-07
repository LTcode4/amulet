import { defineStore } from 'pinia';
import { sdk } from 'src/boot/axios';
import * as Sentry from '@sentry/vue';

interface CounterState {
  userCardId: number | null;
  userText: string | null;
  userImage: string | null;
  // 本機產生的圖片 dataURL，分享/下載用（避免跨域 fetch CloudFront 的 CORS 問題）
  userImageData: string | null;
  shareUrl: string | null;
}

export const useCounterStore = defineStore('counter', {
  state: (): CounterState => ({
    userCardId: 1,
    userText: null,
    userImage: null,
    userImageData: null,
    shareUrl: null,
  }),
  getters: {},
  actions: {
    reseat() {
      this.userCardId = 1;
      this.userText = null;
      this.userImage = null;
      this.userImageData = null;
      this.shareUrl = null;
    },
    getName() {
      let result = null;
      switch (this.userCardId) {
        case 1:
          result = '木';
          break;
        case 2:
          result = '金';
          break;
        case 3:
          result = '水';
          break;
        case 4:
          result = '火';
          break;
        case 5:
          result = '土';
          break;
        case 6:
          result = '日';
          break;
        default:
          break;
      }
      return result;
    },
    setUserText(value: string) {
      this.userText = value;
    },
    setUserCardId(value: number) {
      this.userCardId = value;
    },
    setUserGeneratedImage(url: string) {
      this.userImage = url;
    },
    async uploadAndSetImage(imageBase64: string) {
      this.userImageData = imageBase64 || null;
      try {
        const result = await sdk.uploadImageToServer(imageBase64, this.userCardId);
        const imageUrl = result.url ?? `${process.env.IMAGE_API_URL}/images/${result.filename}`;
        this.setUserGeneratedImage(imageUrl);
        this.shareUrl = result.shareUrl ?? null;
      } catch (e) {
        Sentry.captureException(`圖片API上傳失敗:${e}`);
        throw e;
      }
    },
  },
});
