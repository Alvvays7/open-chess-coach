// The coach's voice: the browser's own speech, and only with voices that run
// on this device, so his words are never sent anywhere.
import { spokenText } from "@/lib/spokenText";

const synth = () =>
  typeof window === "undefined" ? undefined : window.speechSynthesis;

// ---- which voice -------------------------------------------------------------

// Clear voices, best first. The coach is a man, so men's voices lead.
const GOOD =
  "Aaron Evan Nathan Tom Alex Daniel Guy Mark Ava Samantha Karen Moira Tessa Aria Zira".split(
    " "
  );
// Joke and robot voices that come with Macs and iPhones.
const ODD =
  /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Eddy|Flo|Fred|Good News|Grandma|Grandpa|Jester|Junior|Kathy|Organ|Ralph|Reed|Rocko|Sandy|Shelley|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b|espeak/i;

const score = (v: SpeechSynthesisVoice): number => {
  const id = `${v.name} ${v.voiceURI}`;
  if (ODD.test(id)) return -1000;
  const words = v.name.split(/\W+/);
  const rank = GOOD.findIndex((name) => words.includes(name));
  return (
    (/premium|natural/i.test(id) ? 200 : /enhanced/i.test(id) ? 100 : 0) +
    (rank < 0 ? 0 : 50 - rank) +
    (v.default ? 2 : 0) +
    (/^en[-_]US/i.test(v.lang) ? 1 : 0)
  );
};

// The most natural English voice that runs on this device, if it has one.
export const pickVoice = (
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | undefined =>
  voices
    .filter((v) => v.localService && /^en([-_]|$)/i.test(v.lang))
    .sort((a, b) => score(b) - score(a))[0];

// Some browsers load their voices late, and not all of them say when.
export const watchVoice = (
  onVoice: (voice?: SpeechSynthesisVoice) => void
): (() => void) => {
  const s = synth();
  if (!s) return () => {};
  const look = () => onVoice(pickVoice(s.getVoices()));
  look();
  const timers = [300, 1500, 4000].map((ms) => setTimeout(look, ms));
  s.addEventListener?.("voiceschanged", look);
  return () => {
    timers.forEach(clearTimeout);
    s.removeEventListener?.("voiceschanged", look);
  };
};

// ---- talking -----------------------------------------------------------------

// Lets the sound of the move finish, and skips lines that are gone at once.
const BREATH_MS = 350;

let said: string[] = []; // the lines on screen he has read, or is reading
let waiting: string[] = []; // lines he's about to start on
let timer: ReturnType<typeof setTimeout> | undefined;
// Kept until they end: Chrome can drop one it's still reading otherwise.
const reading = new Set<SpeechSynthesisUtterance>();
let allowed = false; // iPhones stay silent until you tap something

const speak = (text: string, voice: SpeechSynthesisVoice) => {
  const u = new SpeechSynthesisUtterance(spokenText(text));
  u.voice = voice;
  u.lang = voice.lang.replace("_", "-");
  u.onstart = () => {
    allowed = true;
  };
  u.onend = u.onerror = () => reading.delete(u);
  reading.add(u);
  synth()?.speak(u);
};

export const hush = () => {
  clearTimeout(timer);
  waiting = [];
  reading.clear();
  synth()?.cancel();
};

export const isTalking = () => waiting.length > 0 || reading.size > 0;

// What's new in these lines: not the ones he just read, nor a repeat of one
// at the start of a longer line.
const fresh = (lines: string[]) =>
  lines.flatMap((line) => {
    if (said.includes(line)) return [];
    const start = said.find((s) => line.startsWith(`${s} `));
    return start ? [line.slice(start.length + 1)] : [line];
  });

// Read what the coach says now. A line he adds waits for the ones before it;
// anything else cuts in.
export const say = (lines: string[], voice: SpeechSynthesisVoice) => {
  const now = fresh(lines);
  if (!said.every((s) => lines.includes(s))) hush();
  said = lines;
  if (!now.length || document.hidden) return;
  waiting.push(...now);
  clearTimeout(timer);
  timer = setTimeout(
    () => waiting.splice(0).forEach((line) => speak(line, voice)),
    reading.size ? 0 : BREATH_MS
  );
};

// Right away, from the tap that switched the voice on.
export const sayNow = (lines: string[], voice: SpeechSynthesisVoice) => {
  hush();
  said = lines;
  lines.forEach((line) => speak(line, voice));
};

// After a reload, the first tap lets the page talk: read what's on screen.
export const wake = (lines: string[], voice: SpeechSynthesisVoice) => {
  if (allowed) return;
  hush();
  said = [];
  synth()?.speak(new SpeechSynthesisUtterance(""));
  say(lines, voice);
};
