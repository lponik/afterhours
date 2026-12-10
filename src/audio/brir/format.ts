import type { Brir } from "./generator";
/** AHIR v1: little-endian float32 planar [LL, LR, RL, RR], unnormalized. */
export function encodeBrir(
  response: Pick<Brir, "sampleRate" | "channels">,
): ArrayBuffer {
  const length = response.channels[0].length,
    buffer = new ArrayBuffer(16 + 4 * length * 4);
  new Uint32Array(buffer, 0, 4).set([
    0x52494841,
    1,
    response.sampleRate,
    length,
  ]);
  const data = new Float32Array(buffer, 16);
  response.channels.forEach((c, i) => data.set(c, i * length));
  return buffer;
}
export function decodeBrir(buffer: ArrayBuffer): {
  sampleRate: number;
  channels: Float32Array[];
} {
  const h = new Uint32Array(buffer, 0, 4);
  if (
    h[0] !== 0x52494841 ||
    h[1] !== 1 ||
    h[2] < 8000 ||
    h[2] > 192000 ||
    h[3] > h[2] * 10 ||
    buffer.byteLength !== 16 + 4 * h[3] * 4
  )
    throw Error("Invalid BRIR format");
  const channels = Array.from(
    { length: 4 },
    (_, i) => new Float32Array(buffer, 16 + i * h[3] * 4, h[3]),
  );
  if (!channels.every((c) => c.every(Number.isFinite)))
    throw Error("Nonfinite BRIR");
  return { sampleRate: h[2], channels };
}
export function nativeBuffer(
  context: BaseAudioContext,
  response: { sampleRate: number; channels: Float32Array[] },
) {
  if (response.sampleRate !== context.sampleRate)
    throw Error("BRIR sample rate does not match context");
  const buffer = context.createBuffer(
    4,
    response.channels[0].length,
    response.sampleRate,
  );
  response.channels.forEach((c, i) =>
    buffer.copyToChannel(Float32Array.from(c), i),
  );
  return buffer;
}
