/**
 * Qualia Viewer — 主入口
 *
 * 数据流：
 *   用户旋转正方体 → 3×3 旋转矩阵 → 像素变换引擎 → 右侧 Canvas
 *
 *           ┌──────────────┐
 *           │  cube-scene  │──quaternion──→ 矩阵提取
 *           └──────────────┘                    │
 *                                               ▼
 *  ┌──────────────┐                    ┌─────────────────┐
 *  │ image-handler│───ImageData───────→│ applyQualiaTransform │
 *  └──────────────┘                    └─────────────────┘
 *                                               │
 *                                               ▼
 *                                      ┌─────────────────┐
 *                                      │ renderTransformed │
 *                                      └─────────────────┘
 */

import { initCubeScene } from './cube-scene.js';
import { applyQualiaTransform } from './transform.js';
import { initImageHandler } from './image-handler.js';

// ========== 状态 ==========

let currentMatrix = null;
let currentImageData = null;
let pendingTransform = false;

// ========== 初始化图片处理 ==========

const imageHandler = initImageHandler({
    onImageLoaded(imageData) {
        currentImageData = imageData;
        if (currentMatrix) {
            const transformed = applyQualiaTransform(imageData, currentMatrix);
            imageHandler.renderTransformed(transformed);
        } else {
            imageHandler.renderTransformed(imageData);
        }
    },
});

// ========== 初始化正方体场景 ==========

const cubeContainer = document.getElementById('cubeContainer');
const cubePlaceholder = document.getElementById('cubePlaceholder');

let rafId = null;

let lastEuler = { x: 0, y: 0, z: 0 };

function onMatrixChange(matrix) {
    currentMatrix = matrix;
    if (!pendingTransform && imageHandler.hasImage()) {
        pendingTransform = true;
        rafId = requestAnimationFrame(() => {
            pendingTransform = false;
            const imageData = imageHandler.getImageData();
            if (imageData) {
                const transformed = applyQualiaTransform(imageData, currentMatrix);
                imageHandler.renderTransformed(transformed);
            }
        });
    }
}

const cubeScene = initCubeScene(cubeContainer, onMatrixChange, onEulerChange);
cubePlaceholder.style.display = 'none';

// ========== 矩阵显示更新 ==========

/** YXZ 分解公式：R = Rz(L)·Rx(J)·Ry(K)，角度值直接嵌入显示 */
function computeFormula(r, c, J, K, L) {
    const sJ = Math.sin(J), cJ = Math.cos(J);
    const sK = Math.sin(K), cK = Math.cos(K);
    const sL = Math.sin(L), cL = Math.cos(L);
    switch (r * 3 + c) {
        case 0: return cK * cL;
        case 1: return sJ * sK * cL - cJ * sL;
        case 2: return cJ * sK * cL + sJ * sL;
        case 3: return cK * sL;
        case 4: return sJ * sK * sL + cJ * cL;
        case 5: return cJ * sK * sL - sJ * cL;
        case 6: return -sK;
        case 7: return sJ * cK;
        case 8: return cJ * cK;
    }
}

function formulaText(r, c, jd, kd, ld) {
    const S = (d) => 's(' + d + '°)', C = (d) => 'c(' + d + '°)';
    const sJ = S(jd), cJ = C(jd), sK = S(kd), cK = C(kd), sL = S(ld), cL = C(ld);
    switch (r * 3 + c) {
        case 0: return cK + '·' + cL;
        case 1: return sJ + '·' + sK + '·' + cL + '−' + cJ + '·' + sL;
        case 2: return cJ + '·' + sK + '·' + cL + '+' + sJ + '·' + sL;
        case 3: return cK + '·' + sL;
        case 4: return sJ + '·' + sK + '·' + sL + '+' + cJ + '·' + cL;
        case 5: return cJ + '·' + sK + '·' + sL + '−' + sJ + '·' + cL;
        case 6: return '−' + sK;
        case 7: return sJ + '·' + cK;
        case 8: return cJ + '·' + cK;
    }
}

function updateMatrixDisplay(J, K, L) {
    const jd = Math.round(J * 180 / Math.PI);
    const kd = Math.round(K * 180 / Math.PI);
    const ld = Math.round(L * 180 / Math.PI);

    for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
            const el = document.getElementById('m' + r + c);
            if (!el) continue;
            const mf = el.querySelector('.mf');
            const mv = el.querySelector('.mv');
            if (mf) mf.textContent = formulaText(r, c, jd, kd, ld);
            if (mv) mv.textContent = computeFormula(r, c, J, K, L).toFixed(2);
        }
    }
}

