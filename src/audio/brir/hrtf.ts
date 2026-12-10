export interface HrtfData {
  sampleRate: number;
  count: number;
  length: number;
  positions: Float32Array;
  ir: Float32Array;
  vectors: Float64Array;
  equalizer: Float32Array;
}
export function parseHrtf(buffer: ArrayBuffer): HrtfData {
  const header = new Uint32Array(buffer, 0, 4),
    [magic, sampleRate, count, length] = header;
  const eqLength = magic === 0x32465248 ? new Uint32Array(buffer, 16, 1)[0] : 0,
    offset = eqLength ? 20 : 16;
  if (
    ![0x31465248, 0x32465248].includes(magic) ||
    count < 1 ||
    count > 10000 ||
    length < 1 ||
    length > 16384 ||
    eqLength > 32768 ||
    buffer.byteLength !==
      offset + count * 3 * 4 + count * 2 * length * 4 + eqLength * 4
  )
    throw Error("Invalid measured HRTF asset");
  const positions = new Float32Array(buffer, offset, count * 3),
    ir = new Float32Array(buffer, offset + count * 12, count * 2 * length),
    vectors = new Float64Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = (positions[i * 3] * Math.PI) / 180,
      e = (positions[i * 3 + 1] * Math.PI) / 180;
    vectors[i * 3] = Math.cos(e) * Math.cos(a);
    vectors[i * 3 + 1] = Math.cos(e) * Math.sin(a);
    vectors[i * 3 + 2] = Math.sin(e);
  }
  if (!ir.every(Number.isFinite)) throw Error("Nonfinite HRIR samples");
  const equalizer = eqLength
    ? new Float32Array(
        buffer,
        offset + count * 12 + count * 2 * length * 4,
        eqLength,
      )
    : new Float32Array([1]);
  if (!equalizer.every(Number.isFinite))
    throw Error("Nonfinite common HRTF reference filter");
  return { sampleRate, count, length, positions, ir, vectors, equalizer };
}
export function nearestHrtf(
  data: HrtfData,
  dx: number,
  dy: number,
  dz: number,
  yaw: number,
) {
  const a = Math.atan2(-dx, -dz) + (yaw * Math.PI) / 180,
    e = Math.atan2(dy, Math.hypot(dx, dz));
  const x = Math.cos(e) * Math.cos(a),
    y = Math.cos(e) * Math.sin(a),
    z = Math.sin(e);
  let best = 0,
    score = -Infinity;
  for (let i = 0; i < data.count; i++) {
    const dot =
      x * data.vectors[i * 3] +
      y * data.vectors[i * 3 + 1] +
      z * data.vectors[i * 3 + 2];
    if (dot > score) {
      score = dot;
      best = i;
    }
  }
  return best;
}
export function hrir(data: HrtfData, index: number, ear: number) {
  return data.ir.subarray(
    (index * 2 + ear) * data.length,
    (index * 2 + ear + 1) * data.length,
  );
}
