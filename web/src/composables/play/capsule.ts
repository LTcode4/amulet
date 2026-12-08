import * as THREE from 'three';

export interface CapsuleMaterials {
  top: THREE.Material;
  bottom: THREE.Material;
  seam: THREE.Material;
  paper: THREE.Material;
}

const createGridTexture = (color: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const mainColor = new THREE.Color(color);
    const darkerColor = mainColor.clone().multiplyScalar(0.5);
    const gridSize = 32;
    for (let x = 0; x < 256; x += gridSize) {
      for (let y = 0; y < 256; y += gridSize) {
        ctx.fillStyle =
          ((x + y) / gridSize) % 2 === 0 ? darkerColor.getStyle() : mainColor.getStyle();
        ctx.fillRect(x, y, gridSize, gridSize);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

export const createCapsuleMaterials = (color: number): CapsuleMaterials => {
  const mainColor = new THREE.Color(color);
  const lightColor = mainColor.clone().lerp(new THREE.Color(0xffffff), 0.55);
  return {
    top: new THREE.MeshPhysicalMaterial({
      color: mainColor,
      transparent: true,
      opacity: 0.55,
      roughness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      depthWrite: false,
    }),
    bottom: new THREE.MeshPhysicalMaterial({
      map: createGridTexture(color),
      roughness: 0.3,
      clearcoat: 0.6,
      clearcoatRoughness: 0.2,
    }),
    seam: new THREE.MeshPhysicalMaterial({
      color: lightColor,
      roughness: 0.25,
      clearcoat: 0.8,
    }),
    paper: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }),
  };
};

const geometryCache = new Map<number, Record<string, THREE.BufferGeometry>>();
const getGeometries = (radius: number) => {
  let geometries = geometryCache.get(radius);
  if (!geometries) {
    const seamTube = radius * 0.045;
    geometries = {
      top: new THREE.SphereGeometry(radius, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2),
      bottom: new THREE.SphereGeometry(radius, 40, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      seam: new THREE.TorusGeometry(radius - seamTube * 0.3, seamTube, 10, 64),
      paper: new THREE.BoxGeometry(radius * 1.1, radius * 1.1, 0.12),
    };
    geometryCache.set(radius, geometries);
  }
  return geometries;
};

export const createCapsule = (
  radius: number,
  materials: CapsuleMaterials,
  options: { paper?: boolean } = {},
) => {
  const geometries = getGeometries(radius);
  const group = new THREE.Group();

  const top = new THREE.Mesh(geometries.top, materials.top);
  const bottom = new THREE.Mesh(geometries.bottom, materials.bottom);
  bottom.castShadow = true;
  const seam = new THREE.Mesh(geometries.seam, materials.seam);
  seam.rotation.x = Math.PI / 2;

  top.renderOrder = 1;
  group.add(bottom, seam, top);

  if (options.paper !== false) {
    const paper = new THREE.Mesh(geometries.paper, materials.paper);
    paper.position.set(0, radius * 0.35, 0);
    paper.rotation.set(-Math.PI / 2 + 0.25, 0, Math.random() * Math.PI);
    group.add(paper);
  }
  return group;
};

export const addCapsuleLights = (scene: THREE.Scene) => {
  scene.add(new THREE.AmbientLight(0xffffff, 0.45));
  scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 0.7));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(5, 8, 10);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.7);
  rim.position.set(-6, 3, -6);
  scene.add(rim);
};

export const disposeCapsuleResources = (materialsList: CapsuleMaterials[]) => {
  materialsList.forEach((materials) => {
    Object.values(materials).forEach((material) => {
      (material as THREE.MeshStandardMaterial).map?.dispose();
      material.dispose();
    });
  });
};
