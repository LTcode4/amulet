import { ref, type Ref } from 'vue';
import * as THREE from 'three';

export interface GashaponConfig {
  color: number;
  ballRadius?: number;
  cardImage?: string;
}

const CARD_ASPECT = 1538 / 1290;
const PAPER_START_SCALE = 1.3;
const PAPER_START_Y = 0.5;
const PAPER_END_Z = 2.2;

export function useThreeGashapon(container: Ref<HTMLDivElement | undefined>) {
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let renderer: THREE.WebGLRenderer;
  let gashaponTop: THREE.Group;
  let gashaponBottom: THREE.Group;
  let animationId: number;
  let paper: THREE.Group;
  let paperEndScale = 3;

  const isAnimating = ref(false);
  const rotationComplete = ref(false);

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
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(radius - thickness / 2, thickness / 2, 16, 96),
      materials.rim,
    );
    rim.rotation.x = Math.PI / 2;

    group.add(outer, inner, rim);
    return group;
  };

  const createGashapon = (config: GashaponConfig) => {
    const radius = config.ballRadius || 2;
    const mainColor = new THREE.Color(config.color);
    const lightColor = mainColor.clone().lerp(new THREE.Color(0xffffff), 0.55);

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

    gashaponTop.rotation.x = 0.25;
    gashaponBottom.rotation.x = 0.25;
  };

  const createPaper = (cardImage?: string) => {
    paper = new THREE.Group();
    const geometry = new THREE.PlaneGeometry(1, CARD_ASPECT);

    const front = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.05, side: THREE.FrontSide }),
    );
    if (cardImage) {
      new THREE.TextureLoader().load(cardImage, (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        const material = front.material as THREE.MeshBasicMaterial;
        material.map = texture;
        material.needsUpdate = true;
      });
    }

    const back = new THREE.Mesh(
      geometry.clone(),
      new THREE.MeshStandardMaterial({ color: 0xfbfaf6, roughness: 0.8 }),
    );
    back.rotation.y = Math.PI;
    back.position.z = -0.01;

    paper.add(front, back);
    paper.scale.setScalar(PAPER_START_SCALE);
    paper.position.set(0, PAPER_START_Y, 0);
    paper.rotation.set(-0.35, Math.PI, 0.25);
    paper.renderOrder = 2;
    scene.add(paper);

    const distance = camera.position.z - PAPER_END_Z;
    const visibleHeight = 2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const visibleWidth = visibleHeight * camera.aspect;
    paperEndScale = Math.min(visibleWidth * 0.75, (visibleHeight * 0.62) / CARD_ASPECT);
  };

  const startRenderLoop = () => {
    const render = () => {
      animationId = requestAnimationFrame(render);
      renderer.render(scene, camera);
    };
    render();
  };

  const initScene = (config: GashaponConfig) => {
    if (!container.value) return;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(
      75,
      container.value.clientWidth / container.value.clientHeight,
      0.1,
      1000,
    );
    camera.position.set(0, 0, 8);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(container.value.clientWidth, container.value.clientHeight);
    renderer.shadowMap.enabled = true;
    container.value.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 0.5));
    scene.add(new THREE.HemisphereLight(0xffffff, 0x666666, 0.6));
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.6);
    directionalLight.position.set(5, 6, 6);
    directionalLight.castShadow = true;
    scene.add(directionalLight);
    const rimLight = new THREE.DirectionalLight(0xffffff, 0.8);
    rimLight.position.set(-5, 2, -4);
    scene.add(rimLight);

    createGashapon(config);
    createPaper(config.cardImage);
    startRenderLoop();
  };

  const rotateGashapon = async () => {
    const duration = 2000;
    const startTime = Date.now();

    return new Promise<void>((resolve) => {
      const animate = () => {
        const progress = Math.min((Date.now() - startTime) / duration, 1);
        const angle = progress * Math.PI * 2;

        gashaponTop.rotation.y = angle;
        paper.rotation.y = Math.PI + Math.sin(angle) * 0.35;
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

        gashaponTop.position.y = easeProgress * 3;
        gashaponTop.rotation.z = easeProgress * Math.PI * 0.2;
        gashaponTop.rotation.x = 0.25 - easeProgress * 0.9;
        gashaponBottom.position.y = -easeProgress * 2.5;
        gashaponBottom.rotation.z = -easeProgress * Math.PI * 0.25;
        gashaponBottom.rotation.x = 0.25 + easeProgress * 0.6;

        const t = THREE.MathUtils.smoothstep(easeProgress, 0.15, 1);
        paper.rotation.set(-0.35 * (1 - t), Math.PI + t * Math.PI, 0.25 * (1 - t));
        paper.scale.setScalar(THREE.MathUtils.lerp(PAPER_START_SCALE, paperEndScale, t));
        paper.position.set(0, PAPER_START_Y * (1 - t), PAPER_END_Z * t);

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          resolve();
        }
      };
      animate();
    });
  };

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
