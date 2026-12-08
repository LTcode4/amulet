<template>
  <div class="h-[40%] w-full relative">
    <canvas ref="canvasRef" class="!w-full !h-full"></canvas>
    <div class="absolute w-full h-full top-0 left-0 glass"></div>
    <q-img
      no-spinner
      src="~/assets/images/game/title.webp"
      alt="五行運轉 扭轉人生"
      class="absolute top-[25%] left-0 w-full" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { getRandomColor } from 'src/data/balls-message';
import { useGyroscope } from 'src/composables/useGyroscope';
import {
  createCapsule,
  createCapsuleMaterials,
  addCapsuleLights,
  disposeCapsuleResources,
  type CapsuleMaterials,
} from 'src/composables/play/capsule';

type Ball = {
  id: number;
  mesh: THREE.Object3D;
  body: CANNON.Body;
  isTransferring?: boolean;
};

const { hasPermission, enableGyroscope, isIOS } = useGyroscope();

const hasGyroscopePermission = hasPermission;

const canvasRef = ref<HTMLCanvasElement | null>(null);

let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
let renderer: THREE.WebGLRenderer;
let world: CANNON.World;
let lastTime = 0;
let nextBallTimer = 0;
let ballsToAdd = 20;

const balls: Ball[] = [];

let frontWallBody: CANNON.Body | null = null;
let backWallBody: CANNON.Body | null = null;
let leftWallBody: CANNON.Body | null = null;
let rightWallBody: CANNON.Body | null = null;
let floorBody: CANNON.Body | null = null;
let ceilingBody: CANNON.Body | null = null;

let wallMeshes: THREE.Mesh[] = [];

let containerWidth = 8;
const containerHeight = 15;
let containerDepth = 8;

const ballRadius = 2;

const GRAVITY = 60;
const TILT_GRAVITY = 25;
const MAX_VELOCITY = 40;
const BALL_SPAWN_INTERVAL = 0.15;

const capsuleMaterials = new Map<number, CapsuleMaterials>();
const getCapsuleMaterials = (id: number, color: number) => {
  let materials = capsuleMaterials.get(id);
  if (!materials) {
    materials = createCapsuleMaterials(color);
    capsuleMaterials.set(id, materials);
  }
  return materials;
};

const detectIOS = () => {
  const userAgent = window.navigator.userAgent.toLowerCase();
  return /iphone|ipad|ipod/.test(userAgent);
};

const handleOrientation = (event: DeviceOrientationEvent) => {
  if (event.beta === null || event.gamma === null) return;

  const beta = (event.beta * Math.PI) / 180;
  const gamma = (event.gamma * Math.PI) / 180;

  let gravityX;
  let gravityZ;

  if (isIOS.value) {
    gravityX = Math.sin(gamma) * TILT_GRAVITY;
    gravityZ = Math.sin(beta) * TILT_GRAVITY;
  } else {
    gravityX = Math.sin(gamma) * TILT_GRAVITY;
    gravityZ = Math.sin(beta) * TILT_GRAVITY;
  }

  world.gravity.set(gravityX, -GRAVITY, gravityZ);
};

const handleDeviceMotion = (event: DeviceMotionEvent) => {
  if (!event.accelerationIncludingGravity) return;

  const x = event.accelerationIncludingGravity.x || 0;
  const y = event.accelerationIncludingGravity.y || 0;
  const z = event.accelerationIncludingGravity.z || 0;

  if (!world || !world.gravity) return;

  if (isIOS.value) {
    world.gravity.set(-x * 2.5, -GRAVITY, y * 2.5);
  } else {
    world.gravity.set(x * 2.5, -GRAVITY, y * 2.5);
  }
};

const setupDeviceOrientation = () => {
  window.addEventListener('deviceorientation', handleOrientation, true);

  window.addEventListener('devicemotion', handleDeviceMotion, true);
};

