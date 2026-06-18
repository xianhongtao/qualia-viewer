/**
 * 图片处理模块：
 * - 支持按钮上传和拖拽上传
 * - 将图片绘制到左侧"原图"Canvas
 * - 缓存 ImageData 供变换引擎使用
 * - 将变换后的 ImageData 绘制到右侧 Canvas
 *
 * @param {object} options
 * @param {function} options.onImageLoaded - 图片加载完成回调
 */
export function initImageHandler({ onImageLoaded }) {
    const uploadBtn = document.getElementById('uploadBtn');
    const fileInput = document.getElementById('fileInput');
    const uploadArea = document.getElementById('uploadArea');
    const originalCanvas = document.getElementById('originalCanvas');
    const originalCtx = originalCanvas.getContext('2d', { willReadFrequently: true });
    const leftPlaceholder = document.getElementById('leftPlaceholder');
    const rightPlaceholder = document.getElementById('rightPlaceholder');
    const transformedCanvas = document.getElementById('transformedCanvas');
    const transformedCtx = transformedCanvas.getContext('2d');

    let cachedImageData = null;
    let cachedImage = null;

    /** 最大尺寸限制，超过则等比缩放以避免性能问题 */
    const MAX_DIMENSION = 2048;

    function loadImage(file) {
        if (!file || !file.type.startsWith('image/')) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                cachedImage = img;
                const imageData = drawOriginal(img);
                cachedImageData = imageData;

                leftPlaceholder.style.display = 'none';
                rightPlaceholder.style.display = 'none';

                if (onImageLoaded) {
                    onImageLoaded(imageData);
                }
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    function drawOriginal(img) {
        const container = originalCanvas.parentElement;
        const maxW = container.clientWidth || 400;
        const maxH = container.clientHeight || 400;

        let w = img.width;
        let h = img.height;

        // 限制最大尺寸
        if (Math.max(w, h) > MAX_DIMENSION) {
            const scale = MAX_DIMENSION / Math.max(w, h);
            w = Math.floor(w * scale);
            h = Math.floor(h * scale);
        }

        // 适配容器
        const fitScale = Math.min(maxW / w, maxH / h, 1);
        w = Math.floor(w * fitScale);
        h = Math.floor(h * fitScale);

        originalCanvas.width = w;
        originalCanvas.height = h;
        originalCtx.drawImage(img, 0, 0, w, h);

        return originalCtx.getImageData(0, 0, w, h);
    }

    // ========== 事件绑定 ==========

    uploadBtn.addEventListener('click', () => {
        fileInput.click();
    });

    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) loadImage(file);
        // 重置 input 以允许重复选择同一文件
        fileInput.value = '';
    });

    uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.stopPropagation();
        uploadArea.classList.add('dragover');
    });

    uploadArea.addEventListener('dragleave', (e) => {
        e.preventDefault();
        e.stopPropagation();
        uploadArea.classList.remove('dragover');
    });

    uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        uploadArea.classList.remove('dragover');
        const file = e.dataTransfer.files[0];
        if (file) loadImage(file);
    });

    // 允许拖拽到页面上传
    document.addEventListener('dragover', (e) => {
        e.preventDefault();
    });

    document.addEventListener('drop', (e) => {
        e.preventDefault();
        // 如果已经在 uploadArea 处理过，不重复处理
        if (e.target.closest('#uploadArea')) return;
        const file = e.dataTransfer.files[0];
        if (file) loadImage(file);
    });

    // ========== 公共接口 ==========

    return {
        /** 获取缓存的原始 ImageData */
        getImageData() {
            return cachedImageData;
        },

        /** 是否有已加载的图片 */
        hasImage() {
            return cachedImageData !== null;
        },

        /** 将变换后的 ImageData 渲染到右侧 Canvas */
        renderTransformed(imageData) {
            transformedCanvas.width = imageData.width;
            transformedCanvas.height = imageData.height;
            transformedCtx.putImageData(imageData, 0, 0);
        },
    };
}
