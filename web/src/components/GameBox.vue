<template>
  <canvas
    ref="boxRef"
    class="absolute top-[33.5%] left-1/2 -translate-x-1/2 !w-[46%] !h-[48.5%]"></canvas>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

type Ball = {
  mesh: THREE.Object3D;
  body: CANNON.Body;
};

const boxRef = ref<HTMLCanvasElement | null>(null);

let boxScene: THREE.Scene;
let boxCamera: THREE.PerspectiveCamera;
let boxRenderer: THREE.WebGLRenderer;
let boxWorld: CANNON.World;
let transferredBall: Ball | null = null;

const boxBalls: Ball[] = [];

let boxFrontWallBody: CANNON.Body | null = null;
let boxBackWallBody: CANNON.Body | null = null;
let boxLeftWallBody: CANNON.Body | null = null;
let boxRightWallBody: CANNON.Body | null = null;
let boxFloorBody: CANNON.Body | null = null;
let boxCeilingBody: CANNON.Body | null = null;

let boxWallMeshes: THREE.Mesh[] = [];

let boxContainerWidth = 8;
const boxContainerHeight = 15;
let boxContainerDepth = 8;

const ballRadius = 2;

const createBoxContainer = () => {
  boxWallMeshes.forEach((mesh) => {
    if (mesh) boxScene.remove(mesh);
  });
  boxWallMeshes = [];

  if (boxFrontWallBody) boxWorld.removeBody(boxFrontWallBody);
  if (boxBackWallBody) boxWorld.removeBody(boxBackWallBody);
  if (boxLeftWallBody) boxWorld.removeBody(boxLeftWallBody);
  if (boxRightWallBody) boxWorld.removeBody(boxRightWallBody);
  if (boxFloorBody) boxWorld.removeBody(boxFloorBody);
  if (boxCeilingBody) boxWorld.removeBody(boxCeilingBody);

  const sideWallMaterial = new THREE.MeshStandardMaterial({
    color: 0x868686,
    roughness: 0.7,
    metalness: 0.2,
    side: THREE.DoubleSide,
  });

  const frontWallMaterial = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const floorGeometry = new THREE.PlaneGeometry(boxContainerWidth, boxContainerDepth);
  const floorMesh = new THREE.Mesh(floorGeometry, sideWallMaterial);
  floorMesh.rotation.x = Math.PI / 2;
  floorMesh.position.set(0, -boxContainerHeight / 2, 0);
  floorMesh.receiveShadow = true;
  boxScene.add(floorMesh);
  boxWallMeshes.push(floorMesh);

  const leftWallGeometry = new THREE.PlaneGeometry(boxContainerDepth, boxContainerHeight);
  const leftWallMesh = new THREE.Mesh(leftWallGeometry, sideWallMaterial);
  leftWallMesh.rotation.y = Math.PI / 2;
  leftWallMesh.position.set(-boxContainerWidth / 2, 0, 0);
  leftWallMesh.receiveShadow = true;
  boxScene.add(leftWallMesh);
  boxWallMeshes.push(leftWallMesh);

  const rightWallGeometry = new THREE.PlaneGeometry(boxContainerDepth, boxContainerHeight);
  const rightWallMesh = new THREE.Mesh(rightWallGeometry, sideWallMaterial);
  rightWallMesh.rotation.y = -Math.PI / 2;
  rightWallMesh.position.set(boxContainerWidth / 2, 0, 0);
  rightWallMesh.receiveShadow = true;
  boxScene.add(rightWallMesh);
  boxWallMeshes.push(rightWallMesh);

  const frontWallGeometry = new THREE.PlaneGeometry(boxContainerWidth, boxContainerHeight);
  const frontWallMesh = new THREE.Mesh(frontWallGeometry, frontWallMaterial);
  frontWallMesh.position.set(0, 0, boxContainerDepth / 2);
  boxScene.add(frontWallMesh);
  boxWallMeshes.push(frontWallMesh);

  const backWallGeometry = new THREE.PlaneGeometry(boxContainerWidth, boxContainerHeight);
  const backWallMaterial = new THREE.MeshStandardMaterial({
    color: 0x868686,
    roughness: 0.7,
    metalness: 0.2,
    side: THREE.DoubleSide,
  });
  const backWallMesh = new THREE.Mesh(backWallGeometry, backWallMaterial);
  backWallMesh.rotation.y = Math.PI;
  backWallMesh.position.set(0, 0, -boxContainerDepth / 2);
  backWallMesh.receiveShadow = true;
  boxScene.add(backWallMesh);
  boxWallMeshes.push(backWallMesh);

  const ceilingGeometry = new THREE.PlaneGeometry(boxContainerWidth, boxContainerDepth);
  const ceilingMesh = new THREE.Mesh(ceilingGeometry, sideWallMaterial);
  ceilingMesh.rotation.x = -Math.PI / 2;
  ceilingMesh.position.set(0, boxContainerHeight / 2, 0);
  ceilingMesh.receiveShadow = true;
  boxScene.add(ceilingMesh);
  boxWallMeshes.push(ceilingMesh);

  const floorShape = new CANNON.Box(
    new CANNON.Vec3(boxContainerWidth / 2, 0.2, boxContainerDepth / 2),
  );
  boxFloorBody = new CANNON.Body({ mass: 0 });
  boxFloorBody.addShape(floorShape);
  boxFloorBody.position.set(0, -boxContainerHeight / 2, 0);
  boxWorld.addBody(boxFloorBody);

  const leftWallShape = new CANNON.Box(
    new CANNON.Vec3(0.1, boxContainerHeight / 2, boxContainerDepth / 2),
  );
  boxLeftWallBody = new CANNON.Body({ mass: 0 });
  boxLeftWallBody.addShape(leftWallShape);
  boxLeftWallBody.position.set(-boxContainerWidth / 2, 0, 0);
  boxWorld.addBody(boxLeftWallBody);

  const rightWallShape = new CANNON.Box(
    new CANNON.Vec3(0.1, boxContainerHeight / 2, boxContainerDepth / 2),
  );
  boxRightWallBody = new CANNON.Body({ mass: 0 });
  boxRightWallBody.addShape(rightWallShape);
  boxRightWallBody.position.set(boxContainerWidth / 2, 0, 0);
  boxWorld.addBody(boxRightWallBody);

  const frontWallShape = new CANNON.Box(
    new CANNON.Vec3(boxContainerWidth / 2, boxContainerHeight / 2, 0.1),
  );
  boxFrontWallBody = new CANNON.Body({ mass: 0 });
  boxFrontWallBody.addShape(frontWallShape);
  boxFrontWallBody.position.set(0, 0, boxContainerDepth / 2);
  boxWorld.addBody(boxFrontWallBody);

  const backWallShape = new CANNON.Box(
    new CANNON.Vec3(boxContainerWidth / 2, boxContainerHeight / 2, 0.1),
  );
  boxBackWallBody = new CANNON.Body({ mass: 0 });
  boxBackWallBody.addShape(backWallShape);
  boxBackWallBody.position.set(0, 0, -boxContainerDepth / 2);
  boxWorld.addBody(boxBackWallBody);

  const ceilingShape = new CANNON.Box(
    new CANNON.Vec3(boxContainerWidth / 2, 0.2, boxContainerDepth / 2),
  );
  boxCeilingBody = new CANNON.Body({ mass: 0 });
  boxCeilingBody.addShape(ceilingShape);
  boxCeilingBody.position.set(0, boxContainerHeight / 2, 0);
  boxWorld.addBody(boxCeilingBody);
};

