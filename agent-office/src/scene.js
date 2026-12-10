// Văn phòng thu nhỏ kiểu diorama: phòng có tường, cửa sổ, bảng kanban; mỗi vai là
// một nhân vật ngồi quay mặt về phía người xem và có cử chỉ riêng theo trạng thái:
//   rảnh → ngủ gật (zzz) · đang chạy → gõ phím, chữ bay lên · xong → giơ tay ăn mừng, pháo giấy
//   lỗi → lắc đầu, dấu chấm than.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const DESKS = [
  { role: 'pm', name: 'PM', color: 0x6c7bd9, hair: 0x3a2f2a, x: 0, z: -4.3 },
  { role: 'ba', name: 'BA', color: 0xe98bb0, hair: 0x5a3324, x: -4.4, z: -0.7 },
  { role: 'architect', name: 'Architect', color: 0x9580e6, hair: 0x23232b, x: 0, z: -0.7 },
  { role: 'dev', name: 'Dev', color: 0x4da6e8, hair: 0x2c2a35, x: 4.4, z: -0.7 },
  { role: 'tester', name: 'Tester', color: 0x3fbfa8, hair: 0x7a4a22, x: -4.4, z: 3.1 },
  { role: 'reviewer', name: 'Reviewer', color: 0xeda24a, hair: 0xb9bcc6, x: 0, z: 3.1 },
  { role: 'other', name: 'Khác', color: 0x98a2b8, hair: 0x4a3b33, x: 4.4, z: 3.1 },
];

const STATUS_COLOR = { idle: 0xb4bccd, running: 0xf5a623, done: 0x2fb37c, error: 0xe5484d };
const STATUS_TEXT = { idle: 'Đang nghỉ', running: 'Đang chạy', done: 'Đã xong', error: 'Lỗi' };
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- tiện ích dựng hình ----------

const lam = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
const rbox = (w, h, d, r = 0.05) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2));

