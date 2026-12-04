// PWA Icon Generator for GradeCapture
// Run with: node scripts/generate-icons.js
// Requires: npm install sharp

import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const ICON_SIZES = [72, 96, 128, 144, 152, 192, 384, 512];
const SHORTCUT_SIZES = [96];
const OUTPUT_DIR = path.resolve('../public/icons');

// Create a simple GradeCapture logo as SVG
const logoSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#2c7a4d;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#166534;stop-opacity:1" />
    </linearGradient>
    <linearGradient id="iconGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#ffffff;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#dcfce7;stop-opacity:1" />
    </linearGradient>
  </defs>
  <!-- Background -->
  <rect width="512" height="512" rx="96" fill="url(#bgGrad)"/>
  <!-- Camera icon -->
  <g transform="translate(256, 256)">
    <!-- Camera body -->
    <rect x="-80" y="-50" width="160" height="110" rx="16" fill="url(#iconGrad)"/>
    <!-- Lens -->
    <circle cx="0" cy="5" r="38" fill="#0f172a"/>
    <circle cx="0" cy="5" r="28" fill="#1e293b"/>
    <circle cx="0" cy="5" r="18" fill="#0f172a"/>
    <!-- Flash -->
    <rect x="60" y="-45" width="20" height="20" rx="4" fill="#fde047"/>
    <!-- Document with checkmark -->
    <g transform="translate(-80, 70)">
      <rect x="0" y="0" width="70" height="90" rx="6" fill="url(#iconGrad)"/>
      <path d="M 18 45 L 30 57 L 52 25" stroke="#22c55e" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
    <g transform="translate(10, 70)">
      <rect x="0" y="0" width="70" height="90" rx="6" fill="url(#iconGrad)" opacity="0.7"/>
    </g>
    <g transform="translate(-10, 80)">
      <rect x="0" y="0" width="70" height="90" rx="6" fill="url(#iconGrad)" opacity="0.5"/>
    </g>
  </g>
  <!-- Arabic text "مسح العلامات" -->
  <text x="256" y="420" text-anchor="middle" font-family="system-ui, sans-serif" font-size="32" font-weight="bold" fill="white" opacity="0.9">مسح العلامات</text>
