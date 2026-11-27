/* 3D 记忆节点空间（原型）：Three.js 三维场景。
 * 节点 = 一条记忆，连线 = 共享标签；可旋转/缩放/平移视角，点节点定位到下方记忆卡片。
 * 纯前端固定场景，不做物理模拟；坐标按类型聚类 + 确定性伪随机分布。 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const KIND_COLORS = { 事实: '#8fb7d9', 偏好: '#d9b26a', 约定: '#9db98a', 情绪事件: '#e0927c', 注意事项: '#b49bd1' };

const rand = (id) => {
  const x = Math.sin(Number(id) * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * 在容器内挂载 3D 记忆空间。
 * @param {HTMLElement} container 挂载容器（需有确定高度）
 * @param {Array} items 记忆条目
 * @param {{ onPick?: (id:number)=>void }} opts
 * @returns {{ dispose: ()=>void }}
 */
export function mountMem3D(container, items, opts = {}) {
  const cleanups = [];
  const disposed = { v: false };

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 1.4, 6.2);

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  container.append(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 3;
  controls.maxDistance = 12;

  /* 灯光 */
  scene.add(new THREE.AmbientLight(0xffffff, 0.75));
  const dir = new THREE.DirectionalLight(0xffffff, 0.9);
  dir.position.set(4, 6, 5);
  scene.add(dir);

  const kinds = [...new Set(items.map((r) => r.kind))];
  const clusterAngle = {};
  kinds.forEach((k, i) => { clusterAngle[k] = (i / kinds.length) * 2 * Math.PI - Math.PI / 2; });

  const nodeMap = new Map();
  const sphereGeo = new THREE.SphereGeometry(1, 24, 20);

  items.forEach((r) => {
    const base = clusterAngle[r.kind] || 0;
    const jx = (rand(r.id) - 0.5) * 1.6;
    const jy = (rand(r.id + 7) - 0.5) * 1.8;
    const jz = (rand(r.id + 13) - 0.5) * 1.6;
    const pos = new THREE.Vector3(
      Math.cos(base) * 3.0 + jx,
      jy,
      Math.sin(base) * 3.0 + jz
    );
    const radius = 0.16 + (Number(r.importance) || 3) * 0.045 + Math.min(Number(r.access_count) || 0, 10) * 0.018;
    const color = new THREE.Color(KIND_COLORS[r.kind] || '#a99f8e');
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.1, transparent: true, opacity: 0.9 });
    const mesh = new THREE.Mesh(sphereGeo, mat);
    mesh.position.copy(pos);
    mesh.scale.setScalar(radius);
    mesh.userData.memId = r.id;
    scene.add(mesh);
    nodeMap.set(r.id, { mesh, pos, radius });
  });

  /* 共享标签连线 */
  const linePts = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      const ta = String(a.tags || '').split(/[,，]/).map((t) => t.trim().toLowerCase()).filter(Boolean);
      const tb = String(b.tags || '').split(/[,，]/).map((t) => t.trim().toLowerCase()).filter(Boolean);
      if (ta.some((t) => tb.includes(t))) {
        const na = nodeMap.get(a.id), nb = nodeMap.get(b.id);
        if (na && nb) { linePts.push(na.pos, nb.pos); }
      }
    }
  }
  if (linePts.length) {
    const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xd9b26a, transparent: true, opacity: 0.3 });
    scene.add(new THREE.LineSegments(lineGeo, lineMat));
    cleanups.push(() => { lineGeo.dispose(); lineMat.dispose(); });
  }

  /* 点击拾取 */
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downAt = 0;
  const onDown = () => { downAt = performance.now(); };
  const onClick = (evt) => {
    if (performance.now() - downAt > 220) return; // 拖拽视角不算点击
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((evt.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((evt.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects([...nodeMap.values()].map((n) => n.mesh));
    if (hits.length) {
      const id = hits[0].object.userData.memId;
      opts.onPick?.(id);
    }
  };
  renderer.domElement.addEventListener('pointerdown', onDown);
  renderer.domElement.addEventListener('click', onClick);
  cleanups.push(() => {
    renderer.domElement.removeEventListener('pointerdown', onDown);
    renderer.domElement.removeEventListener('click', onClick);
  });

  /* 尺寸自适应 */
  const resize = () => {
    const w = container.clientWidth || 360;
    const h = container.clientHeight || 340;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  cleanups.push(() => ro.disconnect());

  let raf = 0;
  const tick = () => {
    if (disposed.v) return;
    controls.update();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(tick);
  };
  tick();

  return {
    dispose() {
      disposed.v = true;
      cancelAnimationFrame(raf);
      controls.dispose();
      cleanups.forEach((fn) => fn());
      sphereGeo.dispose();
      nodeMap.forEach((n) => n.mesh.material.dispose());
      renderer.dispose();
      if (renderer.domElement.parentElement === container) container.removeChild(renderer.domElement);
    },
  };
}
