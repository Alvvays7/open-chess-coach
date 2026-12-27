// Reads the coach's lines out loud, and the small button that turns it on.
// It sits under his face on every screen where he talks.
import { Icon } from "@iconify/react";
import { IconButton, Tooltip } from "@mui/material";
import { useAtom } from "jotai";
import { atomWithStorage } from "jotai/utils";
import { useEffect, useRef, useState } from "react";
import { hush, say, sayNow, wake, watchVoice } from "@/lib/voice";

const voiceOnAtom = atomWithStorage("coach-voice", false);

interface Props {
  lines: (string | undefined)[]; // all he says now, in order
  turn?: number; // when it changes, the lines are old news: he stops talking
}

export default function CoachVoice({ lines, turn }: Props) {
  const [on, setOn] = useAtom(voiceOnAtom);
  const [voice, setVoice] = useState<SpeechSynthesisVoice>();
  useEffect(() => watchVoice(setVoice), []);

  const now = lines.filter((line): line is string => !!line);
  const latest = useRef(now);
  latest.current = now;

  // Quiet when you make a move or leave, also to another tab or app.
  useEffect(() => hush, [turn]);
  useEffect(() => {
    const onHide = () => document.hidden && hush();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", hush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", hush);
    };
  }, []);

  useEffect(() => {
    if (on && voice) say(latest.current, voice);
  }, [on, voice, now.join("\n")]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!on || !voice) return;
    const onTap = () => wake(latest.current, voice);
    const taps = ["click", "touchend"];
    taps.forEach((tap) => window.addEventListener(tap, onTap, true));
    return () =>
      taps.forEach((tap) => window.removeEventListener(tap, onTap, true));
  }, [on, voice]);

  if (!voice) return null; // this device can't do it by itself

  return (
    <Tooltip title={`Coach's voice: ${on ? "on" : "off"}`}>
      <IconButton
        size="small"
        aria-label="Coach's voice"
        aria-pressed={on}
        color={on ? "primary" : "default"}
        onClick={() => {
          if (on) hush();
          else sayNow(now, voice);
          setOn(!on);
        }}
        sx={{ p: 0.75, fontSize: 20 }}
      >
        <Icon icon={on ? "mdi:volume-high" : "mdi:volume-off"} />
      </IconButton>
    </Tooltip>
  );
}