</svg>
`;

async function generateIcons() {
  console.log('[Icons] Generating PWA icons...');

  // Ensure output directory exists
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  // Convert SVG to PNG buffer for each size
  const svgBuffer = Buffer.from(logoSvg);

  for (const size of ICON_SIZES) {
    const outputPath = path.join(OUTPUT_DIR, `icon-${size}.png`);
    await sharp(svgBuffer)
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9 })
      .toFile(outputPath);
    console.log(`[Icons] Generated: icon-${size}.png`);
  }

  // Generate shortcut icons
  const shortcutSvg = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#2c7a4d"/>
        <stop offset="100%" stop-color="#166534"/>
      </linearGradient>
    </defs>
    <rect width="96" height="96" rx="20" fill="url(#bg)"/>
    <circle cx="48" cy="38" r="20" fill="white" opacity="0.2"/>
    <circle cx="48" cy="38" r="14" fill="#0f172a"/>
    <circle cx="48" cy="38" r="9" fill="#1e293b"/>
    <circle cx="48" cy="38" r="6" fill="#0f172a"/>
    <rect x="30" y="65" width="36" height="4" rx="2" fill="white" opacity="0.8"/>
    <rect x="30" y="72" width="24" height="4" rx="2" fill="white" opacity="0.6"/>
  </svg>
  `;

  for (const size of SHORTCUT_SIZES) {
    // Capture shortcut
    const captureSvg = shortcutSvg.replace('مسح العلامات', '');
    await sharp(Buffer.from(captureSvg))
      .resize(size, size)
      .png()
      .toFile(path.join(OUTPUT_DIR, `capture-${size}.png`));

    // Review shortcut (different icon)
    const reviewSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#6f42c1"/>
          <stop offset="100%" stop-color="#581c87"/>
        </linearGradient>
      </defs>
      <rect width="96" height="96" rx="20" fill="url(#bg)"/>
      <rect x="18" y="22" width="60" height="52" rx="6" fill="white" opacity="0.15"/>
      <rect x="24" y="28" width="16" height="16" rx="3" fill="#22c55e"/>
      <rect x="24" y="50" width="44" height="6" rx="3" fill="white" opacity="0.6"/>
      <rect x="24" y="60" width="36" height="6" rx="3" fill="white" opacity="0.4"/>
      <rect x="24" y="70" width="28" height="6" rx="3" fill="white" opacity="0.3"/>
    </svg>
    `;
    await sharp(Buffer.from(reviewSvg))
      .resize(size, size)
      .png()
      .toFile(path.join(OUTPUT_DIR, `review-${size}.png`));
  }

  // Generate maskable icon (512x512 with safe zone)
  const maskableSvg = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
    <defs>
      <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" style="stop-color:#2c7a4d;stop-opacity:1" />
        <stop offset="100%" style="stop-color:#166534;stop-opacity:1" />
      </linearGradient>
    </defs>
    <!-- Safe zone: 40% center (204x204) - keep main icon here -->
    <rect width="512" height="512" fill="url(#bgGrad)"/>
    <g transform="translate(256, 220)">
      <rect x="-80" y="-50" width="160" height="110" rx="16" fill="white" opacity="0.15"/>
      <circle cx="0" cy="5" r="38" fill="#0f172a"/>
      <circle cx="0" cy="5" r="28" fill="#1e293b"/>
      <circle cx="0" cy="5" r="18" fill="#0f172a"/>
    </g>
  </svg>
  `;

  await sharp(Buffer.from(maskableSvg))
    .resize(512, 512)
    .png()
    .toFile(path.join(OUTPUT_DIR, 'icon-512.png'));

  // Generate splash screens for iOS
  const splashSizes = [
    { width: 640, height: 1136 },   // iPhone 5/SE
    { width: 750, height: 1334 },   // iPhone 6/7/8
    { width: 828, height: 1792 },   // iPhone XR
    { width: 1125, height: 2436 },  // iPhone X/XS/11 Pro
    { width: 1242, height: 2688 },  // iPhone XS Max/11 Pro Max
    { width: 1536, height: 2048 },  // iPad
    { width: 1668, height: 2224 },  // iPad Pro 11"
    { width: 1668, height: 2388 },  // iPad Pro 12.9"
  ];

  for (const { width, height } of splashSizes) {
    const splashSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#0f172a"/>
          <stop offset="100%" stop-color="#1e293b"/>
        </linearGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#bg)"/>
      <g transform="translate(${width/2}, ${height/2 - 40})">
        <rect x="-80" y="-50" width="160" height="110" rx="16" fill="white" opacity="0.1"/>
        <circle cx="0" cy="5" r="38" fill="#2c7a4d"/>
        <circle cx="0" cy="5" r="28" fill="#166534"/>
        <circle cx="0" cy="5" r="18" fill="#2c7a4d"/>
      </g>
      <text x="${width/2}" y="${height/2 + 100}" text-anchor="middle" font-family="system-ui" font-size="${Math.min(width, height) * 0.05}" font-weight="600" fill="white" opacity="0.8">GradeCapture</text>
      <text x="${width/2}" y="${height/2 + 140}" text-anchor="middle" font-family="system-ui" font-size="${Math.min(width, height) * 0.035}" fill="white" opacity="0.5">مسح العلامات</text>
    </svg>
    `;
    await sharp(Buffer.from(splashSvg))
      .png()
      .toFile(path.join(OUTPUT_DIR, `splash-${width}x${height}.png`));
    console.log(`[Icons] Generated splash: ${width}x${height}`);
  }

  console.log('[Icons] All icons generated successfully!');
}

generateIcons().catch(console.error);