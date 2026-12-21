import { describe, expect, it } from "vitest";
import { describeBrowser, reportProblemUrl } from "@/lib/reportProblem";

describe("Report a problem", () => {
  it("opens a new issue on this project's GitHub", () => {
    const url = new URL(reportProblemUrl("/coach"));
    expect(url.origin + url.pathname).toBe(
      "https://github.com/Alvvays7/open-chess-coach/issues/new"
    );
    expect(url.searchParams.get("body")).toContain("Page: /coach");
  });

  it("never carries the game from the address", () => {
    const url = reportProblemUrl("/?pgn=SECRETGAME&side=b");
    expect(url).not.toContain("SECRETGAME");
    expect(new URL(url).searchParams.get("body")).toMatch(/Page: \/$/);
  });

  it("leaves out a game after # too", () => {
    const url = reportProblemUrl("/#pgn=SECRETGAME&side=b");
    expect(url).not.toContain("SECRETGAME");
  });

  it("names the browser without the full user-agent", () => {
    expect(
      describeBrowser(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
      )
    ).toBe("Chrome 131 on macOS");
    expect(
      describeBrowser(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"
      )
    ).toBe("Safari 18 on iPhone");
    expect(
      describeBrowser(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0"
      )
    ).toBe("Edge 131 on Windows");
  });
});
