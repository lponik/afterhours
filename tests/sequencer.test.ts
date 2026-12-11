import { it, expect } from "vitest";
import { CueSequencer } from "../src/production/sequencer";
import { silence } from "../src/production/music";
import { indexStructure } from "../src/production/structure";
it("restrains breakdowns and activates the drop without camera inputs", () => {
  const q = new CueSequencer();
  let m = {
    ...silence(10),
    rms: 0.1,
    confidence: 0.9,
    beatConfidence: 0.8,
    bpm: 120,
    section: "breakdown" as const,
  };
  for (let i = 0; i < 100; i++)
    q.update(m, i * 0.05, i * 0.1, "Geometry", 0, true, false, 0.05);
  expect(q.state.brightness).toBeLessThan(0.15);
  expect([...q.state.fixtures].filter((x) => x > 0.1).length).toBeLessThan(8);
  q.update(
    { ...m, section: "drop", dropId: 1, dropTime: 10 },
    5.1,
    10.2,
    "Geometry",
    0,
    true,
    false,
    0.05,
  );
  expect(q.state.cannonTime).toBe(5.1);
});
it("gates shared flashes and suppresses them in reduced mode", () => {
  const q = new CueSequencer(),
    starts: number[] = [];
  let prev = 0;
  for (let i = 0; i < 300; i++) {
    const t = i * 0.01;
    q.update(
      { ...silence(t), rms: 0.1, onset: true, transient: 1, beatConfidence: 1 },
      t,
      t * 2,
      "Terrace",
      0,
      false,
      true,
      0.01,
    );
    if (q.state.accent > 0 && prev === 0) starts.push(t);
    prev = q.state.accent;
  }
  for (const t of starts)
    expect(
      starts.filter((x) => x >= t && x < t + 1).length,
    ).toBeLessThanOrEqual(2);
  q.update(silence(), 4, 8, "Terrace", 0, true, true, 0.1);
  expect(q.state.accent).toBe(0);
});
it("unlabeled impacts cannot trigger cannons", () => {
  const q = new CueSequencer();
  for (let i = 1; i < 6; i++)
    q.update(
      { ...silence(i), rms: 0.1, confidence: 0.9, dropId: i, dropTime: i },
      i,
      i * 2,
      "Peak Time",
      0,
      true,
      false,
      0.1,
    );
  expect(q.state.cannonTime).toBe(-100);
});
it("indexes inferred structure without inventing low confidence beats", () => {
  const a = silence();
  expect(indexStructure([a]).beats).toEqual([]);
  expect(
    indexStructure([{ ...a, beatConfidence: 0.9, bpm: 120, beat: 32 }]).phrases,
  ).toEqual([0]);
});

it("accepts a drop between scheduler ticks, before pre-drop anticipation and dwell", () => {
  const q = new CueSequencer();
  const base = {
    ...silence(10),
    rms: 0.1,
    energy: 1,
    confidence: 0.9,
    section: "build-up" as const,
  };
  q.update(base, 0, 0, "Terrace", 0.99, true, false, 0.016);
  q.update(
    { ...base, time: 10.01, dropId: 1, dropTime: 10.01, section: "drop" },
    0.016,
    0.03,
    "Terrace",
    0.99,
    true,
    false,
    0.016,
  );
  expect(q.state.section).toBe("high-energy");
  expect(q.state.dropTime).toBe(10.01);
  for (let i = 1; i <= 12; i++)
    q.update(
      {
        ...base,
        time: 10.01 + i * 0.016,
        dropId: 1,
        dropTime: 10.01,
        section: "drop",
      },
      0.016 + i * 0.016,
      i * 0.03,
      "Terrace",
      0,
      true,
      false,
      0.016,
    );
  expect(q.state.brightness).toBeGreaterThan(0.65);
  expect(Math.min(...q.state.fixtures)).toBeGreaterThan(0.75);
});
it("does not give the crowd an unconfirmed or seek-suppressed drop timestamp", () => {
  const q = new CueSequencer();
  q.suppressThrough(2);
  q.update(
    { ...silence(5), rms: 0.1, confidence: 0.9, dropId: 2, dropTime: 5 },
    1,
    2,
    "Terrace",
    0,
    true,
    false,
    0.016,
  );
  expect(q.state.dropTime).toBe(-100);
  q.update(
    { ...silence(6), rms: 0.1, confidence: 0.1, dropId: 3, dropTime: 6 },
    2,
    4,
    "Terrace",
    0,
    true,
    false,
    0.016,
  );
  expect(q.state.dropTime).toBe(-100);
});

it("edited labels override raw drops, and every distinct region bypasses cannon cooldown", () => {
  const q = new CueSequencer(),
    m = {
      ...silence(10),
      rms: 0.1,
      energy: 1,
      confidence: 1,
      section: "drop" as const,
      dropId: 1,
      dropTime: 10,
    };
  q.update(m, 1, 2, "Terrace", 0, true, false, 0.016, null);
  expect(q.state.section).toBe("standard");
  expect(q.state.cannonTime).toBe(-100);
  q.update(m, 2, 4, "Terrace", 0, true, false, 0.016, { id: "one" });
  expect(q.state.cannonTime).toBe(2);
  q.update(m, 2.1, 4.2, "Terrace", 0, true, false, 0.016, { id: "one" });
  expect(q.state.cannonTime).toBe(2);
  q.update(m, 3, 6, "Terrace", 0, true, false, 0.016, { id: "two" });
  expect(q.state.cannonTime).toBe(3);
  q.update(m, 3.1, 6.2, "Terrace", 0, true, false, 0.016, null);
  expect(q.state.section).toBe("standard");
  expect(q.state.brightness).toBeLessThanOrEqual(0.14);
});
it("sustained labels vary fixtures and schedule extra bounded bursts", () => {
  const q = new CueSequencer();
  let first = 0;
  const masks = new Set<string>();
  for (let i = 0; i < 1000; i++) {
    const t = i * 0.05;
    q.update(
      {
        ...silence(t),
        rms: 0.1,
        energy: 0.9,
        beatConfidence: 1,
        bpm: 120,
        section: "groove",
      },
      t,
      t * 2,
      "Geometry",
      0,
      false,
      true,
      0.05,
      { id: "long" },
    );
    if (!i) first = q.state.cannonTime;
    masks.add([...q.state.fixtures].map((x) => (x > 0.5 ? 1 : 0)).join(""));
  }
  expect(q.state.section).toBe("high-energy");
  expect(q.state.cannonTime).toBeGreaterThan(first);
  expect(masks.size).toBeGreaterThan(2);
});

it('limits controlled accents to a two-second minimum interval at fast tempos',()=>{
 const q=new CueSequencer();const starts:number[]=[];let previous=0;
 for(let i=0;i<4000;i++){const t=i*.01;q.update({...silence(t),rms:.1,energy:1,bpm:180,beatConfidence:1,onset:true,transient:1},t,t*3,'Terrace',0,false,true,.01,null);if(q.state.accent>0&&previous===0)starts.push(t);previous=q.state.accent;}
 expect(starts.length).toBeGreaterThan(1);for(let i=1;i<starts.length;i++)expect(starts[i]-starts[i-1]).toBeGreaterThanOrEqual(1.99);
});
