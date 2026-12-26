import { describe, expect, it } from "vitest";
import { clearsUnusedData } from "@/lib/browserLimits";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1";
const MAC_SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const MAC_CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const MAC_FIREFOX =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0";

describe("clearsUnusedData", () => {
  it("is true for every browser on an iPhone, and Safari on a Mac", () => {
    expect(clearsUnusedData(IPHONE_SAFARI, 5, false)).toBe(true);
    expect(clearsUnusedData(IPHONE_CHROME, 5, false)).toBe(true);
    expect(clearsUnusedData(MAC_SAFARI, 0, false)).toBe(true);
  });

  it("knows an iPad that says it's a Mac by its touch screen", () => {
    expect(
      clearsUnusedData(MAC_CHROME.replace("Chrome/131.0.0.0 ", ""), 5, false)
    ).toBe(true);
    expect(clearsUnusedData(MAC_CHROME, 5, false)).toBe(true);
  });

  it("is false for Chrome, Android and Firefox", () => {
    expect(clearsUnusedData(MAC_CHROME, 0, false)).toBe(false);
    expect(clearsUnusedData(ANDROID_CHROME, 5, false)).toBe(false);
    expect(clearsUnusedData(MAC_FIREFOX, 0, false)).toBe(false);
  });

  it("is false for an app added to the Home Screen", () => {
    expect(clearsUnusedData(IPHONE_SAFARI, 5, true)).toBe(false);
  });
});
