<template>
  <div class="container">
    <canvas ref="canvasRef" class="canvas"></canvas>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useCounterStore } from 'src/stores/store';
import * as THREE from 'three';
import { colors } from 'src/data/balls-message';
import {
  createCapsule as createSharedCapsule,
  createCapsuleMaterials,
  addCapsuleLights,
  disposeCapsuleResources,
  type CapsuleMaterials,
} from 'src/composables/play/capsule';

const store = useCounterStore();
const canvasRef = ref<HTMLCanvasElement | null>(null);
const useColor = computed(() => {
  return colors.find((color) => color.id === store.userCardId);
});

let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let renderer: THREE.WebGLRenderer;
let capsule: THREE.Group;
const stars: THREE.Mesh[] = [];
let hammer: THREE.Group;
let animationId: number | null = null;

let isDragging = false;
let previousMousePosition = { x: 0, y: 0 };
const targetRotation = { x: 0, y: 0 };
const currentRotation = { x: 0, y: 0 };

let capsuleMaterials: CapsuleMaterials | null = null;
const createCapsule = (): THREE.Group => {
  const color = store.userCardId === 6 ? 0x222222 : useColor.value?.color ?? 0x8ec743;
  capsuleMaterials = createCapsuleMaterials(color);
  const shared = createSharedCapsule(1, capsuleMaterials, { paper: false });
  const [bottom, seam, top] = [...shared.children];
  const topGroup = new THREE.Group();
  topGroup.add(top);
  const bottomGroup = new THREE.Group();
  bottomGroup.add(bottom, seam);
  const group = new THREE.Group();
  group.add(topGroup, bottomGroup);
  return group;
};

const createStar = (): THREE.Mesh => {
  const starShape = new THREE.Shape();
  const outerRadius = 0.1;
  const innerRadius = 0.05;
  const spikes = 5;

  for (let i = 0; i < spikes * 2; i += 1) {
    const angle = (i / (spikes * 2)) * Math.PI * 2;
    const radius = i % 2 === 0 ? outerRadius : innerRadius;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;

    if (i === 0) {
      starShape.moveTo(x, y);
    } else {
      starShape.lineTo(x, y);
    }
  }

  const extrudeSettings = {
    depth: 0.015,
    bevelEnabled: true,
    bevelSegments: 8,
    steps: 5,
    bevelSize: 0.08,
    bevelThickness: 0.06,
  };

  const geometry = new THREE.ExtrudeGeometry(starShape, extrudeSettings);
  const material = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    shininess: 150,
    specular: 0xffffff,
    reflectivity: 10,
    transparent: true,
    opacity: 0.9,
    emissive: 0xffffff,
    emissiveIntensity: 0.1,
  });

  return new THREE.Mesh(geometry, material);
};

const createHammer = (): THREE.Group => {
  const group = new THREE.Group();

  const headGeometry = new THREE.BoxGeometry(0.65, 0.45, 0.45);
  const headMaterial = new THREE.MeshPhongMaterial({
    color: 0x4a4a4a,
    shininess: 60,
    specular: 0x888888,
  });
  const head = new THREE.Mesh(headGeometry, headMaterial);
  head.position.y = 0.45 + 0.3;

  const handleGeometry = new THREE.CylinderGeometry(0.06, 0.06, 0.9);
  const handleMaterial = new THREE.MeshPhongMaterial({
    color: 0xcd853f,
    shininess: 30,
  });
  const handle = new THREE.Mesh(handleGeometry, handleMaterial);
  handle.position.y = 0.45;

  group.add(head);
  group.add(handle);

  return group;
};

const getCanvasSize = (): { width: number; height: number } => {
  const container = canvasRef.value?.parentElement;
  const size = container ? Math.min(container.clientWidth, container.clientHeight) : 300;
  return { width: size, height: size };
};

const initScene = (): void => {
  if (!canvasRef.value) return;

  scene = new THREE.Scene();

  const { width, height } = getCanvasSize();

  camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
  camera.position.set(0, 0, 5);

  renderer = new THREE.WebGLRenderer({
    canvas: canvasRef.value,
    antialias: true,
    alpha: true,
  });
  renderer.setSize(width, height);
  renderer.setClearColor(0x000000, 0);

  addCapsuleLights(scene);

  capsule = createCapsule();
  scene.add(capsule);

  for (let i = 0; i < 3; i += 1) {
    const star = createStar();
    stars.push(star);
    scene.add(star);
  }

  hammer = createHammer();
  hammer.position.set(1.3, 0.1, 0);
  scene.add(hammer);
};

