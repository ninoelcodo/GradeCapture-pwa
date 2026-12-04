// OCR Service using Tesseract.js for GradeCapture PWA

let worker = null;
let isInitializing = false;
let initPromise = null;

/**
 * Initialize Tesseract worker
 * @returns {Promise<Tesseract.Worker>} Worker instance
 */
export async function initOCR() {
  if (worker) return worker;
  if (initPromise) return initPromise;

  isInitializing = true;
  initPromise = (async () => {
    try {
      // Dynamic import to avoid blocking main thread
      const { createWorker } = await import('tesseract.js');

      // Create worker with Arabic + English
      worker = await createWorker('ara+eng', 1, {
        logger: m => {
          if (m.status === 'recognizing text') {
            // Could emit progress event
            window.dispatchEvent(new CustomEvent('ocr-progress', {
              detail: { progress: Math.round(m.progress * 100) }
            }));
          }
        },
        errorHandler: err => {
          console.error('[OCR] Worker error:', err);
        }
      });

      // Configure for digit recognition
      await worker.setParameters({
        tessedit_char_whitelist: '0123456789.,/٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹أإآابتثجحخدذرزسشصضطظعغفقكلمنهوي ',
        tessedit_pageseg_mode: '6', // PSM_SINGLE_BLOCK
        preserve_interword_spaces: '1'
      });

      console.log('[OCR] Initialized successfully');
      isInitializing = false;
      return worker;
    } catch (error) {
      isInitializing = false;
      initPromise = null;
      console.error('[OCR] Initialization failed:', error);
      throw error;
    }
  })();

  return initPromise;
}

/**
 * Recognize text from image blob
 * @param {Blob} imageBlob - Image blob
 * @param {Object} options - Recognition options
 * @returns {Promise<Object>} OCR result
 */
export async function recognizeImage(imageBlob, options = {}) {
  const w = await initOCR();

  try {
    const { data: { text, confidence, blocks, lines, words } } = await w.recognize(imageBlob);

    // Process results
    const result = processOCRResult(text, confidence, blocks, lines, words);
    return result;
  } catch (error) {
    console.error('[OCR] Recognition failed:', error);
    throw new Error('فشل التعرف على النص: ' + error.message);
  }
}

/**
 * Recognize from canvas
 * @param {HTMLCanvasElement} canvas - Canvas element
 * @returns {Promise<Object>} OCR result
 */
export async function recognizeCanvas(canvas) {
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
  return recognizeImage(blob);
}

/**
 * Process raw OCR result into structured data
 * @param {string} text - Raw text
 * @param {number} confidence - Overall confidence
 * @param {Array} blocks - Tesseract blocks
 * @param {Array} lines - Tesseract lines
 * @param {Array} words - Tesseract words
 * @returns {Object} Structured result
 */
function processOCRResult(text, confidence, blocks, lines, words) {
  // Normalize digits (Arabic-Indic, Persian -> ASCII)
  const normalizedText = normalizeDigits(text);

  // Extract marks from lines
  const marks = extractMarksFromLines(lines);

  // Count numeric columns
  const numericColumns = countNumericColumns(words);

  return {
    text: normalizedText,
    rawText: text,
    confidence: confidence / 100,
    marks,
    numericColumns,
    blocks: blocks?.length || 0,
    lines: lines?.length || 0,
    words: words?.length || 0,
    engine: 'tesseract.js',
    timestamp: Date.now()
  };
}

/**
 * Extract marks from OCR lines
 * @param {Array} lines - Tesseract lines
 * @returns {Array} Array of mark objects
 */
