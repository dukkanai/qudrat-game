import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from "expo-audio";
import { initialDrive } from "./physics";
import { mix } from "./mix";
import { createMotor } from "./sound";

jest.mock("expo-audio", () => ({
  createAudioPlayer: jest.fn(),
  setAudioModeAsync: jest.fn(),
}));
jest.mock("../audio/effects/dune_low.wav", () => 1);
jest.mock("../audio/effects/dune_high.wav", () => 2);
jest.mock("../audio/effects/dune_sand.wav", () => 3);
jest.mock("../audio/effects/dune_land.wav", () => 4);

function player() {
  return {
    volume: 0,
    loop: false,
    shouldCorrectPitch: true,
    setPlaybackRate: jest.fn(),
    play: jest.fn(),
    pause: jest.fn(),
    remove: jest.fn(),
    release: jest.fn(),
    seekTo: jest.fn().mockResolvedValue(undefined),
  };
}
let channels: ReturnType<typeof player>[];
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.mocked(setAudioModeAsync).mockResolvedValue(undefined);
  channels = [];
  jest.mocked(createAudioPlayer).mockImplementation(() => {
    const p = player();
    channels.push(p);
    return p as unknown as AudioPlayer;
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test("الغرز يرفع حدة المحرك وحفيف الرمل ولو توقف الهيكل، والطيران يسكت الرمل وحده", () => {
  const s = initialDrive("soft");
  const idle = mix(s);
  expect(idle.sand).toBe(0);
  s.gas = 1;
  s.rpm = 4800;
  s.rear.scrub = 16;
  s.rear.sink = 1;
  const spin = mix(s);
  expect(spin.high).toBeGreaterThan(idle.low);
  expect(spin.highRate).toBeGreaterThan(idle.lowRate);
  expect(spin.sand).toBeGreaterThan(0);
  s.rear.load = 0;
  expect(mix(s).sand).toBe(0);
  s.front.load = 0;
  s.vx = 12;
  expect(mix(s)).toMatchObject({ sand: 0, land: 0, high: spin.high });
  expect(mix({ ...s, impact: 5 }).land).toBeGreaterThan(
    mix({ ...s, impact: 2 }).land,
  );
});

test("ثلاث حلقات وضربة واحدة عند الهبوط مع إسقاط التكرار والتحرير عند الكتم", async () => {
  const motor = createMotor();
  await jest.advanceTimersByTimeAsync(1);
  expect(channels.map((p) => p.loop)).toEqual([true, true, true, false]);
  const [low, high, sand, hit] = channels;
  const s = initialDrive("firm");
  s.vx = 10;
  motor.update(s);
  expect(low.shouldCorrectPitch).toBe(false);
  expect(low.setPlaybackRate).toHaveBeenCalledWith(mix(s).lowRate);
  expect(sand.volume).toBeGreaterThan(0);
  s.front.load = s.rear.load = 0;
  motor.update({ ...s, tick: 1, rpm: 4400 });
  expect(sand.volume).toBe(0);
  expect(high.volume).toBeGreaterThan(0);
  s.front.load = 9000;
  s.impact = 2;
  for (const tick of [2, 2, 3]) motor.update({ ...s, tick });
  expect(hit.play).toHaveBeenCalledTimes(1);
  expect(hit.volume).toBe(0.48 * mix(s).land);
  motor.update({ ...s, tick: 30 });
  expect(hit.seekTo).toHaveBeenCalledWith(0);
  motor.stop();
  motor.stop();
  motor.update({ ...s, tick: 42 });
  await jest.advanceTimersByTimeAsync(1);
  for (const p of channels) {
    expect(p.play).toHaveBeenCalledTimes(1);
    expect(p.remove).toHaveBeenCalledTimes(1);
    expect(p.release).toHaveBeenCalledTimes(1);
  }
});

test("التوقف يسبق اكتمال التهيئة", async () => {
  createMotor().stop();
  await jest.advanceTimersByTimeAsync(1);
  expect(channels).toHaveLength(0);
});

test("تعذر إخراج الصوت يحرر القنوات ولا يقطع المحاكاة", async () => {
  jest.spyOn(console, "warn").mockImplementation(() => {});
  const motor = createMotor();
  await jest.advanceTimersByTimeAsync(1);
  channels[1].play.mockImplementation(() => {
    throw Error();
  });
  motor.update(initialDrive("soft"));
  for (const p of channels) expect(p.release).toHaveBeenCalledTimes(1);
});

test("تتطابق سرعة دورتي المحرك في منطقة المزج وتبقى الشدة محدودة", () => {
  const s = initialDrive("soft");
  s.gas = 1;
  s.vx = 24;
  s.impact = 12;
  s.front.sink = s.rear.sink = 1;
  s.front.scrub = s.rear.scrub = 30;
  for (let rpm = 900; rpm <= 9000; rpm += 100) {
    const m = mix({ ...s, rpm });
    if (rpm >= 2000 && rpm <= 3100)
      expect(m.lowRate * 1600).toBeCloseTo(m.highRate * 4000);
    expect(Math.max(m.lowRate, m.highRate, m.sandRate)).toBeLessThanOrEqual(2);
    expect(Math.hypot(m.low, m.high)).toBeCloseTo(
      0.53 + 0.18 * Math.min(1, rpm / 5400),
    );
    expect(Math.max(m.sand, m.land)).toBeLessThan(1);
  }
});

test("انقضاء مهلة التهيئة يمنع التشغيل المتأخر", async () => {
  jest.spyOn(console, "warn").mockImplementation(() => {});
  let done!: () => void;
  jest.mocked(setAudioModeAsync).mockReturnValueOnce(
    new Promise<void>((resolve) => {
      done = resolve;
    }),
  );
  const motor = createMotor();
  await jest.advanceTimersByTimeAsync(2000);
  done();
  await jest.advanceTimersByTimeAsync(1);
  motor.update(initialDrive("soft"));
  expect(channels).toHaveLength(0);
});
