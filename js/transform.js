/**
 * 将 qualia 旋转矩阵作用于图片的每个像素。
 *
 * 数学原理：
 *   对每个像素的 RGB 向量先中心化（减去 128），使中性灰成为原点；
 *   然后应用 3×3 旋转矩阵，再还原（加回 128）并钳制到 [0, 255]。
 *
 *   这保证了：
 *   - 中性灰 (128,128,128) 在所有旋转下保持不变（哲学意义：中性感知不变）
 *   - 颜色之间的欧氏距离保持（旋转是正交变换）
 *   - 色彩空间的"结构"得以保留，但映射关系被旋转
 *
 * @param {ImageData} imageData - 原始图片像素数据
 * @param {number[]} matrix - 3×3 旋转矩阵，行主序 (row-major)，9 个浮点数
 * @returns {ImageData} 变换后的像素数据
 */
export function applyQualiaTransform(imageData, matrix) {
    const { data, width, height } = imageData;
    const result = new Uint8ClampedArray(data.length);

    const m = matrix; // [m00, m01, m02, m10, m11, m12, m20, m21, m22]

    for (let i = 0; i < data.length; i += 4) {
        // 中心化：将 RGB 从 [0,255] 映射到 [-128,127]
        const r = data[i] - 128;
        const g = data[i + 1] - 128;
        const b = data[i + 2] - 128;

        // 矩阵乘法: c' = M × c
        const r2 = m[0] * r + m[1] * g + m[2] * b;
        const g2 = m[3] * r + m[4] * g + m[5] * b;
        const b2 = m[6] * r + m[7] * g + m[8] * b;

        // 还原 + 钳制
        result[i] = clamp(r2 + 128);
        result[i + 1] = clamp(g2 + 128);
        result[i + 2] = clamp(b2 + 128);
        result[i + 3] = data[i + 3]; // Alpha 不变
    }

    return new ImageData(result, width, height);
}

/**
 * 钳制到 [0, 255] 并四舍五入
 */
function clamp(v) {
    if (v <= 0) return 0;
    if (v >= 255) return 255;
    return Math.round(v);
}
