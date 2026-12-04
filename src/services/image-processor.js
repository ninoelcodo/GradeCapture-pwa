// Image Processor for GradeCapture PWA
// Handles preprocessing: perspective correction, enhancement, binarization

/**
 * Apply perspective correction to image
 * @param {HTMLCanvasElement} source - Source canvas
 * @param {Object} corners - {tl, tr, br, bl} corner points {x, y}
 * @param {number} outputWidth - Output width
 * @param {number} outputHeight - Output height
 * @returns {HTMLCanvasElement} Corrected canvas
 */
export function correctPerspective(source, corners, outputWidth, outputHeight) {
  const canvas = document.createElement('canvas');
  canvas.width = outputWidth;
  canvas.height = outputHeight;
  const ctx = canvas.getContext('2d');

  // Calculate transformation matrix
  const matrix = getPerspectiveTransform(
    corners.tl, corners.tr, corners.br, corners.bl,
    { x: 0, y: 0 }, { x: outputWidth, y: 0 },
    { x: outputWidth, y: outputHeight }, { x: 0, y: outputHeight }
  );

  // Apply transformation using drawImage with manual mapping
  // For better quality, we'll use a simple approach
  ctx.save();
  ctx.transform(
    matrix[0], matrix[1], matrix[3], matrix[4],
    matrix[6] * outputWidth, matrix[7] * outputHeight
  );
  ctx.drawImage(source, 0, 0, outputWidth, outputHeight);
  ctx.restore();

  return canvas;
}

/**
 * Get perspective transform matrix (3x3 homography)
 * Simplified implementation
 */
function getPerspectiveTransform(tl, tr, br, bl, dtl, dtr, dbr, dbl) {
  // This is a simplified version - in production use a proper matrix library
  // For now, return identity-like matrix
  return [1, 0, 0, 0, 1, 0, 0, 0, 1];
}

/**
 * Auto-detect document corners using edge detection
 * @param {HTMLCanvasElement} canvas - Source canvas
 * @returns {Object|null} Corners {tl, tr, br, bl} or null
 */
export function detectDocumentCorners(canvas) {
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;

  // Downsample for faster processing
  const scale = Math.min(1, 640 / Math.max(width, height));
  const smallW = Math.round(width * scale);
  const smallH = Math.round(height * scale);

  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = smallW;
  smallCanvas.height = smallH;
  smallCanvas.getContext('2d').drawImage(canvas, 0, 0, smallW, smallH);

  const imageData = smallCanvas.getContext('2d').getImageData(0, 0, smallW, smallH);
  const edges = detectEdges(imageData);

  // Find largest rectangular contour
  const corners = findDocumentContour(edges, smallW, smallH);

  if (!corners) return null;

  // Scale back to original size
  return {
    tl: { x: corners.tl.x / scale, y: corners.tl.y / scale },
    tr: { x: corners.tr.x / scale, y: corners.tr.y / scale },
    br: { x: corners.br.x / scale, y: corners.br.y / scale },
    bl: { x: corners.bl.x / scale, y: corners.bl.y / scale }
  };
}

/**
 * Simple Canny-like edge detection
 * @param {ImageData} imageData - Image data
 * @returns {Uint8Array} Edge map
 */
function detectEdges(imageData) {
  const { data, width, height } = imageData;
  const gray = new Uint8Array(width * height);
  const edges = new Uint8Array(width * height);

  // Convert to grayscale
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    gray[j] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }

  // Sobel operator
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;

      const gx =
        -gray[idx - width - 1] + gray[idx - width + 1]
        - 2 * gray[idx - 1] + 2 * gray[idx + 1]
        - gray[idx + width - 1] + gray[idx + width + 1];

      const gy =
        -gray[idx - width - 1] - 2 * gray[idx - width] - gray[idx - width + 1]
        + gray[idx + width - 1] + 2 * gray[idx + width] + gray[idx + width + 1];

      const magnitude = Math.sqrt(gx * gx + gy * gy);
      edges[idx] = magnitude > 50 ? 255 : 0;
    }
  }

  return edges;
}

/**
 * Find document contour from edge map
 * @param {Uint8Array} edges - Edge map
 * @param {number} width - Image width
 * @param {number} height - Image height
 * @returns {Object|null} Corners
 */
function findDocumentContour(edges, width, height) {
  // Simplified: find corners by looking for extreme points
  // In production, use proper contour detection (e.g., OpenCV.js)

  const points = [];
  for (let y = 0; y < height; y += 4) {
    for (let x = 0; x < width; x += 4) {
      if (edges[y * width + x] > 0) {
        points.push({ x, y });
      }
    }
  }

  if (points.length < 100) return null;

  // Find bounding box of edge points
  let minX = width, minY = height, maxX = 0, maxY = 0;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }

  // Check if it's a reasonable document size (at least 30% of image)
  const docWidth = maxX - minX;
  const docHeight = maxY - minY;
  if (docWidth < width * 0.3 || docHeight < height * 0.3) return null;

  // Approximate corners
  return {
    tl: { x: minX, y: minY },
    tr: { x: maxX, y: minY },
    br: { x: maxX, y: maxY },
    bl: { x: minX, y: maxY }
  };
}