const createContainer = () => {
  wallMeshes.forEach((mesh) => {
    if (mesh) scene.remove(mesh);
  });
  wallMeshes = [];

  if (frontWallBody) world.removeBody(frontWallBody);
  if (backWallBody) world.removeBody(backWallBody);
  if (leftWallBody) world.removeBody(leftWallBody);
  if (rightWallBody) world.removeBody(rightWallBody);
  if (floorBody) world.removeBody(floorBody);
  if (ceilingBody) world.removeBody(ceilingBody);

  const wallMaterial = new THREE.MeshBasicMaterial({
    color: 0x2196f3,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const floorGeometry = new THREE.PlaneGeometry(containerWidth, containerDepth);
  const floorMesh = new THREE.Mesh(floorGeometry, wallMaterial);
  floorMesh.rotation.x = Math.PI / 2;
  floorMesh.position.set(0, -containerHeight / 2, 0);
  scene.add(floorMesh);
  wallMeshes.push(floorMesh);

  const leftWallGeometry = new THREE.PlaneGeometry(containerDepth, containerHeight);
  const leftWallMesh = new THREE.Mesh(leftWallGeometry, wallMaterial);
  leftWallMesh.rotation.y = Math.PI / 2;
  leftWallMesh.position.set(-containerWidth / 2, 0, 0);
  scene.add(leftWallMesh);
  wallMeshes.push(leftWallMesh);

  const rightWallGeometry = new THREE.PlaneGeometry(containerDepth, containerHeight);
  const rightWallMesh = new THREE.Mesh(rightWallGeometry, wallMaterial);
  rightWallMesh.rotation.y = -Math.PI / 2;
  rightWallMesh.position.set(containerWidth / 2, 0, 0);
  scene.add(rightWallMesh);
  wallMeshes.push(rightWallMesh);

  const frontWallGeometry = new THREE.PlaneGeometry(containerWidth, containerHeight);
  const frontWallMesh = new THREE.Mesh(frontWallGeometry, wallMaterial);
  frontWallMesh.position.set(0, 0, containerDepth / 2);
  scene.add(frontWallMesh);
  wallMeshes.push(frontWallMesh);

  const backWallGeometry = new THREE.PlaneGeometry(containerWidth, containerHeight);
  const backWallMesh = new THREE.Mesh(backWallGeometry, wallMaterial);
  backWallMesh.rotation.y = Math.PI;
  backWallMesh.position.set(0, 0, -containerDepth / 2);
  scene.add(backWallMesh);
  wallMeshes.push(backWallMesh);

  const ceilingGeometry = new THREE.PlaneGeometry(containerWidth, containerDepth);
  const ceilingMesh = new THREE.Mesh(ceilingGeometry, wallMaterial);
  ceilingMesh.rotation.x = -Math.PI / 2;
  ceilingMesh.position.set(0, containerHeight / 2 + 2, 0);
  scene.add(ceilingMesh);
  wallMeshes.push(ceilingMesh);

  const edgesGeometry = new THREE.BoxGeometry(containerWidth, containerHeight, containerDepth);
  const edges = new THREE.EdgesGeometry(edgesGeometry);
  const lineMaterial = new THREE.LineBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.3,
  });
  const edgeLines = new THREE.LineSegments(edges, lineMaterial);
  scene.add(edgeLines);
  wallMeshes.push(edgeLines as unknown as THREE.Mesh);

  const floorShape = new CANNON.Box(new CANNON.Vec3(containerWidth / 2, 0.2, containerDepth / 2));
  floorBody = new CANNON.Body({ mass: 0 });
  floorBody.addShape(floorShape);
  floorBody.position.set(0, -containerHeight / 2, 0);
  world.addBody(floorBody);

  const leftWallShape = new CANNON.Box(
    new CANNON.Vec3(0.1, containerHeight / 2, containerDepth / 2),
  );
  leftWallBody = new CANNON.Body({ mass: 0 });
  leftWallBody.addShape(leftWallShape);
  leftWallBody.position.set(-containerWidth / 2, 0, 0);
  world.addBody(leftWallBody);

  const rightWallShape = new CANNON.Box(
    new CANNON.Vec3(0.1, containerHeight / 2, containerDepth / 2),
  );
  rightWallBody = new CANNON.Body({ mass: 0 });
  rightWallBody.addShape(rightWallShape);
  rightWallBody.position.set(containerWidth / 2, 0, 0);
  world.addBody(rightWallBody);

  const frontWallShape = new CANNON.Box(
    new CANNON.Vec3(containerWidth / 2, containerHeight / 2, 0.1),
  );
  frontWallBody = new CANNON.Body({ mass: 0 });
  frontWallBody.addShape(frontWallShape);
  frontWallBody.position.set(0, 0, containerDepth / 2);
  world.addBody(frontWallBody);

  const backWallShape = new CANNON.Box(
    new CANNON.Vec3(containerWidth / 2, containerHeight / 2, 0.1),
  );
  backWallBody = new CANNON.Body({ mass: 0 });
  backWallBody.addShape(backWallShape);
  backWallBody.position.set(0, 0, -containerDepth / 2);
  world.addBody(backWallBody);

  const ceilingShape = new CANNON.Box(new CANNON.Vec3(containerWidth / 2, 0.2, containerDepth / 2));
  ceilingBody = new CANNON.Body({ mass: 0 });
  ceilingBody.addShape(ceilingShape);
  ceilingBody.position.set(0, containerHeight / 2 + 2, 0);
  world.addBody(ceilingBody);
};