const copyBallToBoxContainer = (ball: any) => {
  const sphereMesh = ball.mesh.clone(true);
  boxScene.add(sphereMesh);

  const sphereShape = new CANNON.Sphere(ballRadius);
  const sphereBody = new CANNON.Body({
    mass: 1,
    shape: sphereShape,
    position: new CANNON.Vec3(0, boxContainerHeight / 2 - 2, 0),
    material: new CANNON.Material({
      friction: 0.5,
      restitution: 0.3,
    }),
  });

  sphereBody.velocity.set(0, -25, 0);
  sphereBody.quaternion.copy(ball.body.quaternion);

  boxWorld.addBody(sphereBody);
  boxBalls.push({ mesh: sphereMesh, body: sphereBody });

  return { mesh: sphereMesh, body: sphereBody };
};

const calculateBoxDimensions = () => {
  if (!boxRef.value) return;

  const boxWidth = boxRef.value.clientWidth;
  const boxHeight = boxRef.value.clientHeight;
  const aspect = boxWidth / boxHeight;

  const baseHeight = 15;

  const fov = 60;
  const near = 0.1;
  const far = 1000;

  boxCamera = new THREE.PerspectiveCamera(fov, aspect, near, far);
  boxCamera.position.set(0, 0, 12);
  boxCamera.lookAt(0, 0, 0);

  boxContainerWidth = baseHeight * aspect;
  boxContainerDepth = 12;

  boxCamera.updateProjectionMatrix();
};