function extractMarksFromLines(lines) {
  if (!lines || !lines.length) return [];

  const marks = [];
  const numRegex = /(\d{1,3}(?:[.,]\d{1,2})?|\d{1,3}\s*\/\s*\d{1,3})/g;
  const headerWords = ['الاسم', 'العلامة', 'الدرجة', 'المجموع', 'الرقم', 'التلميذ', 'المادة', 'name', 'grade', 'mark', 'score', 'total', 'id'];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineText = line.text || '';
    const lineConfidence = line.confidence || 0;

    // Skip header lines
    const isHeader = headerWords.some(word =>
      lineText.toLowerCase().includes(word.toLowerCase())
    );
    if (isHeader && i < 3) continue; // Only skip early headers

    // Find numbers in line
    const matches = [...lineText.matchAll(numRegex)];
    if (matches.length === 0) continue;

    // Take the rightmost number as the mark
    const lastMatch = matches[matches.length - 1];
    const markValue = parseMarkValue(lastMatch[1]);

    if (markValue !== null) {
      // Extract name (text before the number)
      const namePart = lineText.substring(0, lastMatch.index).trim();
      const name = cleanName(namePart);

      marks.push({
        value: markValue,
        name: name || null,
        raw: lastMatch[1],
        confidence: lineConfidence / 100,
        row: marks.length,
        needsFix: lineConfidence < 50
      });
    }
  }

  return marks;
}

/**
 * Parse mark value from string (handles fractions, decimals)
 * @param {string} str - Mark string
 * @returns {number|null} Parsed value
 */
function parseMarkValue(str) {
  const cleaned = str.replace(/[،]/g, '.').replace(/\s/g, '');

  // Fraction: "15/20" -> 7.5
  if (cleaned.includes('/')) {
    const [num, den] = cleaned.split('/').map(parseFloat);
    if (!isNaN(num) && !isNaN(den) && den !== 0) {
      return Math.round((num / den) * 20 * 4) / 4; // Round to 0.25
    }
  }

  // Decimal or integer
  const val = parseFloat(cleaned);
  if (!isNaN(val) && val >= 0 && val <= 100) {
    return Math.round(val * 4) / 4; // Round to 0.25
  }

  return null;
}

/**
 * Clean extracted name
 * @param {string} name - Raw name
 * @returns {string} Cleaned name
 */
function cleanName(name) {
  return name
    .replace(/^[\s\-–—:|،.]+|[\s\-–—:|،.]+$/g, '')
    .replace(/\s+/g, ' ')
    .substring(0, 50);
}

/**
 * Count distinct numeric columns from word positions
 * @param {Array} words - Tesseract words
 * @returns {number} Number of numeric columns
 */
function countNumericColumns(words) {
  if (!words || !words.length) return 0;

  const numCenters = [];
  const numRegex = /^\d{1,3}(?:[.,]\d{1,2})?$/;

  for (const word of words) {
    if (numRegex.test(word.text?.replace(/[،]/g, '.'))) {
      const bbox = word.bbox || word.boundingBox;
      if (bbox) {
        const centerX = (bbox.x0 + bbox.x1) / 2;
        numCenters.push(centerX);
      }
    }
  }

  if (numCenters.length === 0) return 0;

  // Cluster centers to find columns
  numCenters.sort((a, b) => a - b);
  const columns = [];
  const threshold = 50; // Minimum pixel distance between columns

  for (const center of numCenters) {
    if (columns.length === 0 || center - columns[columns.length - 1] > threshold) {
      columns.push(center);
    }
  }

  return Math.max(1, columns.length);
}

/**
 * Normalize Arabic-Indic and Persian digits to ASCII
 * @param {string} text - Input text
 * @returns {string} Normalized text
 */
function normalizeDigits(text) {
  if (!text) return '';
  return text
    .replace(/[٠١٢٣٤٥٦٧٨٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c))
    .replace(/[۰۱۲۳۴۵۶۷۸۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c))
    .replace(/[،]/g, '.')
    .replace(/[؛]/g, ';');
}

/**
 * Terminate OCR worker
 */
export async function terminateOCR() {
  if (worker) {
    await worker.terminate();
    worker = null;
    initPromise = null;
  }
}

/**
 * Check if OCR is ready
 * @returns {boolean}
 */
export function isOCRReady() {
  return worker !== null && !isInitializing;
}

/**
 * Get OCR status
 * @returns {Object} Status info
 */
export function getOCRStatus() {
  return {
    ready: worker !== null,
    initializing: isInitializing,
    languages: 'ara+eng'
  };
}