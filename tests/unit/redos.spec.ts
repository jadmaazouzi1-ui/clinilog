import { test, expect } from "@playwright/test";
import { screenInput, screenOutput } from "../../src/lib/ai/safety";
import { redactIdentifiers } from "../../src/lib/aiGuard";
import { sanitizeText } from "../../src/lib/sanitize";

// Regular expressions that run on user text must stay linear. These inputs
// are the worst shapes for the patterns eslint-plugin-security flagged
// (long runs of optional words and spaces with no final match), at 20 times
// the largest input any AI feature accepts.
const N = 100_000;
const shapes = [
  "i " + "really ".repeat(N / 7) + "x",
  "i" + " ".repeat(N) + "x",
  "i'm " + "so ".repeat(N / 3),
  "you should take your " + "a ".repeat(N / 2),
  "1".repeat(N),
  ("(555) 555-555 ").repeat(N / 14),
  "end my own ".repeat(N / 11),
  "<script>".repeat(N / 8),
  "<".repeat(N),
  "<style a=".repeat(N / 9),
];

for (const [name, fn] of [["screenInput", screenInput], ["screenOutput", screenOutput], ["redactIdentifiers", redactIdentifiers], ["sanitizeText", (x: string) => sanitizeText(x, 2000)]] as const) {
  test(`${name} stays fast on adversarial input`, () => {
    for (const s of shapes) {
      const t = performance.now();
      (fn as (x: string) => unknown)(s);
      const ms = performance.now() - t;
      expect(ms, `${name} took ${ms.toFixed(0)} ms on a ${s.length} char input starting "${s.slice(0, 20)}"`).toBeLessThan(250);
    }
  });
}
