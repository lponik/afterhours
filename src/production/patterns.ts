import type { Pattern } from "./presets";
import type { Vec } from "../venues/terrace";
/** Mutates a caller-owned vector. Laser targets remain overhead. */
export function beamTarget(
  out: Vec,
  pattern: Pattern,
  u: number,
  t: number,
  fixture: number,
  spread: number,
) {
  const a = (u - 0.5) * 2,
    side = fixture % 2 ? 1 : -1,
    phase = t + fixture * 0.5;
  let x = a * 8 * spread,
    y = 3.3,
    z = 13;
  switch (pattern) {
    case "narrow fan":
      x = a * 2;
      break;
    case "horizontal scan":
      x = Math.sin(phase) * 7 + a * 0.8;
      y = 3.8;
      break;
    case "vertical scan":
      x = side * 3 + a * 0.8;
      y = 3.1 + (Math.sin(phase) + 1) * 1.2;
      break;
    case "tunnel":
    case "cone": {
      const angle = u * Math.PI * 2 + phase * 0.3,
        r = pattern === "cone" ? 4 : 2.3;
      x = Math.cos(angle) * r;
      y = 4 + Math.sin(angle) * 1.2;
      break;
    }
    case "crisscross":
      x = -side * 6 + a * 3;
      y = 3.5 + Math.sin(u * 6.28 + phase) * 0.4;
      break;
    case "grid":
      x = (Math.round(u * 5) - 2.5) * 2.5;
      y = 3 + (fixture % 3) * 0.7;
      break;
    case "liquid sky":
      x = a * 9;
      y = 4.5 + Math.sin(phase * 0.3 + a) * 0.15;
      break;
    case "ceiling sweep":
      x = a * 8;
      y = 5.3;
      z = 6 + Math.sin(phase) * 6;
      break;
    case "layered sheets":
      x = a * 9;
      y = 3.1 + (fixture % 3) * 0.75 + Math.sin(phase * 0.25) * 0.15;
      break;
    case "rotating fan":
      x = a * 7 * Math.cos(phase * 0.25);
      y = 4 + a * 0.9 * Math.sin(phase * 0.25);
      break;
    case "alternating bursts":
      x = side * (3 + a * 3);
      y = 3.2 + u;
      break;
    case "symmetrical":
      x = side * (1 + u * 7);
      y = 4 - Math.abs(a) * 0.6;
      break;
    case "expanding burst": {
      const r = 2 + (Math.sin(phase * 0.5) + 1) * 2.5;
      x = Math.cos(u * 6.28) * r;
      y = 4 + Math.sin(u * 6.28) * 1.1;
      break;
    }
    case "converging":
      x = a * 1.5 + Math.sin(phase * 0.3);
      y = 3.4;
      break;
    case "wave scan":
      x = a * 8;
      y = 3.8 + Math.sin(a * 4 + phase) * 0.65;
      break;
    default:
      y = 3.4 + Math.sin(phase * 0.3) * 0.3;
  }
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
}
