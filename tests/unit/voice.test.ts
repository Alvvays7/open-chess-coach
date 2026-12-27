import { beforeEach, describe, expect, it, vi } from "vitest";
import { hush, isTalking, pickVoice, say, sayNow } from "@/lib/voice";

const voice = (name: string, more: Partial<SpeechSynthesisVoice> = {}) =>
  ({
    name,
    voiceURI: name,
    lang: "en-US",
    localService: true,
    default: false,
    ...more,
  }) as SpeechSynthesisVoice;

describe("which voice he gets", () => {
  it("only takes English voices that run on the device", () => {
    const online = voice("Google US English", { localService: false });
    const french = voice("Thomas", { lang: "fr-FR" });
    expect(pickVoice([online, french])).toBeUndefined();
    const android = voice("English United States", { lang: "en_US" });
    expect(pickVoice([online, french, android])).toBe(android);
  });

  it("prefers a natural voice to a joke or robot one", () => {
    const names = ["Albert", "Fred", "Samantha", "Daniel", "Zarvox"];
    expect(pickVoice(names.map((n) => voice(n)))?.name).toBe("Daniel");
    const better = voice("Ava (Premium)");
    expect(pickVoice([voice("Daniel"), better])).toBe(better);
  });
});

describe("what he reads", () => {
  const spoken: { text: string; onend?: () => void }[] = [];
  const cancel = vi.fn();
  const read = () => spoken.splice(0).map((u) => u.text);
  const v = voice("Daniel");

  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(window, {
      speechSynthesis: { speak: (u: never) => spoken.push(u), cancel },
    });
    vi.stubGlobal("document", { hidden: false });
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        constructor(public text: string) {}
      }
    );
    say([], v);
    hush();
    spoken.length = 0;
    cancel.mockClear();
  });
  const wait = () => vi.advanceTimersByTime(1000);

  it("reads a line once, and what he adds after it", () => {
    say(["One."], v);
    wait();
    say(["One."], v);
    wait();
    expect(read()).toEqual(["One."]);
    say(["One.", "Two."], v);
    wait();
    expect(read()).toEqual(["Two."]);
    expect(cancel).not.toHaveBeenCalled();
  });

  it("doesn't lose a line when he adds to it right away", () => {
    say(["One."], v);
    say(["One.", "Two."], v);
    wait();
    expect(read()).toEqual(["One.", "Two."]);
  });

  it("stops the old line when he says something new", () => {
    say(["One.", "Two."], v);
    wait();
    read();
    say(["One.", "Three."], v);
    expect(cancel).toHaveBeenCalled();
    wait();
    expect(read()).toEqual(["Three."]);
  });

  it("skips lines that are gone at once", () => {
    say(["One."], v);
    say(["Two."], v);
    wait();
    expect(read()).toEqual(["Two."]);
  });

  it("doesn't repeat himself at the start of a longer line", () => {
    say(["A mistake.", "That loses a knight."], v);
    wait();
    read();
    say(["Why?", "That loses a knight. Watch."], v);
    wait();
    expect(read()).toEqual(["Why?", "Watch."]);
  });

  it("reads right away when switched on, and only once", () => {
    sayNow(["One."], v);
    say(["One."], v);
    expect(isTalking()).toBe(true);
    wait();
    expect(read()).toEqual(["One."]);
    hush();
    expect(isTalking()).toBe(false);
  });

  it("stays quiet in a tab you can't see", () => {
    vi.stubGlobal("document", { hidden: true });
    say(["One."], v);
    wait();
    expect(read()).toEqual([]);
  });
});
