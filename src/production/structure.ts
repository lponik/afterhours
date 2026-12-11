import type { MusicState } from "./music";
export interface StructureEvents {
  beats: number[];
  downbeats: number[];
  phrases: number[];
  sections: { time: number; section: string; confidence: number }[];
  impacts: number[];
}
/** Confidence-labeled event index over the existing asynchronous track analysis. */
export function indexStructure(frames: MusicState[]): StructureEvents {
  const out: StructureEvents = {
    beats: [],
    downbeats: [],
    phrases: [],
    sections: [],
    impacts: [],
  };
  let lastBeat = -1,
    lastDrop = 0,
    lastSection = "";
  for (const f of frames) {
    if (f.beatConfidence > 0.45 && f.bpm && f.beat !== lastBeat) {
      lastBeat = f.beat;
      out.beats.push(f.time);
      if (f.beat % 4 === 0) out.downbeats.push(f.time);
      if (f.beat % 32 === 0) out.phrases.push(f.time);
    }
    if (f.section !== lastSection && f.confidence > 0.4) {
      out.sections.push({
        time: f.time,
        section: f.section,
        confidence: f.confidence,
      });
      lastSection = f.section;
    }
    if (f.dropId > lastDrop) {
      lastDrop = f.dropId;
      if (f.confidence > 0.4) out.impacts.push(f.dropTime);
    }
  }
  return out;
}
