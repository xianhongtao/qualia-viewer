import * as THREE from 'three';

/**
 * 初始化 Qualia 色彩空间正方体场景。
 *
 * 场景包含：
 * - 白色线框正方体（代表 RGB 色彩空间边界）
 * - R(红)/G(绿)/B(蓝) 三色坐标轴
 * - 白色圆锥箭头指示正方向
 * - 轴端文字标签
 * - 鼠标/触摸拖拽旋转交互
 *
 * @param {HTMLElement} container - 放置 Three.js canvas 的 DOM 容器
 * @param {function} onMatrixChange - 矩阵变化回调，接收 9 元素行主序数组
 * @returns {{ dispose: function }} 清理函数
 */
export function initCubeScene(container, onMatrixChange, onEulerChange) {
    // ========== 基础场景 ==========

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
        42,
        container.clientWidth / Math.max(container.clientHeight, 1),
        0.1,
        100
    );
    camera.position.set(3.5, 2.8, 4.5);
    camera.lookAt(0, 0, 0);

    // 屏幕空间轴：拖拽时绕这些轴旋转，始终跟屏幕方向一致
    const viewDir = new THREE.Vector3();
    camera.getWorldDirection(viewDir);
    const screenRight = new THREE.Vector3()
        .crossVectors(viewDir, new THREE.Vector3(0, 1, 0)).normalize();
    const screenUp = new THREE.Vector3()
        .crossVectors(screenRight, viewDir).normalize();

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    // ========== 旋转组 ==========

    const cubeGroup = new THREE.Group();
    scene.add(cubeGroup);

    // ========== 初始旋转 ==========

    const INITIAL_QUAT = new THREE.Quaternion(); // 单位四元数 = 无旋转
    cubeGroup.quaternion.copy(INITIAL_QUAT);

    /** 绕任意世界轴旋转，并触发 Euler 回调 */
    function rotateWorldVec(axisVec, delta) {
        const q = new THREE.Quaternion().setFromAxisAngle(axisVec, delta);
        cubeGroup.quaternion.premultiply(q);

        if (onEulerChange) {
            const euler = new THREE.Euler().setFromQuaternion(cubeGroup.quaternion, 'YXZ');
            onEulerChange({ x: euler.x, y: euler.y, z: euler.z });
        }
    }

    /** 绕立方体当前本地轴旋转（拨轮用） */
    function rotateLocalAxis(axis, delta) {
        const v = new THREE.Vector3(
            axis === 'x' ? 1 : 0,
            axis === 'y' ? 1 : 0,
            axis === 'z' ? 1 : 0
        );
        const q = new THREE.Quaternion().setFromAxisAngle(v, delta);
        cubeGroup.quaternion.multiply(q);

        if (onEulerChange) {
            const euler = new THREE.Euler().setFromQuaternion(cubeGroup.quaternion, 'YXZ');
            onEulerChange({ x: euler.x, y: euler.y, z: euler.z });
        }
    }

    // ========== 线框正方体 ==========

    const cubeHalf = 1.0;
    const boxGeom = new THREE.BoxGeometry(cubeHalf * 2, cubeHalf * 2, cubeHalf * 2);
    const edgesGeom = new THREE.EdgesGeometry(boxGeom);
    const edgesMat = new THREE.LineBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.7,
    });
    const wireframe = new THREE.LineSegments(edgesGeom, edgesMat);
    cubeGroup.add(wireframe);

    // ========== 坐标轴 ==========

    const axisLen = 2.0;

    /** 创建线段 */
    function createLine(from, to, color, opacity = 1) {
        const geom = new THREE.BufferGeometry().setFromPoints([from, to]);
        const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
        return new THREE.Line(geom, mat);
    }

    const O = new THREE.Vector3(0, 0, 0);
    const pX = new THREE.Vector3(axisLen, 0, 0);
    const pY = new THREE.Vector3(0, axisLen, 0);
    const pZ = new THREE.Vector3(0, 0, axisLen);
    const nX = new THREE.Vector3(-axisLen, 0, 0);
    const nY = new THREE.Vector3(0, -axisLen, 0);
    const nZ = new THREE.Vector3(0, 0, -axisLen);

    // 正半轴（实色）
    cubeGroup.add(createLine(O, pX, 0xff4444)); // R 轴: Red
    cubeGroup.add(createLine(O, pY, 0x44ff44)); // G 轴: Green
    cubeGroup.add(createLine(O, pZ, 0x4488ff)); // B 轴: Blue

    // 负半轴（半透明暗色）
    cubeGroup.add(createLine(O, nX, 0x662222, 0.35));
    cubeGroup.add(createLine(O, nY, 0x226622, 0.35));
    cubeGroup.add(createLine(O, nZ, 0x222266, 0.35));

    // ========== 白色箭头（正方向） ==========

    function createArrow(tip, direction) {
        const coneGeom = new THREE.ConeGeometry(0.1, 0.32, 8, 8);
        const coneMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const cone = new THREE.Mesh(coneGeom, coneMat);
        cone.position.copy(tip);

        // ConeGeometry 默认尖端朝 +Y，旋转到目标方向
        const defaultDir = new THREE.Vector3(0, 1, 0);
        const quat = new THREE.Quaternion().setFromUnitVectors(
            defaultDir,
            direction.clone().normalize()
        );
        cone.setRotationFromQuaternion(quat);

        return cone;
    }

    cubeGroup.add(createArrow(pX, new THREE.Vector3(1, 0, 0)));
    cubeGroup.add(createArrow(pY, new THREE.Vector3(0, 1, 0)));
    cubeGroup.add(createArrow(pZ, new THREE.Vector3(0, 0, 1)));

    // ========== 轴标签 (Sprite) ==========

    function createLabel(text, position, color) {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = color;
        ctx.font = 'bold 64px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, size / 2, size / 2);

        const texture = new THREE.CanvasTexture(canvas);
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;

        const spriteMat = new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            depthTest: false,
            depthWrite: false,
        });
        const sprite = new THREE.Sprite(spriteMat);
        sprite.position.copy(position);
        sprite.scale.set(0.55, 0.55, 1);
        return sprite;
    }

    const labelDist = axisLen + 0.35;
    cubeGroup.add(createLabel('R', new THREE.Vector3(labelDist, 0, 0), '#ff6666'));
    cubeGroup.add(createLabel('G', new THREE.Vector3(0, labelDist, 0), '#66ff66'));
    cubeGroup.add(createLabel('B', new THREE.Vector3(0, 0, labelDist), '#6699ff'));

    // 负半轴标签（暗色）
    cubeGroup.add(createLabel('R', new THREE.Vector3(-labelDist, 0, 0), '#441111'));
    cubeGroup.add(createLabel('G', new THREE.Vector3(0, -labelDist, 0), '#114411'));
    cubeGroup.add(createLabel('B', new THREE.Vector3(0, 0, -labelDist), '#111144'));

    // ========== 固定参考轴（世界空间，不旋转） ==========

    /** 创建虚线轴 */
    function createDashedLine(from, to, color) {
        const dir = new THREE.Vector3().subVectors(to, from);
        const len = dir.length();
        const mid = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5);
        const geom = new THREE.BufferGeometry().setFromPoints([from, to]);
        const mat = new THREE.LineDashedMaterial({
            color,
            transparent: true,
            opacity: 0.4,
            dashSize: 0.2,
            gapSize: 0.1,
        });
        const line = new THREE.Line(geom, mat);
        line.computeLineDistances();
        return line;
    }

    function createFixedLabel(text, position, color) {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = color;
        ctx.font = 'bold 48px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, size / 2, size / 2);

        const texture = new THREE.CanvasTexture(canvas);
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;

        const spriteMat = new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            opacity: 0.5,
            depthTest: false,
            depthWrite: false,
        });
        const sprite = new THREE.Sprite(spriteMat);
        sprite.position.copy(position);
        sprite.scale.set(0.45, 0.45, 1);
        return sprite;
    }

    // 固定虚线轴（正负都有，半透明）
    scene.add(createDashedLine(nX, pX, 0xff6666));
    scene.add(createDashedLine(nY, pY, 0x66ff66));
    scene.add(createDashedLine(nZ, pZ, 0x6699ff));

    // 固定轴标签（暗色小字）
    scene.add(createFixedLabel('R', new THREE.Vector3(labelDist, 0, 0), '#883333'));
    scene.add(createFixedLabel('G', new THREE.Vector3(0, labelDist, 0), '#338833'));
    scene.add(createFixedLabel('B', new THREE.Vector3(0, 0, labelDist), '#333388'));

    // ========== 交互：拖拽旋转（Euler 角度，不再用四元数累乘） ==========

    const canvas = renderer.domElement;
    let isDragging = false;
    let prevPos = { x: 0, y: 0 };
    const DRAG_SENSITIVITY = 0.005;

    function clientPos(e) {
        if (e.touches && e.touches.length > 0) {
            return { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }
        return { x: e.clientX, y: e.clientY };
    }

    function onPointerDown(e) {
        if (e.button !== undefined && e.button !== 0) return;
        isDragging = true;
        prevPos = clientPos(e);
        canvas.style.cursor = 'grabbing';
    }

    function onPointerMove(e) {
        if (!isDragging) return;
        const pos = clientPos(e);
        const dx = pos.x - prevPos.x;
        const dy = pos.y - prevPos.y;

        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;

        // 水平拖拽 → 绕屏幕竖轴；垂直拖拽 → 绕屏幕横轴
        rotateWorldVec(screenUp, dx * DRAG_SENSITIVITY);
        rotateWorldVec(screenRight, dy * DRAG_SENSITIVITY);
        prevPos = pos;
    }

    function onPointerUp() {
        isDragging = false;
        canvas.style.cursor = 'grab';
    }

    // 双击重置到初始角度（quaternion slerp 动画）
    let resetAnimId = null;

    function onDoubleClick() {
        if (resetAnimId) cancelAnimationFrame(resetAnimId);

        const startQuat = cubeGroup.quaternion.clone();
        const startTime = performance.now();
        const duration = 500;

        function animStep(now) {
            const t = Math.min((now - startTime) / duration, 1.0);
            const eased = 1 - Math.pow(1 - t, 3);
            cubeGroup.quaternion.copy(startQuat).slerp(INITIAL_QUAT, eased);

            // 同步拨轮
            if (onEulerChange) {
                const euler = new THREE.Euler().setFromQuaternion(cubeGroup.quaternion, 'YXZ');
                onEulerChange({ x: euler.x, y: euler.y, z: euler.z });
            }

            if (t < 1) {
                resetAnimId = requestAnimationFrame(animStep);
            } else {
                resetAnimId = null;
            }
        }

        resetAnimId = requestAnimationFrame(animStep);
    }

    canvas.addEventListener('mousedown', onPointerDown);
    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('mouseup', onPointerUp);
    canvas.addEventListener('dblclick', onDoubleClick);

    canvas.addEventListener('touchstart', (e) => {
        e.preventDefault();
        onPointerDown(e);
    }, { passive: false });

    canvas.addEventListener('touchmove', (e) => {
        e.preventDefault();
        onPointerMove(e);
    }, { passive: false });

    canvas.addEventListener('touchend', onPointerUp);

    canvas.style.cursor = 'grab';
    canvas.style.touchAction = 'none';

    // ========== 动画循环 ==========

    function animate() {
        requestAnimationFrame(animate);

        // 从四元数提取 3×3 旋转矩阵（行主序）
        const m4 = new THREE.Matrix4().makeRotationFromQuaternion(cubeGroup.quaternion);
        const el = m4.elements;

        // Three.js Matrix4 列主序存储:
        // el[0]=col0.x  el[4]=col1.x  el[8] =col2.x
        // el[1]=col0.y  el[5]=col1.y  el[9] =col2.y
        // el[2]=col0.z  el[6]=col1.z  el[10]=col2.z
        //
        // 行主序 3×3 (row-major):
        // row0: [el[0], el[4], el[8]]
        // row1: [el[1], el[5], el[9]]
        // row2: [el[2], el[6], el[10]]
        const matrix = [
            el[0], el[4], el[8],
            el[1], el[5], el[9],
            el[2], el[6], el[10],
        ];

        if (onMatrixChange) {
            onMatrixChange(matrix);
        }

        renderer.render(scene, camera);
    }

    animate();

    // ========== 尺寸响应 ==========

    const resizeObserver = new ResizeObserver(() => {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w === 0 || h === 0) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // ========== 清理 ==========

    return {
        /** 绕当前本地轴旋转 delta 弧度（轴跟随物体，无边界） */
        rotateAxis(axis, delta) {
            rotateLocalAxis(axis, delta);
        },

        dispose() {
            if (resetAnimId) cancelAnimationFrame(resetAnimId);
            resizeObserver.disconnect();
            renderer.dispose();
            canvas.removeEventListener('mousedown', onPointerDown);
            window.removeEventListener('mousemove', onPointerMove);
            window.removeEventListener('mouseup', onPointerUp);
            canvas.removeEventListener('dblclick', onDoubleClick);
            canvas.removeEventListener('touchstart', onPointerDown);
            canvas.removeEventListener('touchmove', onPointerMove);
            canvas.removeEventListener('touchend', onPointerUp);
            if (renderer.domElement.parentNode) {
                renderer.domElement.parentNode.removeChild(renderer.domElement);
            }
        },
    };
}