function add(parent, geo, mat, x = 0, y = 0, z = 0, { cast = true, receive = false } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

function textSprite(text, { bg, fg = '#ffffff', size = 0.5 }) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (bg) {
    g.fillStyle = bg;
    g.beginPath();
    g.arc(64, 64, 58, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = '#ffffff';
    g.stroke();
  }
  g.fillStyle = fg;
  g.font = `800 ${bg ? 78 : 100}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.setScalar(size);
  s.visible = false;
  return s;
}

function floorTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const tones = ['#f3e4cf', '#f0dfc7', '#f5e8d5', '#eedcc3'];
  for (let row = 0; row < 8; row++) {
    let x = row % 2 ? -90 : 0;
    let i = row;
    while (x < 512) {
      const w = 150 + ((row * 53 + i * 31) % 70);
      g.fillStyle = tones[(row + i) % tones.length];
      g.fillRect(x, row * 64, w - 3, 61);
      x += w;
      i++;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

// ---------- căn phòng ----------

function buildRoom(scene) {
  const room = new THREE.Group();
  scene.add(room);

  add(room, rbox(17.4, 0.5, 15.4, 0.12), lam(0xd9c4a6), 0, -0.26, 0, { cast: false, receive: true });
  const floor = add(room, new THREE.PlaneGeometry(17, 15), lam(0xffffff, { map: floorTexture() }), 0, 0.001, 0, { cast: false, receive: true });
  floor.rotation.x = -Math.PI / 2;

  // Thảm.
  const rugOuter = add(room, new THREE.PlaneGeometry(13.6, 8.6), lam(0xc9d6f0), 0, 0.012, 1.2, { cast: false, receive: true });
  const rugInner = add(room, new THREE.PlaneGeometry(13.0, 8.0), lam(0xe4ecfa), 0, 0.018, 1.2, { cast: false, receive: true });
  rugOuter.rotation.x = rugInner.rotation.x = -Math.PI / 2;

  // Hai bức tường phía sau (không đổ bóng để nắng từ cửa sổ vào được phòng).
  const wall = lam(0xf1f4fb);
  add(room, rbox(17.4, 5.4, 0.4), wall, 0, 2.45, -7.7, { cast: false, receive: true });
  add(room, rbox(0.4, 5.4, 15.4), wall, -8.7, 2.45, 0, { cast: false, receive: true });
  const skirting = lam(0xd6dcec);
  add(room, new THREE.BoxGeometry(17, 0.3, 0.08), skirting, 0, 0.15, -7.46, { cast: false });
  add(room, new THREE.BoxGeometry(0.08, 0.3, 15), skirting, -8.46, 0.15, 0, { cast: false });

  // Cửa sổ trên tường trái.
  const frame = lam(0xffffff);
  add(room, rbox(0.14, 2.7, 5.0, 0.04), frame, -8.46, 2.9, 1.2, { cast: false });
  const glass = add(room, new THREE.PlaneGeometry(4.7, 2.4), new THREE.MeshBasicMaterial({ color: 0xcdeaff }), -8.38, 2.9, 1.2, { cast: false });
  glass.rotation.y = Math.PI / 2;
  add(room, new THREE.BoxGeometry(0.06, 2.4, 0.08), frame, -8.36, 2.9, 1.2, { cast: false });
  add(room, new THREE.BoxGeometry(0.06, 0.08, 4.7), frame, -8.36, 2.9, 1.2, { cast: false });
  add(room, rbox(0.4, 0.1, 5.2, 0.03), frame, -8.3, 1.52, 1.2, { cast: false });
  // Vệt nắng trên sàn.
  const sunPatch = add(room, new THREE.PlaneGeometry(3.2, 4.6), new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.28, depthWrite: false }), -6.3, 0.022, 1.6, { cast: false });
  sunPatch.rotation.x = -Math.PI / 2;

  // Kệ sách.
  const shelf = new THREE.Group();
  shelf.position.set(-5.2, 0, -7.2);
  room.add(shelf);
  const wood = lam(0xdcb98f);
  add(shelf, rbox(2.9, 3.4, 0.55, 0.04), wood, 0, 1.7, 0);
  const bookColors = [0xe98bb0, 0x6c7bd9, 0x3fbfa8, 0xeda24a, 0x4da6e8, 0x9580e6, 0xf2d06b, 0xef8f7a];
  for (let row = 0; row < 3; row++) {
    add(shelf, new THREE.BoxGeometry(2.6, 0.9, 0.1), lam(0xc49d70), 0, 0.72 + row * 1.0, 0.24, { cast: false });
    let x = -1.2;
    for (let i = 0; x < 1.1; i++) {
      const w = 0.12 + ((row * 7 + i * 3) % 4) * 0.035;
      const h = 0.5 + ((row * 5 + i * 11) % 5) * 0.06;
      add(shelf, rbox(w, h, 0.34, 0.015), lam(bookColors[(row * 3 + i) % bookColors.length]), x + w / 2, 0.3 + row * 1.0 + h / 2, 0.3, { cast: false });
      x += w + 0.02 + (i % 4 === 3 ? 0.14 : 0);
    }
  }

  // Cây cảnh.
  const greens = [0x6cc08b, 0x57ad7b, 0x86d19f];
  const leafGeo = new THREE.IcosahedronGeometry(1, 0);
  for (const [x, z, s] of [[7.5, -6.5, 1.15], [-7.5, 6.3, 1], [7.5, 6.3, 0.9], [-7.5, -3.4, 0.8]]) {
    const plant = new THREE.Group();
    plant.position.set(x, 0, z);
    plant.scale.setScalar(s);
    room.add(plant);
    add(plant, new THREE.CylinderGeometry(0.36, 0.27, 0.55, 14), lam(0xd9966f), 0, 0.275, 0);
    add(plant, new THREE.CylinderGeometry(0.04, 0.05, 0.6, 6), lam(0x8a6a4a), 0, 0.8, 0);
    [[0, 1.35, 0, 0.5], [0.3, 1.05, 0.12, 0.36], [-0.28, 1.12, -0.1, 0.38], [0.05, 1.75, -0.05, 0.34]].forEach(([lx, ly, lz, r], i) => {
      const leaf = add(plant, leafGeo, lam(greens[i % 3], { flatShading: true }), lx, ly, lz);
      leaf.scale.setScalar(r);
      leaf.rotation.set(i, i * 2, i * 3);
    });
  }

  // Bình nước.
  const cooler = new THREE.Group();
  cooler.position.set(7.6, 0, -2.6);
  room.add(cooler);
  add(cooler, rbox(0.7, 1.2, 0.7, 0.08), lam(0xf4f6fb), 0, 0.6, 0);
  add(cooler, new THREE.CylinderGeometry(0.27, 0.27, 0.7, 16), lam(0x9fd4f7, { transparent: true, opacity: 0.85 }), 0, 1.55, 0);
  add(cooler, new THREE.BoxGeometry(0.12, 0.08, 0.1), lam(0x4da6e8), 0, 0.85, 0.38, { cast: false });

  // Đồng hồ treo tường (chạy theo giờ thật).
  const clock = new THREE.Group();
  clock.position.set(-2.4, 4.0, -7.47);
  room.add(clock);
  add(clock, new THREE.CylinderGeometry(0.5, 0.5, 0.08, 32), lam(0x596080), 0, 0, 0, { cast: false }).rotation.x = Math.PI / 2;
  add(clock, new THREE.CircleGeometry(0.43, 32), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, 0, 0.045, { cast: false });
  const hand = (len, w, color) => {
    const pivot = new THREE.Group();
    pivot.position.z = 0.06;
    add(pivot, new THREE.BoxGeometry(w, len, 0.01), new THREE.MeshBasicMaterial({ color }), 0, len / 2 - 0.03, 0, { cast: false });
    clock.add(pivot);
    return pivot;
  };
  const hourHand = hand(0.24, 0.045, 0x2b3350);
  const minuteHand = hand(0.36, 0.03, 0x2b3350);
  const secondHand = hand(0.38, 0.012, 0xe5484d);

  // Bảng kanban trên tường sau.
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 1024;
  boardCanvas.height = 440;
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  add(room, rbox(6.7, 3.0, 0.12, 0.05), lam(0xc9d0e2), 3.9, 3.0, -7.46, { cast: false });
  add(room, new THREE.PlaneGeometry(6.4, 2.75), new THREE.MeshBasicMaterial({ map: boardTex }), 3.9, 3.0, -7.39, { cast: false });

  function drawBoard(statusByRole) {
    const g = boardCanvas.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 1024, 440);
    const columns = [
      { title: 'ĐANG NGHỈ', match: ['idle'], color: '#8b94ab' },
      { title: 'ĐANG CHẠY', match: ['running', 'error'], color: hex(STATUS_COLOR.running) },
      { title: 'ĐÃ XONG', match: ['done'], color: hex(STATUS_COLOR.done) },
    ];
    columns.forEach((col, ci) => {
      const x0 = ci * 341;
      const roles = DESKS.filter((d) => col.match.includes(statusByRole[d.role] || 'idle'));
      if (ci) {
        g.fillStyle = '#e3e7f1';
        g.fillRect(x0, 20, 3, 400);
      }
      g.fillStyle = col.color;
      g.font = '800 30px system-ui, sans-serif';
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      g.fillText(`${col.title}  ${roles.length}`, x0 + 26, 52);
      g.fillRect(x0 + 26, 66, 290, 5);
      roles.forEach((d, i) => {
        const x = x0 + 26 + (i % 2) * 150;
        const y = 92 + Math.floor(i / 2) * 82;
        g.fillStyle = hex(d.color);
        g.beginPath();
        g.roundRect(x, y, 138, 68, 10);
        g.fill();
        g.fillStyle = '#ffffff';
        g.font = '700 26px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(d.name, x + 69, y + 36);
      });
    });
    boardTex.needsUpdate = true;
  }

  function tickClock() {
    const d = new Date();
    const s = d.getSeconds();
    const m = d.getMinutes() + s / 60;
    const h = (d.getHours() % 12) + m / 60;
    secondHand.rotation.z = (-s / 60) * Math.PI * 2;
    minuteHand.rotation.z = (-m / 60) * Math.PI * 2;
    hourHand.rotation.z = (-h / 12) * Math.PI * 2;
  }

  return { drawBoard, tickClock };
}

// ---------- bàn + nhân vật ----------

function buildDesk(def) {
  const group = new THREE.Group();
  group.position.set(def.x, 0, def.z);
  group.userData.role = def.role;

  const ringMat = new THREE.MeshBasicMaterial({ color: STATUS_COLOR.idle, transparent: true, opacity: 0.4, depthWrite: false });
  const ring = add(group, new THREE.RingGeometry(1.62, 1.8, 56), ringMat, 0, 0.03, -0.05, { cast: false });
  ring.rotation.x = -Math.PI / 2;

  // Bàn: mặt gỗ sáng, tấm chắn phía trước mang màu của vai.
  add(group, rbox(2.4, 0.12, 1.2, 0.05), lam(0xfbf4e8), 0, 0.82, 0.3);
  add(group, rbox(0.1, 0.78, 1.05, 0.03), lam(0xe6d8c3), -1.05, 0.4, 0.3);
  add(group, rbox(0.1, 0.78, 1.05, 0.03), lam(0xe6d8c3), 1.05, 0.4, 0.3);
  add(group, rbox(2.0, 0.5, 0.07, 0.03), lam(def.color), 0, 0.5, 0.78);

  // Laptop: màn hình quay về nhân vật, lưng máy có đèn trạng thái hướng ra người xem.
  add(group, rbox(0.74, 0.04, 0.5, 0.015), lam(0xd9deea), 0, 0.9, 0.22);
  const lid = add(group, rbox(0.74, 0.5, 0.04, 0.015), lam(0xc6cddd), 0, 1.13, 0.5);
  lid.rotation.x = 0.22;
  const lightMat = new THREE.MeshBasicMaterial({ color: STATUS_COLOR.idle, transparent: true });
  add(lid, new THREE.CircleGeometry(0.095, 24), lightMat, 0, 0.02, 0.022, { cast: false });

  // Cốc và sổ.
  add(group, new THREE.CylinderGeometry(0.09, 0.08, 0.17, 14), lam(def.color), 0.82, 0.97, 0.35);
  add(group, rbox(0.42, 0.04, 0.3, 0.01), lam(0xffffff), -0.75, 0.9, 0.35).rotation.y = 0.25;

  // Ghế.
  const chair = lam(0x8690ad);
  add(group, rbox(0.74, 0.1, 0.72, 0.04), chair, 0, 0.52, -0.6);
  add(group, rbox(0.74, 0.85, 0.1, 0.04), chair, 0, 1.0, -0.98);
  add(group, new THREE.CylinderGeometry(0.05, 0.05, 0.46, 8), lam(0x5f6884), 0, 0.24, -0.6);
  add(group, new THREE.CylinderGeometry(0.34, 0.34, 0.04, 16), lam(0x5f6884), 0, 0.03, -0.6);

  // Nhân vật.
  const person = new THREE.Group();
  person.position.set(0, 0, -0.55);
  group.add(person);
  const cloth = lam(def.color);
  add(person, new THREE.CapsuleGeometry(0.28, 0.34, 6, 16), cloth, 0, 0.98, 0);

  const head = new THREE.Group();
  head.position.y = 1.62;
  person.add(head);
  add(head, new THREE.SphereGeometry(0.31, 24, 18), lam(0xffdcc4));
  const hair = add(head, new THREE.SphereGeometry(0.325, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), lam(def.hair), 0, 0.01, -0.01);
  hair.rotation.x = -0.38;
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x2a2233 });
  const eyeGeo = new THREE.SphereGeometry(0.036, 10, 8);
  const eyes = [add(head, eyeGeo, eyeMat, -0.115, -0.02, 0.285, { cast: false }), add(head, eyeGeo, eyeMat, 0.115, -0.02, 0.285, { cast: false })];
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xff9fb0, transparent: true, opacity: 0.55 });
  for (const sx of [-1, 1]) {
    const cheek = add(head, new THREE.SphereGeometry(0.05, 10, 8), cheekMat, sx * 0.19, -0.1, 0.235, { cast: false });
    cheek.scale.z = 0.3;
  }
  const mouth = add(head, new THREE.TorusGeometry(0.045, 0.012, 6, 12, Math.PI), eyeMat, 0, -0.11, 0.29, { cast: false });
  mouth.rotation.z = Math.PI;

  // Phụ kiện riêng từng vai.
  const dark = lam(0x2b3350);
  const glasses = () => {
    for (const sx of [-1, 1]) add(head, new THREE.TorusGeometry(0.075, 0.012, 6, 18), dark, sx * 0.115, -0.02, 0.3, { cast: false });
    add(head, new THREE.BoxGeometry(0.08, 0.012, 0.012), dark, 0, -0.02, 0.31, { cast: false });
  };
  if (def.role === 'pm') add(person, rbox(0.09, 0.26, 0.03, 0.01), lam(0xf2d06b), 0, 1.08, 0.275, { cast: false });
  if (def.role === 'ba') add(head, new THREE.SphereGeometry(0.14, 14, 10), lam(def.hair), 0, 0.33, -0.12);
  if (def.role === 'architect' || def.role === 'reviewer') glasses();
  if (def.role === 'dev') {
    const band = add(head, new THREE.TorusGeometry(0.335, 0.03, 8, 24, Math.PI), dark, 0, 0.02, 0);
    band.rotation.y = 0;
    for (const sx of [-1, 1]) add(head, new THREE.SphereGeometry(0.085, 12, 10), dark, sx * 0.33, -0.02, 0);
  }
  if (def.role === 'tester') {
    add(head, new THREE.SphereGeometry(0.335, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.36), lam(def.color), 0, 0.03, 0);
    add(head, rbox(0.36, 0.03, 0.2, 0.012), lam(def.color), 0, 0.2, 0.3);
  }

  // Tay: xoay quanh vai; góc âm đưa tay ra trước, gần -π là giơ lên trời.
  const arms = [-1, 1].map((sx) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.31, 1.17, 0.02);
    add(pivot, new THREE.CapsuleGeometry(0.075, 0.3, 4, 10), cloth, 0, -0.2, 0);
    add(pivot, new THREE.SphereGeometry(0.08, 10, 8), lam(0xffdcc4), 0, -0.42, 0);
    person.add(pivot);
    return pivot;
  });

  // Dấu hiệu nổi.
  const check = textSprite('✓', { bg: hex(STATUS_COLOR.done), size: 0.62 });
  const bang = textSprite('!', { bg: hex(STATUS_COLOR.error), size: 0.62 });
  check.position.set(0, 2.45, -0.55);
  bang.position.set(0, 2.45, -0.55);
  const zs = [0, 1, 2].map(() => textSprite('z', { fg: '#7f89a6', size: 0.3 }));
  group.add(check, bang, ...zs);

  // "Chữ" bay lên từ laptop khi đang chạy.
  const bitMat = new THREE.MeshBasicMaterial({ color: def.color, transparent: true });
  const bits = [0, 1, 2, 3, 4].map(() => add(group, rbox(0.16, 0.05, 0.02, 0.01), bitMat.clone(), 0, 0, 0, { cast: false }));
  bits.forEach((b) => (b.visible = false));

  return {
    def, group, ring, ringMat, lightMat, person, head, eyes, arms, check, bang, zs, bits,
    status: 'idle', celebrate: 0, selected: false, seed: Math.random() * 20,
    pose: { arm: -0.55, tilt: 0.5, turn: 0, eye: 0.12 },
  };
}

// ---------- pháo giấy ----------

function buildConfetti(scene) {
  const colors = [0xf5a623, 0x2fb37c, 0x4da6e8, 0xe98bb0, 0x9580e6, 0xf2d06b];
  const geo = new THREE.PlaneGeometry(0.11, 0.07);
  const pool = Array.from({ length: 72 }, (_, i) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide }));
    m.visible = false;
    scene.add(m);
    return { m, v: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0 };
  });
  let cursor = 0;
  return {
    burst(x, y, z) {
      for (let i = 0; i < 24; i++) {
        const p = pool[cursor++ % pool.length];
        p.m.position.set(x, y, z);
        p.m.visible = true;
        const a = Math.random() * Math.PI * 2;
        const r = 0.6 + Math.random() * 1.3;
        p.v.set(Math.cos(a) * r, 3.2 + Math.random() * 2.2, Math.sin(a) * r);
        p.spin.set(Math.random() * 9, Math.random() * 9, Math.random() * 9);
        p.life = 2.2;
      }
    },
    update(dt) {
      for (const p of pool) {
        if (p.life <= 0) continue;
        p.life -= dt;
        p.v.y -= 7.5 * dt;
        p.m.position.addScaledVector(p.v, dt);
        p.m.rotation.x += p.spin.x * dt;
        p.m.rotation.y += p.spin.y * dt;
        if (p.life <= 0 || p.m.position.y < 0.03) {
          p.life = 0;
          p.m.visible = false;
        }
      }
    },
  };
}

// ---------- cảnh ----------

export function createOffice(canvas, labelsEl, onSelect) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 120);
  camera.position.set(17, 15, 19);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 1.3, -0.4);
  controls.enablePan = false;
  controls.enableDamping = !reducedMotion;
  controls.minZoom = 0.7;
  controls.maxZoom = 2.4;
  controls.minAzimuthAngle = 0.18;
  controls.maxAzimuthAngle = 1.3;
  controls.minPolarAngle = 0.7;
  controls.maxPolarAngle = 1.25;
  controls.update();

  let dirty = true;
  controls.addEventListener('change', () => (dirty = true));

  scene.add(new THREE.HemisphereLight(0xffffff, 0xf0dcc4, 1.25));
  const sun = new THREE.DirectionalLight(0xfff2dc, 1.9);
  sun.position.set(-10, 16, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -13;
  sun.shadow.camera.right = sun.shadow.camera.top = 13;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 50;
  sun.shadow.bias = -0.0006;
  sun.shadow.radius = 5;
  scene.add(sun);

  const room = buildRoom(scene);
  const confetti = buildConfetti(scene);

  const desks = new Map();
  const statusByRole = {};
  for (const def of DESKS) {
    const desk = buildDesk(def);
    scene.add(desk.group);

    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.dataset.status = 'idle';
    tag.style.setProperty('--role', hex(def.color));
    const name = document.createElement('b');
    name.textContent = def.name;
    const sub = document.createElement('span');
    sub.textContent = STATUS_TEXT.idle;
    const task = document.createElement('em');
    tag.append(name, sub, task);
    labelsEl.append(tag);
    Object.assign(desk, { tag, sub, task });
    desks.set(def.role, desk);
    statusByRole[def.role] = 'idle';
  }
  room.drawBoard(statusByRole);

  function setStatus(role, status, detail, task) {
    const desk = desks.get(role);
    if (!desk) return;
    desk.sub.textContent = detail || STATUS_TEXT[status];
    desk.task.textContent = status === 'running' && task ? task : '';
    if (desk.status === status) return;

    const previous = desk.status;
    desk.status = status;
    statusByRole[role] = status;
    desk.tag.dataset.status = status;
    desk.ringMat.color.setHex(STATUS_COLOR[status]);
    desk.lightMat.color.setHex(STATUS_COLOR[status]);
    if (status === 'done' && previous === 'running') {
      desk.celebrate = 2.6;
      if (!reducedMotion) confetti.burst(desk.def.x, 2.3, desk.def.z - 0.4);
    }
    room.drawBoard(statusByRole);
    dirty = true;
  }

  function setSelected(role) {
    for (const desk of desks.values()) {
      desk.selected = desk.def.role === role;
      desk.tag.dataset.dim = String(Boolean(role) && !desk.selected);
    }
    dirty = true;
  }

  // Bấm (không phải kéo) vào một bàn để chọn.
  const raycaster = new THREE.Raycaster();
  let down = null;
  canvas.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
    const rect = canvas.getBoundingClientRect();
    const point = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(point, camera);
    const hit = raycaster.intersectObjects([...desks.values()].map((d) => d.group), true)[0];
    let node = hit?.object;
    while (node && !node.userData.role) node = node.parent;
    onSelect(node?.userData.role || null);
  });

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas.parentElement;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    // Giữ cả căn phòng trong khung hình dù cửa sổ rộng hay hẹp.
    const halfH = Math.max(8.6, 13.5 / aspect);
    camera.left = -halfH * aspect;
    camera.right = halfH * aspect;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  new ResizeObserver(resize).observe(canvas.parentElement);
  resize();

  const anchor = new THREE.Vector3();
  function placeLabels() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    for (const desk of desks.values()) {
      anchor.set(desk.def.x, 2.95, desk.def.z - 0.55).project(camera);
      desk.tag.style.left = `${((anchor.x + 1) / 2) * w}px`;
      desk.tag.style.top = `${((1 - anchor.y) / 2) * h}px`;
    }
  }

  function updateDesk(d, dt, t) {
    const k = 1 - Math.exp(-9 * dt);
    const tt = t + d.seed;
    const s = d.status;
    const celebrating = s === 'done' && d.celebrate > 0;
    if (celebrating) d.celebrate -= dt;

    // Tư thế đích theo trạng thái.
    const target =
      s === 'running' ? { arm: -1.18, tilt: 0.14, turn: Math.sin(tt * 0.8) * 0.2, eye: 1 }
      : celebrating ? { arm: -2.8, tilt: -0.22, turn: 0, eye: 1 }
      : s === 'done' ? { arm: -0.8, tilt: -0.04, turn: Math.sin(tt * 0.5) * 0.3, eye: 1 }
      : s === 'error' ? { arm: -2.3, tilt: 0.1, turn: Math.sin(tt * 18) * 0.14, eye: 1 }
      : { arm: -0.55, tilt: 0.5 + Math.sin(tt * 1.3) * 0.04, turn: 0, eye: 0.12 };
    for (const key in target) d.pose[key] += (target[key] - d.pose[key]) * k;

    const typing = s === 'running' ? 0.14 : celebrating ? 0.22 : 0;
    const rate = s === 'running' ? 17 : 11;
    d.arms[0].rotation.x = d.pose.arm + Math.sin(tt * rate) * typing;
    d.arms[1].rotation.x = d.pose.arm + Math.cos(tt * rate * 0.9) * typing;
    d.arms[0].rotation.z = celebrating ? -0.35 : 0;
    d.arms[1].rotation.z = celebrating ? 0.35 : 0;
    d.head.rotation.x = d.pose.tilt;
    d.head.rotation.y = d.pose.turn;
    d.eyes[0].scale.y = d.eyes[1].scale.y = d.pose.eye;
    d.person.position.y = celebrating ? Math.abs(Math.sin(tt * 8)) * 0.22 : Math.sin(tt * 1.4) * 0.012;

    // Vòng sàn và đèn trên lưng laptop.
    const pulse = s === 'running' ? 0.65 + Math.sin(tt * 4) * 0.3 : s === 'idle' ? 0.35 : 0.9;
    d.ringMat.opacity = pulse;
    d.lightMat.opacity = s === 'idle' ? 0.5 : pulse;
    d.ring.scale.setScalar(d.selected ? 1.1 : 1);

    // zzz khi nghỉ.
    d.zs.forEach((z, i) => {
      z.visible = s === 'idle';
      if (!z.visible) return;
      const p = (tt * 0.32 + i / 3) % 1;
      z.position.set(0.38 + p * 0.45, 2.15 + p * 0.8, -0.5);
      z.scale.setScalar(0.16 + p * 0.2);
      z.material.opacity = Math.sin(p * Math.PI);
    });

    // Chữ bay lên khi đang chạy.
    d.bits.forEach((b, i) => {
      b.visible = s === 'running';
      if (!b.visible) return;
      const p = (tt * 0.55 + i / d.bits.length) % 1;
      b.position.set(-0.36 + ((i * 37) % 5) * 0.18, 1.45 + p * 1.0, 0.55);
      b.scale.set(0.6 + ((i * 13) % 3) * 0.35, 1, 1);
      b.material.opacity = Math.sin(p * Math.PI) * 0.9;
    });

    d.check.visible = s === 'done';
    d.bang.visible = s === 'error';
    const bob = Math.sin(tt * 2.4) * 0.05;
    d.check.position.y = d.bang.position.y = 2.5 + bob + (celebrating ? 0.25 : 0);
  }

  let last = 0;
  let paused = false;
  function frame(now) {
    requestAnimationFrame(frame);
    if (paused) return;
    if (reducedMotion) {
      // Không hoạt ảnh: đặt thẳng tư thế cuối và chỉ vẽ khi có thay đổi.
      if (!dirty) return;
      for (const d of desks.values()) updateDesk(d, 10, 0);
    } else {
      const dt = (now - last) / 1000;
      if (dt < 1 / 34) return; // giới hạn ~30 khung hình/giây cho nhẹ máy
      last = now;
      const step = Math.min(dt, 0.1);
      for (const d of desks.values()) updateDesk(d, step, now / 1000);
      confetti.update(step);
      controls.update();
    }
    dirty = false;
    room.tickClock();
    renderer.render(scene, camera);
    placeLabels();
  }
  requestAnimationFrame(frame);

  function setPaused(value) {
    paused = value;
    if (!value) {
      resize();
      dirty = true;
    }
  }

  return { setStatus, setSelected, setPaused };
}
