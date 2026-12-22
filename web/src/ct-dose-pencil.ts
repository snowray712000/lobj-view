// Pencil beam kernel 與通量圖的捲積（不碰 DOM / GPU）。
//
// Kernel：Nyholm, Olofsson, Ahnesjö, Karlsson, Radiother Oncol 78 (2006) 347：
//   k(r, z) = A·e^(−a r)/r + B·e^(−b r)/r（r、z 為公分），A、a、B、b 只由射束品質 TPR20/10 決定。
// 係數抄自 MIT 授權的 github.com/ringholz-j/equivalent-square-calculator（equivalent_square_lib.py）。
// 2011 年的勘誤沒有另外核對；以「算出來的 TPR20/10 要等於輸入值」檢查（見 tpr2010()）。

export const PENCIL = {
  /** 射束品質（6 MV FF 的概略值，不是用 RTDOSE 擬合的） */
  tpr: 0.667,
  /** 射源大小造成的半影：高斯 σ（等中心平面，mm） */
  sourceSigma: 2,
  /** 通量圖像素（mm）與 FFT 邊長 */
  pixel: 2.5,
  n: 256,
  /** 預先捲積的深度（cm），中間線性內插 */
  depths: [0.2, 0.7, 1.5, 4, 8, 14, 22, 32],
  /** 密度縮放版：kernel 橫向放大的倍數（相當於密度 1、0.5、0.25） */
  stretch: [1, 2, 4],
  /** 中心軸表格的深度間距（cm）與筆數 */
  tableStep: 0.25,
  tableSize: 161,
};

const poly = (c: number[], t: number) => c.reduceRight((sum, x) => sum * t + x, 0);

/** 係數依 t 的次方排列（t^0 … t^5） */
const C = {
  A1: [0.0128018, -0.0577391, 0.1790839, -0.2467955, 0.1328192, -0.0194684],
  A2: [16.7815028, -279.4672663, 839.0016549, -978.4915013, 470.5317337, -69.2485573],
  A3: [-0.0889669, -0.2587584, 0.7069203, -0.3654033, 0.002976, -0.0003786],
  A4: [0.0017089, -0.016915, 0.051465, -0.063953, 0.032449, -0.0049121],
  A5: [0.1431447, -0.2134626, 0.5825546, -0.2969273, -0.0011436, 0.0002219],
  B1: [-42.7607523, 264.342472, -633.4540368, 731.5311577, -402.5280374, 82.4936551],
  B2: [0.2428359, -2.5029336, 7.6128101, -9.5273454, 4.824984, -0.7097852],
  B3: [-0.091042, -0.2621605, 0.7157244, -0.3664126, 0.000093, -0.0000232],
  B4: [0.0017284, -0.0172146, 0.0522109, -0.0643946, 0.0322177, -0.0047015],
  B5: [-30.4609625, 354.2866078, -1073.2952368, 1315.2670101, -656.3702845, 96.5983711],
  a1: [-0.0065985, 0.0242136, -0.0647001, 0.0265272, 0.0072169, -0.0020479],
  a2: [-26.3337419, 435.6865552, -1359.8342546, 1724.6602381, -972.7565415, 200.3468023],
  b1: [-80.7027159, 668.1710175, -2173.2445309, 3494.239349, -2784.4670834, 881.227651],
  b2: [3.4685991, -41.2468479, 124.9729952, -153.2610078, 76.5242757, -11.2624113],
  b3: [-39.6550497, 277.7202038, -777.0749505, 1081.5724508, -747.1056558, 204.5432666],
  b4: [0.6514859, -4.7179961, 13.6742202, -19.7521659, 14.1873606, -4.0478845],
  b5: [0.4695047, -3.6644336, 10.0039321, -5.1195905, -0.0007387, 0.000236],
};

/** 深度 z（cm）的 kernel 參數。回傳的 A、B 已除以 a、b，即 ∫0^R k·r dr = A(1−e^(−aR)) + B(1−e^(−bR)) */
export function kernel(z: number, t = PENCIL.tpr): { A: number; a: number; B: number; b: number } {
  const c = (k: keyof typeof C) => poly(C[k], t);
  const depth = (s: 'A' | 'B') => c(`${s}1`) * (1 - Math.exp(c(`${s}2`) * Math.hypot(z, c(`${s}5`)))) * Math.exp(c(`${s}3`) * z + c(`${s}4`) * z * z);
  const a = c('a2') + c('a1') * z;
  const b = c('b1') * (1 - Math.exp(c('b2') * Math.hypot(z, c('b5')))) * Math.exp(c('b3') * z + c('b4') * z * z);
  return { A: depth('A'), a, B: depth('B'), b };
}

/** kernel 在 [0,x]×[0,y]（cm）矩形上的積分；x、y 可為負（奇函數） */
export function corner(k: ReturnType<typeof kernel>, x: number, y: number): number {
  const sign = Math.sign(x) * Math.sign(y);
  if (!sign) return 0;
  const [p, q] = [Math.abs(x), Math.abs(y)];
  const radial = (R: number) => k.A * (1 - Math.exp(-k.a * R)) + k.B * (1 - Math.exp(-k.b * R));
  // 分成兩個直角三角形，各自沿角度做中點積分
  const triangle = (side: number, other: number) => {
    const max = Math.atan2(other, side);
    const steps = 16;
    let sum = 0;
    for (let i = 0; i < steps; i++) sum += radial(side / Math.cos(((i + 0.5) / steps) * max));
    return (sum * max) / steps;
  };
  return sign * (triangle(p, q) + triangle(q, p));
}

