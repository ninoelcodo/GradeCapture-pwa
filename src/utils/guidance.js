// Guidance Overlay & Quality Scoring for GradeCapture

// Grid configuration
const GRID_CONFIG = {
  // Marks column: 25% width, centered horizontally
  columnWidthRatio: 0.25,
  // Vertical margins (top/bottom) as ratio of height
  verticalMarginRatio: 0.1,
  // Corner radius for rounded rect
  cornerRadius: 12,
  // Colors
  guideColor: '#22c55e', // Green
  guideColorDim: '#16a34a',
  outsideColor: 'rgba(15, 23, 42, 0.75)', // Dark overlay
  textColor: '#f1f5f9'
};

/**
 * Draw the guidance overlay on canvas
 * @param {CanvasRenderingContext2D} ctx - Canvas context
 * @param {number} width - Canvas width
 * @param {number} height - Canvas height
 */
export function drawGuidanceOverlay(ctx, width, height) {
  ctx.clearRect(0, 0, width, height);

  // Calculate column rectangle
  const colWidth = width * GRID_CONFIG.columnWidthRatio;
  const colX = (width - colWidth) / 2;
  const marginY = height * GRID_CONFIG.verticalMarginRatio;
  const colY = marginY;
  const colHeight = height - 2 * marginY;

  // Draw dimmed outside areas
  ctx.fillStyle = GRID_CONFIG.outsideColor;

  // Top
  ctx.fillRect(0, 0, width, colY);
  // Bottom
  ctx.fillRect(0, colY + colHeight, width, height - colY - colHeight);
  // Left
  ctx.fillRect(0, colY, colX, colHeight);
  // Right
  ctx.fillRect(colX + colWidth, colY, width - colX - colWidth, colHeight);

  // Draw column frame
  const radius = GRID_CONFIG.cornerRadius;
  ctx.strokeStyle = GRID_CONFIG.guideColor;
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 5]);

  drawRoundedRect(ctx, colX, colY, colWidth, colHeight, radius);
  ctx.stroke();

  // Draw corner indicators
  ctx.setLineDash([]);
  ctx.strokeStyle = GRID_CONFIG.guideColor;
  ctx.lineWidth = 4;
  const cornerLen = 24;

  // Top-left
  drawCorner(ctx, colX, colY, cornerLen, 'top-left');
  // Top-right
  drawCorner(ctx, colX + colWidth, colY, cornerLen, 'top-right');
  // Bottom-left
  drawCorner(ctx, colX, colY + colHeight, cornerLen, 'bottom-left');
  // Bottom-right
  drawCorner(ctx, colX + colWidth, colY + colHeight, cornerLen, 'bottom-right');

  // Draw instruction text
  ctx.fillStyle = GRID_CONFIG.textColor;
  ctx.font = '600 14px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ضع عمود العلامات هنا', width / 2, colY - 12);

  // Draw animated arrow if needed
  // Could add pulsing animation here
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCorner(ctx, x, y, len, position) {
  ctx.beginPath();
  switch (position) {
    case 'top-left':
      ctx.moveTo(x, y + len);
      ctx.lineTo(x, y);
      ctx.lineTo(x + len, y);
      break;
    case 'top-right':
      ctx.moveTo(x - len, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + len);
      break;
    case 'bottom-left':
      ctx.moveTo(x, y - len);
      ctx.lineTo(x, y);
      ctx.lineTo(x + len, y);
      break;
    case 'bottom-right':
      ctx.moveTo(x - len, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y - len);
      break;
  }
  ctx.stroke();
}

/**
 * Calculate image quality score from canvas
 * @param {HTMLCanvasElement} canvas - Source canvas
 * @returns {Object} Quality metrics
 */
