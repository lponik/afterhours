/** Deterministic radix-2 transform, used only during response preparation/diagnostics. */
export function fft(re: Float64Array, im: Float64Array, inverse = false) {
  const n = re.length;
  if (n !== im.length || n < 2 || n & (n - 1))
    throw Error("FFT length must be a power of two");
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = ((inverse ? 2 : -2) * Math.PI) / len,
      wr = Math.cos(a),
      wi = Math.sin(a);
    for (let start = 0; start < n; start += len) {
      let cr = 1,
        ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const x = start + k,
          y = x + len / 2,
          tr = cr * re[y] - ci * im[y],
          ti = cr * im[y] + ci * re[y];
        re[y] = re[x] - tr;
        im[y] = im[x] - ti;
        re[x] += tr;
        im[x] += ti;
        const next = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = next;
      }
    }
  }
  if (inverse)
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
}
export const nextPower = (n: number) => 2 ** Math.ceil(Math.log2(n));
export function spectrum(data: ArrayLike<number>, n: number) {
  const re = new Float64Array(n),
    im = new Float64Array(n);
  for (let i = 0; i < Math.min(n, data.length); i++) re[i] = data[i];
  fft(re, im);
  return { re, im };
}
export function realImpulse(
  re: Float64Array,
  im: Float64Array,
  length: number,
) {
  const n = re.length;
  for (let i = 1; i < n / 2; i++) {
    re[n - i] = re[i];
    im[n - i] = -im[i];
  }
  im[0] = im[n / 2] = 0;
  fft(re, im, true);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = Number.isFinite(re[i]) ? re[i] : 0;
  return out;
}
