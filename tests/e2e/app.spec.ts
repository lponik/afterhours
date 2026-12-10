import { test, expect } from "@playwright/test";
test("immersive viewport, production presets, positions and diagnostics", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Nightclub viewport" }),
  ).toBeVisible();
  await expect(
    page.locator(".nightclub button,.nightclub h1,.marker"),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Acoustic workspace" }),
  ).toHaveCount(0);
  await page
    .getByLabel("Listening position", { exact: true })
    .selectOption("left-stack");
  await expect(
    page.getByLabel("Listening position", { exact: true }),
  ).toHaveValue("left-stack");
  await page
    .getByRole("button", { name: "Toggle production settings", exact: true })
    .click();
  await page
    .getByLabel("Production preset", { exact: true })
    .selectOption("Cyber");
  await page.reload();
  await page
    .getByRole("button", { name: "Toggle production settings", exact: true })
    .click();
  await expect(
    page.getByLabel("Production preset", { exact: true }),
  ).toHaveValue("Cyber");
  await page.getByLabel("Reduced flashing", { exact: true }).check();
  await page
    .getByRole("button", { name: "Room settings", exact: true })
    .click();
  await page.getByText("Advanced diagnostics", { exact: true }).click();
  await page
    .getByRole("button", { name: "Toggle developer diagnostics", exact: true })
    .click();
  await expect(
    page.getByRole("link", {
      name: "Native V3 convolution, timing and headphone tests",
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Diagnostic groove", exact: true })
    .click();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { engine } = await import("/src/audio/engine.ts");
        return engine.inMeter.rms[0];
      }),
    )
    .toBeGreaterThan(0.01);
  await page
    .getByRole("button", { name: "Close diagnostics", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Enter immersion mode", exact: true })
    .click();
  await page.mouse.move(1, 1);
  await page.waitForTimeout(2700);
  await expect(page.locator("main")).toHaveClass(/immersed/);
  await expect(page.locator(".toolbar")).not.toBeVisible();
  await expect(page.locator(".nightclub button")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator(".toolbar")).toBeVisible();
  expect(errors).toEqual([]);
});
test("file playback, pause, seek and dry stereo routing", async ({ page }) => {
  await page.goto("/");
  const sr = 48000,
    length = sr * 3,
    b = Buffer.alloc(44 + length * 4);
  b.write("RIFF", 0);
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(sr, 24);
  b.writeUInt32LE(sr * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(length * 4, 40);
  for (let i = 0; i < length; i++) {
    b.writeInt16LE(
      Math.round(Math.sin((2 * Math.PI * 220 * i) / sr) * 6000),
      44 + i * 4,
    );
    b.writeInt16LE(
      Math.round(Math.sin((2 * Math.PI * 330 * i) / sr) * 6000),
      46 + i * 4,
    );
  }
  await page.locator('input[type=file][accept^="audio/"]').setInputFiles({
    name: "stereo-check.wav",
    mimeType: "audio/wav",
    buffer: b,
  });
  await expect(
    page.getByText("stereo-check.wav", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Play audio", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Pause playback" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { engine } = await import("/src/audio/engine.ts");
        return engine.media!.currentTime;
      }),
    )
    .toBeGreaterThan(0.1);
  await page.getByRole("button", { name: "Pause playback" }).click();
  await page.getByLabel("Seek track", { exact: true }).press("Home");
  for (let i = 0; i < 15; i++)
    await page.getByLabel("Seek track", { exact: true }).press("ArrowRight");
  expect(
    await page.evaluate(async () => {
      const { engine } = await import("/src/audio/engine.ts");
      return engine.media!.currentTime;
    }),
  ).toBeCloseTo(1.5, 1);
  await page.getByRole("button", { name: "A · Dry" }).click();
  await page.getByRole("button", { name: "Play audio", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { engine } = await import("/src/audio/engine.ts");
        return engine.meter.rms[0];
      }),
    )
    .toBeGreaterThan(0.001);
});
test("live capture uses music constraints and stops tracks", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["microphone"]);
  await page.goto("/");
  await page
    .getByRole("button", { name: "DAW / live input", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Start monitoring", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Stop monitoring", exact: true }),
  ).toBeVisible();
  const settings = await page.evaluate(async () => {
    const { engine } = await import("/src/audio/engine.ts");
    return engine.stream!.getTracks()[0].getSettings();
  });
  expect(settings.echoCancellation).toBe(false);
  expect(settings.noiseSuppression).toBe(false);
  await page
    .getByRole("button", { name: "Stop monitoring", exact: true })
    .click();
  expect(
    await page.evaluate(async () => {
      const { engine } = await import("/src/audio/engine.ts");
      return !engine.stream;
    }),
  ).toBe(true);
});
test("permission rejection is surfaced", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Input permission denied", "NotAllowedError");
    };
  });
  await page
    .getByRole("button", { name: "DAW / live input", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Start monitoring", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Input permission denied",
  );
});
test("real offline filters sum flat at 44.1/48 kHz and agree with model", async ({
  page,
}) => {
  await page.goto("/");
  const results = await page.evaluate(async () => {
    const { crossover } = await import("/src/simulation/model.ts");
    const results = [];
    for (const fs of [44100, 48000]) {
      const c = new OfflineAudioContext(1, fs, fs);
      const b = c.createBuffer(1, fs, fs);
      b.getChannelData(0)[0] = 1;
      const src = c.createBufferSource();
      src.buffer = b;
      for (const type of ["lowpass", "highpass"] as const) {
        const a = c.createBiquadFilter(),
          d = c.createBiquadFilter();
        a.type = d.type = type;
        a.frequency.value = d.frequency.value = 90;
        a.Q.value = d.Q.value = 20 * Math.log10(Math.SQRT1_2);
        src.connect(a).connect(d).connect(c.destination);
        const f = new Float32Array([40, 90, 1000]),
          mag = new Float32Array(3),
          phase = new Float32Array(3);
        a.getFrequencyResponse(f, mag, phase);
        for (let i = 0; i < 3; i++) {
          const model = crossover(f[i], 90, fs, type === "highpass");
          results.push(Math.abs(mag[i] ** 2 - Math.hypot(model.re, model.im)));
        }
      }
      src.start();
      const rendered = await c.startRendering(),
        data = rendered.getChannelData(0);
      for (const f of [40, 90, 250, 1000]) {
        let re = 0,
          im = 0;
        for (let i = 0; i < data.length; i++) {
          re += data[i] * Math.cos((-2 * Math.PI * f * i) / fs);
          im += data[i] * Math.sin((-2 * Math.PI * f * i) / fs);
        }
        results.push(Math.abs(Math.hypot(re, im) - 1));
      }
    }
    return results;
  });
  expect(Math.max(...results)).toBeLessThan(0.0001);
});
test("actual offline venue graph changes bass by position and limiter bounds overload", async ({
  page,
}) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const { AudioEngine } = await import("/src/audio/engine.ts"),
      { defaults, venue } = await import("/src/venues/terrace.ts");
    const energies = [];
    for (const p of [venue.positions[0], venue.positions[6]]) {
      const c = new OfflineAudioContext(2, 48000, 48000);
      const e = new AudioEngine();
      e.context = c as unknown as AudioContext;
      e.input = c.createGain();
      e.wet = c.createGain();
      e.wet.connect(c.destination);
      const graph = e.build({ ...defaults, reverb: 0 }, p.point);
      graph.gain.gain.value = 1;
      const source = c.createOscillator();
      source.frequency.value = 60;
      source.connect(e.input);
      source.start();
      const buffer = await c.startRendering();
      const data = buffer.getChannelData(0);
      let energy = 0;
      for (let i = 24000; i < 48000; i++) energy += data[i] ** 2;
      energies.push(Math.sqrt(energy / 24000));
    }
    const c = new OfflineAudioContext(2, 48000, 48000);
    await c.audioWorklet.addModule("/meter-worklet.js");
    const src = c.createConstantSource();
    src.offset.value = 4;
    const limit = new AudioWorkletNode(c, "safety-meter", {
      outputChannelCount: [2],
    });
    src.connect(limit).connect(c.destination);
    src.start();
    const rendered = await c.startRendering();
    let peak = 0;
    for (const sample of rendered.getChannelData(0))
      peak = Math.max(peak, Math.abs(sample));
    return { energies, peak };
  });
  expect(result.energies.every((v) => v > 0 && Number.isFinite(v))).toBe(true);
  expect(result.energies[0] / result.energies[1]).toBeGreaterThan(1.5);
  expect(result.peak).toBeLessThanOrEqual(0.881);
  expect(result.peak).toBeGreaterThan(0.8);
});

test("V3 native matrix, correction and transition validation", async ({
  page,
}) => {
  await page.goto("/v3-validation.html");
  await page.getByRole("button", { name: "Run V3 audio checks" }).click();
  await expect(
    page.getByText("8 passed · 0 failed · 2.05 MiB export", { exact: true }),
  ).toContainText("8 passed", { timeout: 60000 });
  await expect(page.locator("#results")).not.toContainText("FAIL");
});
