import { AI_DISCLOSURE } from "@/lib/ai/supportCopy";

/** "AI generated. Review before use. Not medical or mental health advice." Next to every AI feature. */
export default function AiSafetyLabel({ style }: { style?: React.CSSProperties }) {
  return (
    <p className="text-xs" style={{ color: "var(--text-muted)", ...style }}>
      <span className="badge" style={{ marginRight: "var(--sp-1)" }}>AI</span>
      {AI_DISCLOSURE}
    </p>
  );
}