// ========== Euler → 拨轮同步 ==========

const AXIS_CAP = { x: 'R', y: 'G', z: 'B' };
const dialDotAngle = { x: 0, y: 0, z: 0 };   // dot 跟手用的累计角
const dialDragging = { x: false, y: false, z: false };

function onEulerChange({ x, y, z }) {
    lastEuler = { x, y, z };
    updateMatrixDisplay(x, y, z);
    syncDialNumber('x', x);
    syncDialNumber('y', y);
    syncDialNumber('z', z);
    // 非拖拽中的拨轮，dot 从 Euler 同步
    if (!dialDragging.x) { dialDotAngle.x = x; updateDialDot('x'); }
    if (!dialDragging.y) { dialDotAngle.y = y; updateDialDot('y'); }
    if (!dialDragging.z) { dialDotAngle.z = z; updateDialDot('z'); }
}

function syncDialNumber(axis, rad) {
    const cap = AXIS_CAP[axis];
    const valueEl = document.getElementById('dialValue' + cap);
    let deg = Math.round(rad * 180 / Math.PI);
    deg = ((deg + 180) % 360 + 360) % 360 - 180;
    valueEl.textContent = deg + '°';
}

function updateDialDot(axis) {
    const cap = AXIS_CAP[axis];
    const dotEl = document.querySelector('#dial' + cap + ' .dial-dot');
    const rad = dialDotAngle[axis];
    const modDeg = ((rad * 180 / Math.PI % 360) + 360) % 360;
    dotEl.style.transform = 'rotate(' + modDeg + 'deg) translateY(-22px)';
}

// ========== 无限拨轮（Dial）交互 ==========

function setupDial(axis) {
    const cap = AXIS_CAP[axis];
    const dialEl = document.getElementById('dial' + cap);
    let isDragging = false;
    let lastAngle = 0;

    function getAngle(e) {
        const rect = dialEl.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return Math.atan2(clientY - cy, clientX - cx);
    }

    function onDown(e) {
        if (e.button !== undefined && e.button !== 0) return;
        isDragging = true;
        dialDragging[axis] = true;
        lastAngle = getAngle(e);
        dialEl.style.cursor = 'grabbing';
        e.preventDefault();
    }

    function onMove(e) {
        if (!isDragging) return;
        const angle = getAngle(e);
        let delta = angle - lastAngle;
        if (delta > Math.PI) delta -= 2 * Math.PI;
        if (delta < -Math.PI) delta += 2 * Math.PI;

        cubeScene.rotateAxis(axis, delta);

        // dot 直接跟手，不等待 Euler 回调
        dialDotAngle[axis] += delta;
        updateDialDot(axis);

        lastAngle = angle;
    }

    function onUp() {
        isDragging = false;
        dialDragging[axis] = false;
        dialEl.style.cursor = 'grab';
    }

    dialEl.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);

    dialEl.addEventListener('wheel', (e) => {
        e.preventDefault();
        const delta = (e.deltaY > 0 ? -1 : 1) * 0.08;
        cubeScene.rotateAxis(axis, delta);
    }, { passive: false });

    dialEl.addEventListener('touchstart', (e) => {
        e.preventDefault();
        isDragging = true;
        dialDragging[axis] = true;
        lastAngle = getAngle(e);
    }, { passive: false });

    window.addEventListener('touchmove', (e) => {
        if (!isDragging) return;
        onMove(e);
    });

    window.addEventListener('touchend', onUp);
}

setupDial('x');
setupDial('y');
setupDial('z');

// ========== 面板缩放（拖拽 ┛ 手柄调整高度） ==========

document.querySelectorAll('.resize-handle').forEach(handle => {
    let resizing = false;
    let startY = 0;
    let startHeight = 0;
    let panel = null;

    handle.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        resizing = true;
        panel = handle.closest('.panel');
        startY = e.clientY;
        startHeight = panel.getBoundingClientRect().height;
        handle.style.cursor = 'ns-resize';
        document.body.style.userSelect = 'none';
        e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
        if (!resizing || !panel) return;
        const dy = e.clientY - startY;
        const newHeight = Math.max(120, startHeight + dy);
        panel.style.height = newHeight + 'px';
        panel.style.flex = 'none';
    });

    window.addEventListener('mouseup', () => {
        if (!resizing) return;
        resizing = false;
        panel = null;
        document.body.style.userSelect = '';
    });
});