const createOneBall = () => {
  const selectedColor = getRandomColor();

  const sphereMesh = createCapsule(
    ballRadius,
    getCapsuleMaterials(selectedColor.id, selectedColor.color),
  );
  scene.add(sphereMesh);

  const sphereShape = new CANNON.Sphere(ballRadius);

  const safeMargin = ballRadius * 1.2;
  const randomX = (Math.random() - 0.5) * (containerWidth - safeMargin * 2);

  const sphereBody = new CANNON.Body({
    mass: 1,
    shape: sphereShape,
    position: new CANNON.Vec3(randomX, containerHeight / 2 - 2, 0),
    material: new CANNON.Material({
      friction: 0.5,
      restitution: 0.3,
    }),
  });

  sphereBody.applyLocalForce(
    new CANNON.Vec3(
      (Math.random() - 0.5) * 0.5,
      (Math.random() - 0.5) * 0.5,
      (Math.random() - 0.5) * 0.2,
    ),
    new CANNON.Vec3(0, 0, 0),
  );

  sphereBody.angularVelocity.set(
    (Math.random() - 0.5) * 0.2,
    (Math.random() - 0.5) * 0.2,
    (Math.random() - 0.5) * 0.2,
  );

  sphereBody.velocity.set((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5);

  world.addBody(sphereBody);
  sphereBody.quaternion.setFromEuler(
    Math.random() * Math.PI * 2,
    Math.random() * Math.PI * 2,
    Math.random() * Math.PI * 2,
  );

  balls.push({ id: selectedColor.id, mesh: sphereMesh, body: sphereBody });

  ballsToAdd -= 1;
};

const findClosestBallToBottom = () => {
  if (balls.length === 0) return null;

  const centerX = 0;
  const bottomY = -containerHeight / 2;
  const bottomZ = 0;

  let closestBall = null;
  let minDistance = Infinity;

  balls.forEach((ball, index) => {
    if (ball.isTransferring) return;

    const dx = ball.body.position.x - centerX;
    const dy = ball.body.position.y - bottomY;
    const dz = ball.body.position.z - bottomZ;

    const distanceSquared = dx * dx + dy * dy + dz * dz;

    const weightedDistance = distanceSquared + dy * dy * 2;

    if (weightedDistance < minDistance) {
      minDistance = weightedDistance;
      closestBall = { ball, index };
    }
  });

  return closestBall;
};

const calculateDimensions = () => {
  if (!canvasRef.value) return;

  const canvasWidth = canvasRef.value.clientWidth;
  const canvasHeight = canvasRef.value.clientHeight;
  const aspect = canvasWidth / canvasHeight;

  const baseHeight = 15;

  if (camera instanceof THREE.PerspectiveCamera) {
    const newCamera = new THREE.OrthographicCamera(
      -containerWidth / 2,
      containerWidth / 2,
      baseHeight / 2,
      -baseHeight / 2,
      0.1,
      1000,
    );
    newCamera.position.copy(camera.position);
    newCamera.lookAt(camera.getWorldDirection(new THREE.Vector3()));

    camera = newCamera;
    scene.remove(camera);
    scene.add(camera);
  }

  if (camera instanceof THREE.OrthographicCamera) {
    const zoom = 1;
    camera.left = (-containerWidth / 2) * zoom;
    camera.right = (containerWidth / 2) * zoom;
    camera.top = (baseHeight / 2) * zoom;
    camera.bottom = (-baseHeight / 2) * zoom;
    camera.updateProjectionMatrix();
  }

  containerWidth = baseHeight * aspect;
  containerDepth = 10;

  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
};

const initScene = () => {
  if (!canvasRef.value) return;

  scene = new THREE.Scene();
  scene.background = null;

  const canvasWidth = canvasRef.value.clientWidth;
  const canvasHeight = canvasRef.value.clientHeight;
  const aspect = canvasWidth / canvasHeight;

  containerWidth = 15 * aspect;
  containerDepth = 4;

  camera = new THREE.OrthographicCamera(
    -containerWidth / 2,
    containerWidth / 2,
    containerHeight / 2,
    -containerHeight / 2,
    0.1,
    1000,
  );
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);

  renderer = new THREE.WebGLRenderer({
    canvas: canvasRef.value,
    antialias: true,
    alpha: true,
  });
  renderer.setSize(canvasWidth, canvasHeight);
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.shadowMap.enabled = true;

  addCapsuleLights(scene);

  world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -GRAVITY, 0),
  });

  world.defaultContactMaterial.friction = 0.2;
  world.defaultContactMaterial.restitution = 0.45;
  world.defaultContactMaterial.contactEquationStiffness = 1e6;
  world.defaultContactMaterial.contactEquationRelaxation = 3;

  calculateDimensions();
  createContainer();

  nextBallTimer = 0.2;
};

