import { describe, expect, it } from "vitest";
import { getGameTimeControl } from "@/lib/chessCom";
import { lichessTimeControl } from "@/lib/lichess";

describe("time controls in the game list", () => {
  it("Lichess, in its own style", () => {
    const tc = (initial: number, increment: number) =>
      lichessTimeControl({ clock: { initial, increment, totalTime: 0 } });
    expect(tc(15, 0)).toBe("15s+0"); // UltraBullet, once "0+0"
    expect(tc(30, 0)).toBe("½+0");
    expect(tc(45, 0)).toBe("¾+0");
    expect(tc(90, 1)).toBe("1.5+1");
    expect(tc(180, 2)).toBe("3+2");
    expect(lichessTimeControl({})).toBe("Daily"); // correspondence
  });

  it("Chess.com daily games", () => {
    expect(getGameTimeControl({ time_control: "1/86400" })).toBe("Daily");
    expect(getGameTimeControl({ time_control: "600" })).toBe("10m");
    expect(getGameTimeControl({ time_control: "180+2" })).toBe("3m+2");
  });
});
