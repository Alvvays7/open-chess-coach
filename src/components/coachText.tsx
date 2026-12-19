import { Fragment } from "react";

// Render AI text with line breaks and **bold**, without injecting HTML.
export default function CoachText({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {line
            .split(/\*\*(.+?)\*\*/g)
            .map((part, j) => (j % 2 ? <b key={j}>{part}</b> : part))}
        </Fragment>
      ))}
    </>
  );
}