const handleResize = () => {
  if (camera && renderer && canvasRef.value) {
    const canvasWidth = canvasRef.value.clientWidth;
    const canvasHeight = canvasRef.value.clientHeight;
    const aspect = canvasWidth / canvasHeight;

    renderer.setSize(canvasWidth, canvasHeight);
    renderer.setPixelRatio(window.devicePixelRatio);

    containerWidth = 15 * aspect;

    if (camera instanceof THREE.OrthographicCamera) {
      camera.left = -containerWidth / 2;
      camera.right = containerWidth / 2;
      camera.top = containerHeight / 2;
      camera.bottom = -containerHeight / 2;
      camera.updateProjectionMatrix();
    }

    createContainer();
  }
};

let rafId = 0;
let initTimer: ReturnType<typeof setTimeout> | undefined;
const animate = (time: number) => {
  const delta = (time - lastTime) / 1000;
  lastTime = time;

  world.step(1 / 90, delta, 3);

  nextBallTimer -= delta;
  if (nextBallTimer <= 0 && ballsToAdd > 0) {
    createOneBall();
    nextBallTimer = BALL_SPAWN_INTERVAL;
  }

  balls.forEach((ball) => {
    ball.mesh.position.copy(ball.body.position as any);
    ball.mesh.quaternion.copy(ball.body.quaternion as any);

    if (ball.isTransferring) {
      ball.body.velocity.x = 0;
      ball.body.velocity.z = 0;

      if (ball.body.velocity.y > -MAX_VELOCITY) {
        ball.body.velocity.y = -MAX_VELOCITY;
      }

      ball.body.angularVelocity.set(0, 0, 0);
    } else {
      if (
        ball.body.position.y < -containerHeight ||
        Math.abs(ball.body.position.x) > containerWidth ||
        Math.abs(ball.body.position.z) > containerDepth
      ) {
        const safeMargin = ballRadius * 1.5;
        const randomX = (Math.random() - 0.5) * (containerWidth - safeMargin * 2);
        const randomY = containerHeight / 2 - safeMargin - Math.random() * 3;
        const randomZ = (Math.random() - 0.5) * (containerDepth - safeMargin * 2);

        ball.body.position.set(randomX, randomY, randomZ);

        ball.body.velocity.set(0, 0, 0);
        ball.body.angularVelocity.set(0, 0, 0);

        ball.body.applyLocalForce(
          new CANNON.Vec3(
            (Math.random() - 0.5) * 0.3,
            (Math.random() - 0.5) * 0.3,
            (Math.random() - 0.5) * 0.3,
          ),
          new CANNON.Vec3(0, 0, 0),
        );
      }

      const currentVelocity = ball.body.velocity.length();
      if (currentVelocity > MAX_VELOCITY) {
        ball.body.velocity.scale(MAX_VELOCITY / currentVelocity, ball.body.velocity);
      }

      const maxAngularVelocity = 10;
      const currentAngularVelocity = ball.body.angularVelocity.length();
      if (currentAngularVelocity > maxAngularVelocity) {
        ball.body.angularVelocity.scale(
          maxAngularVelocity / currentAngularVelocity,
          ball.body.angularVelocity,
        );
      }
    }
  });

  if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }

  rafId = requestAnimationFrame(animate);
};