export function calculateQuality(canvas) {
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;

  // Downsample for faster processing (max 320px)
  const scale = Math.min(1, 320 / Math.max(width, height));
  const sampleWidth = Math.round(width * scale);
  const sampleHeight = Math.round(height * scale);

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = sampleWidth;
  sampleCanvas.height = sampleHeight;
  sampleCanvas.getContext('2d').drawImage(canvas, 0, 0, sampleWidth, sampleHeight);

  const imageData = sampleCanvas.getContext('2d').getImageData(0, 0, sampleWidth, sampleHeight);
  const data = imageData.data;

  // Calculate metrics
  const sharpness = calculateSharpness(data, sampleWidth, sampleHeight);
  const brightness = calculateBrightness(data);
  const contrast = calculateContrast(data);
  const glare = calculateGlare(data, sampleWidth, sampleHeight);

  // Weighted composite score
  const weights = { sharpness: 0.35, brightness: 0.2, contrast: 0.25, glare: 0.2 };
  const score = Math.round(
    sharpness * weights.sharpness +
    brightness * weights.brightness +
    contrast * weights.contrast +
    (100 - glare) * weights.glare
  );

  return {
    score: Math.max(0, Math.min(100, score)),
    sharpness: Math.round(sharpness),
    brightness: Math.round(brightness),
    contrast: Math.round(contrast),
    glare: Math.round(glare),
    timestamp: Date.now()
  };
}

function calculateSharpness(data, width, height) {
  // Laplacian variance for blur detection
  let sum = 0;
  let sumSq = 0;
  const kernel = [0, -1, 0, -1, 4, -1, 0, -1, 0];

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      let val = 0;
      // Convert to grayscale
      const gray = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;

      // Apply Laplacian kernel
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const nIdx = ((y + ky) * width + (x + kx)) * 4;
          const nGray = (data[nIdx] + data[nIdx + 1] + data[nIdx + 2]) / 3;
          val += nGray * kernel[(ky + 1) * 3 + (kx + 1)];
        }
      }
      sum += val;
      sumSq += val * val;
    }
  }

  const count = (width - 2) * (height - 2);
  const mean = sum / count;
  const variance = sumSq / count - mean * mean;

  // Normalize: variance > 1000 = sharp, < 100 = blurry
  return Math.min(100, Math.max(0, (variance / 1000) * 100));
}

function calculateBrightness(data) {
  let sum = 0;
  const count = data.length / 4;

  for (let i = 0; i < data.length; i += 4) {
    // Perceived brightness (luminance)
    sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }

  const avg = sum / count;
  // Optimal range: 120-180
  if (avg >= 120 && avg <= 180) return 100;
  if (avg < 120) return Math.max(0, (avg / 120) * 100);
  return Math.max(0, 100 - ((avg - 180) / 75) * 100);
}

function calculateContrast(data) {
  let sum = 0;
  let sumSq = 0;
  const count = data.length / 4;

  for (let i = 0; i < data.length; i += 4) {
    const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    sum += gray;
    sumSq += gray * gray;
  }

  const mean = sum / count;
  const variance = sumSq / count - mean * mean;
  const rmsContrast = Math.sqrt(variance);

  // Good contrast > 40
  return Math.min(100, (rmsContrast / 60) * 100);
}

function calculateGlare(data, width, height) {
  // Detect specular highlights (very bright pixels)
  let glareCount = 0;
  const totalPixels = width * height;
  const threshold = 240; // Very bright

  for (let i = 0; i < data.length; i += 4) {
    const maxVal = Math.max(data[i], data[i + 1], data[i + 2]);
    if (maxVal > threshold) glareCount++;
  }

  const glareRatio = glareCount / totalPixels;
  // Glare ratio > 5% is problematic
  return Math.min(100, glareRatio * 2000);
}

/**
 * Update quality ring visualization
 * @param {SVGCircleElement} progressCircle - SVG circle element for progress
 * @param {HTMLElement} labelElement - Label element
 * @param {Object} quality - Quality object from calculateQuality
 */
export function updateQualityRing(progressCircle, labelElement, quality) {
  const circumference = 2 * Math.PI * 22; // r=22
  const offset = circumference - (quality.score / 100) * circumference;
  progressCircle.style.strokeDashoffset = offset;

  // Color based on score
  if (quality.score >= 75) {
    progressCircle.style.stroke = '#22c55e';
  } else if (quality.score >= 50) {
    progressCircle.style.stroke = '#eab308';
  } else {
    progressCircle.style.stroke = '#ef4444';
  }

  labelElement.textContent = `جودة: ${quality.score}%`;
  labelElement.style.color =
    quality.score >= 75 ? '#6ee7b7' :
    quality.score >= 50 ? '#fde047' : '#fca5a5';
}