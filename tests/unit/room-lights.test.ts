import { describe, expect, it } from "vitest";
import { FRAME_FADE_MS, FRAME_SPAN_MS, FRAME_STEP_MS, frameDelays } from "@/components/system/RoomLights";

describe("frameDelays", () => {
  it("returns nothing for a room without frames", () => {
    expect(frameDelays(0)).toEqual([]);
  });

  it("starts a single frame at once", () => {
    expect(frameDelays(1)).toEqual([0]);
  });

  it("spaces a few frames by the base step", () => {
    expect(frameDelays(4)).toEqual([0, FRAME_STEP_MS, 2 * FRAME_STEP_MS, 3 * FRAME_STEP_MS]);
  });

  it("squeezes a full room so the sequence stays inside the cap", () => {
    const d = frameDelays(30);
    expect(d).toHaveLength(30);
    expect(d[29]).toBe(FRAME_SPAN_MS);
    expect(d[29] + FRAME_FADE_MS).toBeLessThanOrEqual(700);
    for (let i = 1; i < d.length; i++) expect(d[i]).toBeGreaterThanOrEqual(d[i - 1]);
  });
});
