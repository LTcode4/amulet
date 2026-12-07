import { ref, type Ref } from 'vue';
import * as THREE from 'three';

export interface GashaponConfig {
  color: number;
  ballRadius?: number;
}

export function useThreeGashapon(container: Ref<HTMLDivElement | undefined>) {
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let renderer: THREE.WebGLRenderer;
  let gashaponTop: THREE.Group;
  let gashaponBottom: THREE.Group;
  let animationId: number;

  const isAnimating = ref(false);
  const rotationComplete = ref(false);

  // 創建方格紋理
  const createGridTexture = (color: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    const mainColor = new THREE.Color(color);
    const darkerColor = mainColor.clone().multiplyScalar(0.5);
    const gridSize = 64;

    for (let x = 0; x < 512; x += gridSize) {
      for (let y = 0; y < 512; y += gridSize) {
        const isEven = ((x + y) / gridSize) % 2 === 0;
        ctx.fillStyle = isEven ? darkerColor.getStyle() : mainColor.getStyle();
        ctx.fillRect(x, y, gridSize, gridSize);
      }
    }

    return new THREE.CanvasTexture(canvas);
  };

  // 建立半顆扭蛋殼：外殼 + 內壁 + 圓弧邊緣，打開時看得到殼的厚度（3D）
  const createShellHalf = (
    radius: number,
    isTop: boolean,
    materials: {
      outer: THREE.Material;
      inner: THREE.Material;
      rim: THREE.Material;
    },
  ) => {
    const group = new THREE.Group();
    const thickness = radius * 0.08;
    const innerRadius = radius - thickness;
    const thetaStart = isTop ? 0 : Math.PI / 2;

    const outer = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 64, 32, 0, Math.PI * 2, thetaStart, Math.PI / 2),
      materials.outer,
    );
    const inner = new THREE.Mesh(
      new THREE.SphereGeometry(innerRadius, 64, 32, 0, Math.PI * 2, thetaStart, Math.PI / 2),
      materials.inner,
    );
    // 殼的切口：圓環把外殼與內壁接起來
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(radius - thickness / 2, thickness / 2, 16, 96),
      materials.rim,
    );
    rim.rotation.x = Math.PI / 2;

    group.add(outer, inner, rim);
    return group;
  };

  // 創建扭蛋幾何體
  const createGashapon = (config: GashaponConfig) => {
    const radius = config.ballRadius || 2;
    const mainColor = new THREE.Color(config.color);
    const lightColor = mainColor.clone().lerp(new THREE.Color(0xffffff), 0.55);

    // 上半部 - 半透明亮面塑膠
    gashaponTop = createShellHalf(radius, true, {
      outer: new THREE.MeshPhysicalMaterial({
        color: mainColor,
        transparent: true,
        opacity: 0.55,
        roughness: 0.12,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        depthWrite: false,
      }),
      inner: new THREE.MeshPhysicalMaterial({
        color: lightColor,
        transparent: true,
        opacity: 0.4,
        roughness: 0.2,
        side: THREE.BackSide,
        depthWrite: false,
      }),
      rim: new THREE.MeshPhysicalMaterial({
        color: lightColor,
        transparent: true,
        opacity: 0.8,
        roughness: 0.15,
        clearcoat: 1,
      }),
    });
    scene.add(gashaponTop);

    // 下半部 - 方格紋理實心塑膠
    gashaponBottom = createShellHalf(radius, false, {
      outer: new THREE.MeshPhysicalMaterial({
        map: createGridTexture(config.color),
        roughness: 0.3,
        clearcoat: 0.6,
        clearcoatRoughness: 0.2,
      }),
      inner: new THREE.MeshStandardMaterial({
        color: lightColor,
        roughness: 0.6,
        side: THREE.BackSide,
      }),
      rim: new THREE.MeshPhysicalMaterial({
        color: lightColor,
        roughness: 0.3,
        clearcoat: 0.8,
      }),
    });
    scene.add(gashaponBottom);

    // 稍微俯視，讓球體有立體感
    gashaponTop.rotation.x = 0.25;
    gashaponBottom.rotation.x = 0.25;
  };

  // 渲染循環
  const startRenderLoop = () => {
    const render = () => {
      animationId = requestAnimationFrame(render);
      renderer.render(scene, camera);
    };
    render();
  };

  // 初始化場景
  const initScene = (config: GashaponConfig) => {
    if (!container.value) return;

    // 創建場景和相機
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(
      75,
      container.value.clientWidth / container.value.clientHeight,
      0.1,
      1000,
    );
    camera.position.set(0, 0, 8);

    // 創建渲染器
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(container.value.clientWidth, container.value.clientHeight);
    renderer.shadowMap.enabled = true;
    container.value.appendChild(renderer.domElement);

    // 添加光源：環境光 + 主光 + 背光輪廓，讓殼有立體層次
    scene.add(new THREE.AmbientLight(0xffffff, 0.5));
    scene.add(new THREE.HemisphereLight(0xffffff, 0x666666, 0.6));
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.6);
    directionalLight.position.set(5, 6, 6);
    directionalLight.castShadow = true;
    scene.add(directionalLight);
    const rimLight = new THREE.DirectionalLight(0xffffff, 0.8);
    rimLight.position.set(-5, 2, -4);
    scene.add(rimLight);

    // 創建扭蛋
    createGashapon(config);
    startRenderLoop();
  };

  // 創建扭蛋幾何體 - 移除這個重複的函數定義
  // 創建方格紋理 - 移除這個重複的函數定義

  // 旋轉動畫
  const rotateGashapon = async () => {
    const duration = 2000;
    const startTime = Date.now();

    return new Promise<void>((resolve) => {
      const animate = () => {
        const progress = Math.min((Date.now() - startTime) / duration, 1);
        const angle = progress * Math.PI * 2;

        gashaponTop.rotation.y = angle;
        gashaponBottom.rotation.y = angle;

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          rotationComplete.value = true;
          resolve();
        }
      };
      animate();
    });
  };

  // 開啟動畫
  // onHalfOpen：扭蛋打開到一半時觸發（顯示御守）
  const openGashapon = async (onHalfOpen?: () => void) => {
    const duration = 3000;
    const startTime = Date.now();
    let hasTriggeredCallback = false;

    return new Promise<void>((resolve) => {
      const animate = () => {
        const progress = Math.min((Date.now() - startTime) / duration, 1);
        const easeProgress =
          progress < 0.5 ? 4 * progress * progress * progress : 1 - (-2 * progress + 2) ** 3 / 2;

        if (easeProgress >= 0.5 && !hasTriggeredCallback && onHalfOpen) {
          hasTriggeredCallback = true;
          onHalfOpen();
        }

        // 上下殼分開，並往鏡頭翻轉，露出殼的內壁與厚度
        gashaponTop.position.y = easeProgress * 3;
        gashaponTop.rotation.z = easeProgress * Math.PI * 0.2;
        gashaponTop.rotation.x = 0.25 - easeProgress * 0.9;
        gashaponBottom.position.y = -easeProgress * 2.5;
        gashaponBottom.rotation.z = -easeProgress * Math.PI * 0.25;
        gashaponBottom.rotation.x = 0.25 + easeProgress * 0.6;

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          resolve();
        }
      };
      animate();
    });
  };

  // 主動畫流程
  const playAnimation = async (onHalfOpen?: () => void) => {
    if (isAnimating.value) return;
    isAnimating.value = true;

    try {
      await rotateGashapon();
      await openGashapon(onHalfOpen);
    } finally {
      isAnimating.value = false;
    }
  };

  // 渲染循環 - 移除重複定義

  // 清理資源
  const cleanup = () => {
    if (animationId) cancelAnimationFrame(animationId);
    if (scene) {
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry?.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        materials.forEach((m) => {
          (m as THREE.MeshStandardMaterial).map?.dispose();
          m.dispose();
        });
      });
      scene.clear();
    }
    if (renderer) renderer.dispose();
  };

  return {
    initScene,
    playAnimation,
    cleanup,
    isAnimating,
    rotationComplete,
  };
}
