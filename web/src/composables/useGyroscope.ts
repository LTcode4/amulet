import { ref, readonly } from 'vue';
import * as Sentry from '@sentry/vue';

const isGyroscopeEnabled = ref(false);
const isIOS = ref(false);
const hasPermission = ref(false);

const detectIOS = () => {
  const userAgent = window.navigator.userAgent.toLowerCase();
  return /iphone|ipad|ipod/.test(userAgent);
};

const needsPermission = () => {
  return (
    (typeof DeviceMotionEvent !== 'undefined' &&
      typeof (DeviceMotionEvent as any).requestPermission === 'function') ||
    (typeof DeviceOrientationEvent !== 'undefined' &&
      typeof (DeviceOrientationEvent as any).requestPermission === 'function')
  );
};

const requestGyroscopePermission = async (): Promise<boolean> => {
  try {
    isIOS.value = detectIOS();

    if (needsPermission()) {
      let permissionGranted = false;

      if (
        typeof DeviceMotionEvent !== 'undefined' &&
        typeof (DeviceMotionEvent as any).requestPermission === 'function'
      ) {
        const motionPermission = await (DeviceMotionEvent as any).requestPermission();
        if (motionPermission === 'granted') {
          permissionGranted = true;
        }
      }

      if (
        typeof DeviceOrientationEvent !== 'undefined' &&
        typeof (DeviceOrientationEvent as any).requestPermission === 'function'
      ) {
        const orientationPermission = await (DeviceOrientationEvent as any).requestPermission();
        if (orientationPermission === 'granted') {
          permissionGranted = true;
        }
      }

      if (!permissionGranted) {
        Sentry.captureException('陀螺儀權限被拒絕');
        return false;
      }
    }

    hasPermission.value = true;
    isGyroscopeEnabled.value = true;
    return true;
  } catch (e) {
    Sentry.captureException(`請求陀螺儀權限時出錯:${e}`);
    return false;
  }
};

const enableGyroscope = (
  onOrientation?: (event: DeviceOrientationEvent) => void,
  onMotion?: (event: DeviceMotionEvent) => void,
) => {
  if (!hasPermission.value) {
    Sentry.captureException('陀螺儀權限未獲取，無法啟用');
    return false;
  }

  try {
    if (onOrientation) {
      window.addEventListener('deviceorientation', onOrientation, true);
    }

    if (onMotion) {
      window.addEventListener('devicemotion', onMotion, true);
    }

    if ((window as any).DeviceOrientationAbsoluteEvent && onOrientation) {
      window.addEventListener('deviceorientationabsolute', onOrientation, true);
    }

    isGyroscopeEnabled.value = true;
    return true;
  } catch (e) {
    Sentry.captureException(`啟用陀螺儀監聽時出錯:${e}`);
    return false;
  }
};

const disableGyroscope = (
  onOrientation?: (event: DeviceOrientationEvent) => void,
  onMotion?: (event: DeviceMotionEvent) => void,
) => {
  try {
    if (onOrientation) {
      window.removeEventListener('deviceorientation', onOrientation);
      window.removeEventListener('deviceorientationabsolute', onOrientation);
    }

    if (onMotion) {
      window.removeEventListener('devicemotion', onMotion);
    }

    isGyroscopeEnabled.value = false;
  } catch (e) {
    Sentry.captureException(`禁用陀螺儀監聽時出錯:${e}`);
  }
};

export function useGyroscope() {
  return {
    isGyroscopeEnabled: readonly(isGyroscopeEnabled),
    isIOS: readonly(isIOS),
    hasPermission: readonly(hasPermission),
    requestGyroscopePermission,
    enableGyroscope,
    disableGyroscope,
    needsPermission,
  };
}