const animate = (): void => {
  const time = Date.now() * 0.001;

  stars.forEach((star, index) => {
    const radius = 1.5;
    const speed = 1 + index * 0.3;
    const heightOffset = Math.sin(time * speed * 2) * 0.5;

    star.position.x = Math.cos(time * speed + index * Math.PI) * radius;
    star.position.z = Math.sin(time * speed + index * Math.PI) * radius;
    star.position.y = heightOffset;

    star.rotation.x += 0.02;
    star.rotation.y += 0.03;
    star.rotation.z += 0.03;
  });

  const hammerTime = time * 5;

  const swingAngle = Math.sin(hammerTime) * 0.5;
  hammer.rotation.z = swingAngle;

  const hammerLength = 0.75;
  const hammerHeadX = hammer.position.x + Math.sin(-swingAngle) * hammerLength;
  const hammerHeadY = hammer.position.y + Math.cos(-swingAngle) * hammerLength;

  const distanceToTarget = Math.sqrt(hammerHeadX ** 2 + hammerHeadY ** 2);
  const isColliding = distanceToTarget < 1.3;

  if (isColliding) {
    const shakeIntensity = (1.3 - distanceToTarget) * 0.6;
    capsule.position.x = (Math.random() - 0.5) * shakeIntensity;
    capsule.position.y = (Math.random() - 0.5) * shakeIntensity;
    capsule.position.z = (Math.random() - 0.5) * shakeIntensity;
    capsule.rotation.x = (Math.random() - 0.5) * shakeIntensity * 0.7;
    capsule.rotation.z = (Math.random() - 0.5) * shakeIntensity * 0.7;

    const openAmount = shakeIntensity * 0.6;
    const pulseEffect = Math.sin(time * 15) * 0.1;
    capsule.children[0].position.y = openAmount + pulseEffect;
    capsule.children[1].position.y = -(openAmount + pulseEffect);

    capsule.children[0].rotation.x = openAmount * 0.3;
    capsule.children[1].rotation.x = -openAmount * 0.3;
  } else {
    capsule.position.x *= 0.82;
    capsule.position.y *= 0.82;
    capsule.position.z *= 0.82;
    capsule.rotation.x *= 0.82;
    capsule.rotation.z *= 0.82;

    capsule.children[0].position.y *= 0.75;
    capsule.children[1].position.y *= 0.75;
    capsule.children[0].rotation.x *= 0.75;
    capsule.children[1].rotation.x *= 0.75;
  }

  currentRotation.y += (targetRotation.y - currentRotation.y) * 0.05;

  camera.position.x = Math.sin(currentRotation.y) * 5;
  camera.position.z = Math.cos(currentRotation.y) * 5;
  camera.position.y = 0;
  camera.lookAt(0, 0, 0);

  capsule.rotation.y += 0.005;

  renderer.render(scene, camera);
  animationId = requestAnimationFrame(animate);
};

const handleMouseDown = (event: MouseEvent): void => {
  isDragging = true;
  previousMousePosition = {
    x: event.clientX,
    y: event.clientY,
  };
};

const handleMouseMove = (event: MouseEvent): void => {
  if (!isDragging) return;

  const deltaMove = {
    x: event.clientX - previousMousePosition.x,
    y: event.clientY - previousMousePosition.y,
  };

  targetRotation.y += deltaMove.x * 0.01;

  previousMousePosition = {
    x: event.clientX,
    y: event.clientY,
  };
};

const handleMouseUp = (): void => {
  isDragging = false;
};

const handleTouchStart = (event: TouchEvent): void => {
  if (event.touches.length === 1) {
    isDragging = true;
    previousMousePosition = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY,
    };
  }
};

const handleTouchMove = (event: TouchEvent): void => {
  if (!isDragging || event.touches.length !== 1) return;

  event.preventDefault();

  const deltaMove = {
    x: event.touches[0].clientX - previousMousePosition.x,
    y: event.touches[0].clientY - previousMousePosition.y,
  };

  targetRotation.y += deltaMove.x * 0.01;

  previousMousePosition = {
    x: event.touches[0].clientX,
    y: event.touches[0].clientY,
  };
};

const handleTouchEnd = (): void => {
  isDragging = false;
};

const handleResize = (): void => {
  if (!renderer || !camera) return;

  const { width, height } = getCanvasSize();

  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  renderer.setSize(width, height);
};

onMounted(() => {
  initScene();
  animate();

  window.addEventListener('mousedown', handleMouseDown);
  window.addEventListener('mousemove', handleMouseMove);
  window.addEventListener('mouseup', handleMouseUp);
  window.addEventListener('touchstart', handleTouchStart);
  window.addEventListener('touchmove', handleTouchMove, { passive: false });
  window.addEventListener('touchend', handleTouchEnd);
  window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
  if (animationId) {
    cancelAnimationFrame(animationId);
  }

  window.removeEventListener('mousedown', handleMouseDown);
  window.removeEventListener('mousemove', handleMouseMove);
  window.removeEventListener('mouseup', handleMouseUp);
  window.removeEventListener('touchstart', handleTouchStart);
  window.removeEventListener('touchmove', handleTouchMove);
  window.removeEventListener('touchend', handleTouchEnd);
  window.removeEventListener('resize', handleResize);

  if (capsuleMaterials) disposeCapsuleResources([capsuleMaterials]);
  if (renderer) {
    renderer.dispose();
  }
});
</script>

<style scoped>
.container {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  overflow: hidden;
}

.canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: grab;
  background: transparent;
}

.canvas:active {
  cursor: grabbing;
}

.controls {
  position: absolute;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(0, 0, 0, 0.7);
  color: white;
  padding: 10px 20px;
  border-radius: 25px;
  font-family: 'Arial', sans-serif;
  font-size: 14px;
  text-align: center;
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.controls p {
  margin: 0;
}

@media (max-width: 768px) {
  .controls {
    font-size: 12px;
    padding: 8px 16px;
  }
}
</style>
