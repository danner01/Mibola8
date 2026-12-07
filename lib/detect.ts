export interface BallColorType {
  key: string;
  label: string;
  hex: string;
  test: (h: number, s: number, v: number) => boolean;
}

/**
 * Clasificación HSV aproximada de las bolas de pool. Es heurística: funciona
 * mejor con buena luz y sin movimiento. El asistente de tiros (puntos tocados
 * a mano) es la vía precisa.
 */
export const BALL_COLOR_TYPES: BallColorType[] = [
  { key: 'white', label: 'Blanca', hex: '#f8fafc', test: (_h, s, v) => v > 0.72 && s < 0.22 },
  { key: 'black', label: 'Negra', hex: '#3a3a3a', test: (_h, _s, v) => v < 0.2 },
  {
    key: 'yellow',
    label: 'Amarilla',
    hex: '#f5c451',
    test: (h, s, v) => h >= 38 && h < 70 && s > 0.45 && v > 0.35,
  },
  {
    key: 'orange',
    label: 'Naranja',
    hex: '#ff8a3c',
    test: (h, s, v) => h >= 10 && h < 38 && s > 0.55 && v > 0.45,
  },
  {
    key: 'red',
    label: 'Roja',
    hex: '#ef4444',
    test: (h, s, v) => (h < 10 || h >= 344) && s > 0.5 && v > 0.35,
  },
  {
    key: 'green',
    label: 'Verde',
    hex: '#22c55e',
    test: (h, s, v) => h >= 80 && h < 165 && s > 0.35 && v > 0.22,
  },
  {
    key: 'blue',
    label: 'Azul',
    hex: '#3b82f6',
    test: (h, s, v) => h >= 185 && h < 258 && s > 0.38 && v > 0.25,
  },
  {
    key: 'purple',
    label: 'Morada',
    hex: '#a855f7',
    test: (h, s, v) => h >= 258 && h < 344 && s > 0.32 && v > 0.24,
  },
];

export interface DetectedBall {
  x: number;
  y: number;
  r: number;
  colorKey: string;
  label: string;
  hex: string;
}

export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const v = max;
  const s = max === 0 ? 0 : d / max;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, s, v];
}

interface DetectOptions {
  minAreaRatio?: number;
  maxAreaRatio?: number;
  maxBalls?: number;
}

export function detectBalls(image: ImageData, options: DetectOptions = {}): DetectedBall[] {
  const { width, height, data } = image;
  const total = width * height;
  if (!total) return [];

  const minArea = Math.max(24, Math.floor(total * (options.minAreaRatio ?? 0.00045)));
  const maxArea = Math.floor(total * (options.maxAreaRatio ?? 0.025));
  const maxBalls = options.maxBalls ?? 16;

  const labels = new Uint8Array(total);
  for (let i = 0, p = 0; i < total; i += 1, p += 4) {
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const [h, s, v] = rgbToHsv(r, g, b);
    for (let c = 0; c < BALL_COLOR_TYPES.length; c += 1) {
      if (BALL_COLOR_TYPES[c].test(h, s, v)) {
        labels[i] = c + 1;
        break;
      }
    }
  }

  const visited = new Uint8Array(total);
  const stack = new Int32Array(total);
  const found: Array<DetectedBall & { score: number }> = [];

  for (let start = 0; start < total; start += 1) {
    if (!labels[start] || visited[start]) continue;
    const label = labels[start];
    let sp = 0;
    stack[sp++] = start;
    visited[start] = 1;
    let count = 0;
    let sumX = 0;
    let sumY = 0;
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;

    while (sp > 0) {
      const idx = stack[--sp];
      const x = idx % width;
      const y = (idx / width) | 0;
      count += 1;
      sumX += x;
      sumY += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      if (x > 0) {
        const n = idx - 1;
        if (!visited[n] && labels[n] === label) {
          visited[n] = 1;
          stack[sp++] = n;
        }
      }
      if (x < width - 1) {
        const n = idx + 1;
        if (!visited[n] && labels[n] === label) {
          visited[n] = 1;
          stack[sp++] = n;
        }
      }
      if (y > 0) {
        const n = idx - width;
        if (!visited[n] && labels[n] === label) {
          visited[n] = 1;
          stack[sp++] = n;
        }
      }
      if (y < height - 1) {
        const n = idx + width;
        if (!visited[n] && labels[n] === label) {
          visited[n] = 1;
          stack[sp++] = n;
        }
      }
    }

    if (count < minArea || count > maxArea) continue;
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    if (bw < 5 || bh < 5) continue;
    const aspect = Math.max(bw, bh) / Math.min(bw, bh);
    if (aspect > 2.1) continue;
    const fill = count / (bw * bh);
    if (fill < 0.45) continue;

    const type = BALL_COLOR_TYPES[label - 1];
    const r = Math.sqrt(count / Math.PI);
    found.push({
      x: sumX / count,
      y: sumY / count,
      r,
      colorKey: type.key,
      label: type.label,
      hex: type.hex,
      score: (count * fill) / aspect,
    });
  }

  found.sort((a, b) => b.score - a.score);

  const result: DetectedBall[] = [];
  for (const ball of found) {
    const overlaps = result.some(
      (other) =>
        Math.hypot(other.x - ball.x, other.y - ball.y) < Math.max(other.r, ball.r) * 0.7,
    );
    if (overlaps) continue;
    const { score: _score, ...clean } = ball;
    result.push(clean);
    if (result.length >= maxBalls) break;
  }

  return result;
}

export function ballTypeByKey(key: string): BallColorType | undefined {
  return BALL_COLOR_TYPES.find((c) => c.key === key);
}
