// CT 頁的 3D 等值面預覽（three.js WebGL；網格由 ct-mc.ts 在 GPU 上算好）。動態載入，不用 3D 時不下載。

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Mesh3 } from './ct-mc';

export function createPreview(host: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(devicePixelRatio);
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 10000);
  camera.up.set(0, 0, 1); // 病人座標 z = 頭頂
  const light = new THREE.DirectionalLight(0xffffff, 1.8);
  light.position.set(0.3, 0.5, 1); // 掛在相機上的頭燈
  camera.add(light);
  scene.add(camera, new THREE.HemisphereLight(0xffffff, 0x333344, 1.2));
  const material = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.visible = false;
  scene.add(mesh);
  const controls = new OrbitControls(camera, renderer.domElement);
  const draw = () => renderer.render(scene, camera);
  controls.addEventListener('change', draw);
  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  }).observe(host);

  return {
    /** `keepView`：沿用目前視角（同一組資料換閾值時） */
    show(m: Mesh3 | null, color: number, keepView: boolean): void {
      mesh.geometry.dispose();
      const g = new THREE.BufferGeometry();
      mesh.visible = !!m?.indices.length;
      if (m?.indices.length) {
        g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
        g.setIndex(new THREE.BufferAttribute(m.indices, 1));
        g.computeVertexNormals();
        g.computeBoundingSphere();
      }
      mesh.geometry = g;
      material.color.setHex(color);
      const s = g.boundingSphere;
      if (s && !keepView) {
        // 從病人前方看（LPS 的 −y 方向）
        const d = (s.radius / Math.sin((camera.fov * Math.PI) / 360)) * Math.max(1, 1 / camera.aspect);
        controls.target.copy(s.center);
        camera.position.set(s.center.x, s.center.y - d, s.center.z);
        controls.update();
      }
      draw();
    },
  };
}