/**
 * Enhance image for OCR: grayscale, contrast, sharpen, binarize
 * @param {HTMLCanvasElement} canvas - Source canvas
 * @param {Object} options - Enhancement options
 * @returns {HTMLCanvasElement} Enhanced canvas
 */
export function enhanceForOCR(canvas, options = {}) {
  const {
    contrast = 1.5,
    sharpen = true,
    binarize = true,
    targetWidth = 2400
  } = options;

  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;

  // Resize if too small (OCR works better with more pixels)
  let workingCanvas = canvas;
  if (width < targetWidth) {
    const scale = targetWidth / width;
    workingCanvas = document.createElement('canvas');
    workingCanvas.width = targetWidth;
    workingCanvas.height = height * scale;
    workingCanvas.getContext('2d').drawImage(canvas, 0, 0, workingCanvas.width, workingCanvas.height);
  }

  const wctx = workingCanvas.getContext('2d');
  let imageData = wctx.getImageData(0, 0, workingCanvas.width, workingCanvas.height);
  const data = imageData.data;

  // 1. Grayscale + Contrast (autocontrast)
  const histogram = new Array(256).fill(0);
  for (let i = 0; i < data.length; i += 4) {
    const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    data[i] = data[i + 1] = data[i + 2] = gray;
    histogram[gray]++;
  }

  // Auto-contrast: find 1st and 99th percentiles
  let total = 0;
  let low = 0, high = 255;
  const targetLow = data.length / 4 * 0.01;
  const targetHigh = data.length / 4 * 0.99;

  for (let i = 0; i < 256; i++) {
    total += histogram[i];
    if (total > targetLow && low === 0) low = i;
    if (total > targetHigh) { high = i; break; }
  }

  // Apply contrast stretch
  const range = high - low;
  if (range > 0) {
    for (let i = 0; i < data.length; i += 4) {
      let val = (data[i] - low) * 255 / range;
      val = Math.max(0, Math.min(255, val));
      data[i] = data[i + 1] = data[i + 2] = val;
    }
  }

  // 2. Sharpen (unsharp mask approximation)
  if (sharpen) {
    const sharpened = new Uint8ClampedArray(data);
    const w = workingCanvas.width;
    const h = workingCanvas.height;

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = (y * w + x) * 4;
        const center = data[idx];
        const neighbors = (
          data[(y - 1) * w * 4 + (x - 1) * 4] +
          data[(y - 1) * w * 4 + x * 4] +
          data[(y - 1) * w * 4 + (x + 1) * 4] +
          data[y * w * 4 + (x - 1) * 4] +
          data[y * w * 4 + (x + 1) * 4] +
          data[(y + 1) * w * 4 + (x - 1) * 4] +
          data[(y + 1) * w * 4 + x * 4] +
          data[(y + 1) * w * 4 + (x + 1) * 4]
        ) / 8;

        const diff = center - neighbors;
        const enhanced = center + diff * 0.5;
        sharpened[idx] = sharpened[idx + 1] = sharpened[idx + 2] = Math.max(0, Math.min(255, enhanced));
      }
    }
    data.set(sharpened);
  }

  // 3. Binarize (Otsu threshold)
  if (binarize) {
    // Recalculate histogram
    histogram.fill(0);
    for (let i = 0; i < data.length; i += 4) {
      histogram[data[i]]++;
    }

    const threshold = otsuThreshold(histogram);
    for (let i = 0; i < data.length; i += 4) {
      const val = data[i] > threshold ? 255 : 0;
      data[i] = data[i + 1] = data[i + 2] = val;
    }
  }

  wctx.putImageData(imageData, 0, 0);
  return workingCanvas;
}

/**
 * Otsu threshold calculation
 * @param {number[]} histogram - 256-bin histogram
 * @returns {number} Threshold value
 */
function otsuThreshold(histogram) {
  const total = histogram.reduce((a, b) => a + b, 0);
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * histogram[i];

  let sumB = 0, wB = 0, maxVar = 0, threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += histogram[t];
    if (wB === 0) continue;

    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * histogram[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;

    const varBetween = wB * wF * (mB - mF) ** 2;
    if (varBetween > maxVar) {
      maxVar = varBetween;
      threshold = t;
    }
  }

  return threshold;
}

/**
 * Crop image to region of interest
 * @param {HTMLCanvasElement} canvas - Source canvas
 * @param {Object} rect - {x, y, width, height} in canvas coordinates
 * @returns {HTMLCanvasElement} Cropped canvas
 */
export function cropToRegion(canvas, rect) {
  const { x, y, width, height } = rect;
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  out.getContext('2d').drawImage(canvas, x, y, width, height, 0, 0, width, height);
  return out;
}

/**
 * Convert canvas to blob
 * @param {HTMLCanvasElement} canvas - Source canvas
 * @param {string} type - MIME type
 * @param {number} quality - Quality (0-1)
 * @returns {Promise<Blob>} Image blob
 */
export function canvasToBlob(canvas, type = 'image/jpeg', quality = 0.9) {
  return new Promise(resolve => canvas.toBlob(resolve, type, quality));
}

/**
 * Load image from blob to canvas
 * @param {Blob} blob - Image blob
 * @returns {Promise<HTMLCanvasElement>} Canvas with image
 */
export async function blobToCanvas(blob) {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas;
}