const handleKeydown = (event: KeyboardEvent) => {
  if (!world) return;
  let gravityX = world.gravity.x;
  let gravityZ = world.gravity.z;

  switch (event.key) {
    case 'ArrowUp':
      gravityZ = -TILT_GRAVITY;
      gravityX = 0;
      break;
    case 'ArrowDown':
      gravityZ = TILT_GRAVITY;
      gravityX = 0;
      break;
    case 'ArrowLeft':
      gravityX = -TILT_GRAVITY;
      gravityZ = 0;
      break;
    case 'ArrowRight':
      gravityX = TILT_GRAVITY;
      gravityZ = 0;
      break;
    case 'r':
      gravityX = 0;
      gravityZ = 0;
      break;
    case ' ':
      if (ballsToAdd > 0) {
        createOneBall();
      }
      break;
    default:
      break;
  }

  world.gravity.set(gravityX, -GRAVITY, gravityZ);
};

const setupControls = () => {
  const setupVirtualControls = () => {
    window.addEventListener('keydown', handleKeydown);
  };

  setupVirtualControls();

  isIOS.value = detectIOS();

  if (!isIOS.value) {
    setupDeviceOrientation();
  }
};

defineExpose({
  findClosestBallToBottom,
});

onMounted(() => {
  initTimer = setTimeout(() => {
    initScene();
    setupControls();
    handleResize();
    rafId = requestAnimationFrame(animate);

    if (hasPermission.value) {
      enableGyroscope(handleOrientation, handleDeviceMotion);
    }
  }, 100);

  window.addEventListener('resize', handleResize);
});

onBeforeUnmount(() => {
  clearTimeout(initTimer);
  cancelAnimationFrame(rafId);
  window.removeEventListener('keydown', handleKeydown);
  window.removeEventListener('resize', handleResize);
  window.removeEventListener('deviceorientation', handleOrientation);
  window.removeEventListener('deviceorientationabsolute', handleOrientation);
  window.removeEventListener('devicemotion', handleDeviceMotion);

  if (renderer) {
    renderer.dispose();
  }

  if (scene) {
    scene.clear();
  }
  disposeCapsuleResources([...capsuleMaterials.values()]);
  capsuleMaterials.clear();

  if (world) {
    balls.forEach(({ body }) => {
      world.removeBody(body);
    });
  }
});
</script>

<style scoped>
.glass {
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(0.5px);
  -webkit-backdrop-filter: blur(0.5px);
  box-shadow: 0 4px 30px rgba(0, 0, 0, 0.3);
  z-index: 2;
  overflow: hidden;
}
canvas {
  display: block;
}
.permission-button {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 10;
  background: rgba(255, 255, 255, 0.8);
  padding: 10px 20px;
  border-radius: 8px;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.2);
}
</style>
