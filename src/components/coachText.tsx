import { Fragment } from "react";

// Render AI text with line breaks and **bold**, without injecting HTML.
// Models add other markup now and then (`code`, # headings, * bullets,
// *italics*, even LaTeX like $10.\text{ Qc2}$): that's tidied into plain
// text rather than shown raw.
const unLatex = (math: string) =>
  math
    .replace(/\\(?:text|mathrm|textbf|mathbf)\{([^}]*)\}/g, "$1")
    .replace(/\\[,;! ]/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export const tidyLine = (line: string): { text: string; heading: boolean } => {
  const heading = /^\s*#{1,6}\s+/.test(line);
  const text = line
    .replace(/^\s*#{1,6}\s+/, "")
    .replace(/^(\s*)[*-]\s+/, "$1• ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\$([^$\n]+)\$/g, (_, m: string) => unLatex(m))
    .replace(/(^|[^*])\*(?!\s)([^*\n]+?)\*(?!\*)/g, "$1$2");
  return { text, heading };
};

// The same words without any markup, for the coach's voice.
export const plainText = (text: string): string =>
  text
    .split("\n")
    .map((line) => tidyLine(line).text.replace(/\*\*/g, ""))
    .join("\n");

export default function CoachText({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((raw, i) => {
        const { text: line, heading } = tidyLine(raw);
        const parts = line
          .split(/\*\*(.+?)\*\*/g)
          .map((part, j) => (j % 2 ? <b key={j}>{part}</b> : part));
        return (
          <Fragment key={i}>
            {i > 0 && <br />}
            {heading ? <b>{parts}</b> : parts}
          </Fragment>
        );
      })}
    </>
  );
}