const initBoxScene = () => {
  if (!boxRef.value) return;

  boxScene = new THREE.Scene();
  boxScene.background = new THREE.Color(0x868686);

  const boxWidth = boxRef.value.clientWidth;
  const boxHeight = boxRef.value.clientHeight;
  const aspect = boxWidth / boxHeight;

  boxContainerWidth = 15 * aspect;
  boxContainerDepth = 12;

  const fov = 60;
  const near = 0.1;
  const far = 1000;
  boxCamera = new THREE.PerspectiveCamera(fov, aspect, near, far);
  boxCamera.position.set(0, 0, 12);
  boxCamera.lookAt(0, 0, 0);

  boxRenderer = new THREE.WebGLRenderer({
    canvas: boxRef.value,
    antialias: true,
    alpha: true,
  });
  boxRenderer.setSize(boxWidth, boxHeight);
  boxRenderer.setPixelRatio(window.devicePixelRatio);
  boxRenderer.shadowMap.enabled = true;
  boxRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
  boxRenderer.outputEncoding = THREE.sRGBEncoding;

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
  boxScene.add(ambientLight);

  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.6);
  directionalLight.position.set(5, 10, 7);
  directionalLight.castShadow = true;
  directionalLight.shadow.mapSize.width = 1024;
  directionalLight.shadow.mapSize.height = 1024;
  boxScene.add(directionalLight);

  const frontLight = new THREE.SpotLight(0xffffff, 1.2);
  frontLight.position.set(0, 0, boxContainerDepth + 5);
  frontLight.target.position.set(0, 0, -boxContainerDepth / 2);
  frontLight.castShadow = true;
  frontLight.shadow.mapSize.width = 1024;
  frontLight.shadow.mapSize.height = 1024;
  frontLight.angle = Math.PI / 6;
  frontLight.penumbra = 0.2;
  frontLight.decay = 1.5;
  boxScene.add(frontLight);
  boxScene.add(frontLight.target);

  const leftLight = new THREE.PointLight(0xffffff, 0.4);
  leftLight.position.set(-10, 5, 5);
  boxScene.add(leftLight);

  const rightLight = new THREE.PointLight(0xffffff, 0.4);
  rightLight.position.set(10, 5, 5);
  boxScene.add(rightLight);

  boxWorld = new CANNON.World({
    gravity: new CANNON.Vec3(0, -40, 0),
  });

  boxWorld.defaultContactMaterial.friction = 0.3;
  boxWorld.defaultContactMaterial.restitution = 0.2;
  boxWorld.defaultContactMaterial.contactEquationStiffness = 1e6;
  boxWorld.defaultContactMaterial.contactEquationRelaxation = 3;

  calculateBoxDimensions();
  createBoxContainer();
};

const handleResize = () => {
  if (boxCamera && boxRenderer && boxRef.value) {
    const boxWidth = boxRef.value.clientWidth;
    const boxHeight = boxRef.value.clientHeight;
    const aspect = boxWidth / boxHeight;

    boxRenderer.setSize(boxWidth, boxHeight);
    boxRenderer.setPixelRatio(window.devicePixelRatio);

    boxContainerWidth = 15 * aspect;

    if (boxCamera instanceof THREE.PerspectiveCamera) {
      boxCamera.aspect = aspect;
      boxCamera.updateProjectionMatrix();
    }

    createBoxContainer();
  }
};

let rafId = 0;
let initTimer: ReturnType<typeof setTimeout> | undefined;
const animate = (time: number) => {
  if (boxWorld) {
    boxWorld.step(1 / 90, 1 / 60, 3);
  }

  boxBalls.forEach((ball) => {
    ball.mesh.position.copy(ball.body.position as any);
    ball.mesh.quaternion.copy(ball.body.quaternion as any);

    const maxVelocity = 40;
    const currentVelocity = ball.body.velocity.length();
    if (currentVelocity > maxVelocity) {
      ball.body.velocity.scale(maxVelocity / currentVelocity, ball.body.velocity);
    }

    const maxAngularVelocity = 10;
    const currentAngularVelocity = ball.body.angularVelocity.length();
    if (currentAngularVelocity > maxAngularVelocity) {
      ball.body.angularVelocity.scale(
        maxAngularVelocity / currentAngularVelocity,
        ball.body.angularVelocity,
      );
    }
  });

  if (boxRenderer && boxScene && boxCamera) {
    boxRenderer.render(boxScene, boxCamera);
  }

  rafId = requestAnimationFrame(animate);
};

const handleOrientation = (event: DeviceOrientationEvent) => {
  if (event.beta === null || event.gamma === null || !boxWorld) return;

  const beta = (event.beta * Math.PI) / 180;
  const gamma = (event.gamma * Math.PI) / 180;

  const gravityX = Math.sin(gamma) * 9.82;
  const gravityZ = Math.sin(beta) * 9.82;

  boxWorld.gravity.set(gravityX, -40, gravityZ);
};

const receiveBall = (ball: any) => {
  transferredBall = copyBallToBoxContainer(ball);
};

defineExpose({
  receiveBall,
});

onMounted(() => {
  initTimer = setTimeout(() => {
    initBoxScene();
    handleResize();
    rafId = requestAnimationFrame(animate);
  }, 100);

  window.addEventListener('resize', handleResize);
  window.addEventListener('deviceorientation', handleOrientation);
});

onBeforeUnmount(() => {
  clearTimeout(initTimer);
  cancelAnimationFrame(rafId);
  window.removeEventListener('resize', handleResize);
  window.removeEventListener('deviceorientation', handleOrientation);

  if (boxRenderer) {
    boxRenderer.dispose();
  }

  if (boxScene) {
    boxScene.clear();
  }

  if (boxWorld) {
    boxBalls.forEach(({ body }) => {
      boxWorld.removeBody(body);
    });
  }
});
</script>

<style scoped>
canvas {
  display: block;
}
</style>