/** 邊長 side（cm）正方照野中心軸的值 */
export const square = (z: number, side: number, t = PENCIL.tpr) => 4 * corner(kernel(z, t), side / 2, side / 2);

/** 由 kernel 算回來的 TPR20/10（檢查係數用） */
export const tpr2010 = (t: number) => square(20, 10, t) / square(10, 10, t);

/** 原地 radix-2 FFT（長度為 2 的次方）；sign = -1 正轉、+1 反轉（不除 n） */
function fft(re: Float64Array, im: Float64Array, offset: number, stride: number, n: number, sign: number): void {
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const a = offset + i * stride;
      const b = offset + j * stride;
      let t = re[a];
      re[a] = re[b];
      re[b] = t;
      t = im[a];
      im[a] = im[b];
      im[b] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const step = (sign * 2 * Math.PI) / len;
    const wr = Math.cos(step);
    const wi = Math.sin(step);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = offset + (i + k) * stride;
        const b = a + (len / 2) * stride;
        const r = re[b] * cr - im[b] * ci;
        const s = re[b] * ci + im[b] * cr;
        re[b] = re[a] - r;
        im[b] = im[a] - s;
        re[a] += r;
        im[a] += s;
        const next = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = next;
      }
    }
  }
}

function fft2(re: Float64Array, im: Float64Array, n: number, sign: number): void {
  for (let row = 0; row < n; row++) fft(re, im, row * n, 1, n, sign);
  for (let col = 0; col < n; col++) fft(re, im, col, n, n, sign);
}

/** 每個深度的 kernel 頻譜（已乘上射源模糊）與 10×10 cm 的參考值 */
export interface Spectra {
  /** 實偶函數的 FFT 是實數 */
  k: Float64Array[];
  /** 中心軸深度曲線（10×10 cm，相對 1.5 cm 深） */
  table: Float32Array;
}

export function spectra(stretch: number[] = [1]): Spectra {
  const { n, pixel, depths, sourceSigma, tableStep, tableSize } = PENCIL;
  const h = pixel / 10; // cm
  // O'Connor 定理的近似：密度 ρ 的地方，kernel 橫向放大 1/ρ 倍（總積分不變）
  const k = stretch.flatMap((s) => depths.map((z) => {
    const p = kernel(z);
    const half = n / 2;
    // 像素邊界上的角積分，相減得到每個像素的積分（1/r 的奇異點也沒問題）
    const edge = new Float64Array((half + 2) * (half + 2));
    for (let j = 0; j <= half + 1; j++) for (let i = 0; i <= j; i++) edge[j * (half + 2) + i] = edge[i * (half + 2) + j] = corner(p, ((i - 0.5) * h) / s, ((j - 0.5) * h) / s);
    const re = new Float64Array(n * n);
    const im = new Float64Array(n * n);
    const ref = 4 * corner(p, 5, 5);
    for (let j = 0; j < n; j++) {
      const y = Math.min(j, n - j);
      for (let i = 0; i < n; i++) {
        const x = Math.min(i, n - i);
        const at = y * (half + 2) + x;
        re[j * n + i] = (edge[at + half + 3] - edge[at + half + 2] - edge[at + 1] + edge[at]) / ref;
      }
    }
    fft2(re, im, n, -1);
    const blur = (2 * Math.PI * sourceSigma) / (n * pixel);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = Math.min(i, n - i);
        const y = Math.min(j, n - j);
        re[j * n + i] *= Math.exp(-0.5 * blur * blur * (x * x + y * y)) / (n * n);
      }
    }
    return re;
  }));
  const top = square(1.5, 10);
  const table = Float32Array.from({ length: tableSize }, (_, i) => square(i * tableStep, 10) / top);
  return { k, table };
}

/**
 * 把一段的通量圖和各深度的 kernel 捲積。`fluence` 是 n×n（中心在影像中心）；
 * 結果寫進 `out`：每個深度一張中央 size×size 的圖，值 = 相對同深度 10×10 cm 中心軸。
 */
export function convolve(spec: Spectra, fluence: Float32Array, size: number, out: Float32Array): void {
  const { n } = PENCIL;
  const re = Float64Array.from(fluence);
  const im = new Float64Array(n * n);
  fft2(re, im, n, -1);
  const tr = new Float64Array(n * n);
  const ti = new Float64Array(n * n);
  const skip = (n - size) / 2;
  // 兩個深度合成一次反轉：實部是第一個、虛部是第二個
  for (let d = 0; d < spec.k.length; d += 2) {
    const [a, b] = [spec.k[d], spec.k[d + 1]];
    for (let i = 0; i < n * n; i++) {
      const kb = b ? b[i] : 0;
      tr[i] = re[i] * a[i] - im[i] * kb;
      ti[i] = im[i] * a[i] + re[i] * kb;
    }
    fft2(tr, ti, n, 1);
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const from = (j + skip) * n + i + skip;
        out[d * size * size + j * size + i] = tr[from];
        if (b) out[(d + 1) * size * size + j * size + i] = ti[from];
      }
    }
  }
}
