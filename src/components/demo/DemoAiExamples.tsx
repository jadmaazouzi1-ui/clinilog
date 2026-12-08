import { DEMO_AI } from "@/lib/demo/fixtures";
import { getArchetype } from "@/lib/archetypes";

function ExampleLabel() {
  return <span className="badge badge-info">Example output</span>;
}

/**
 * Pre-written examples of the three AI features. Static text: no model is
 * called and nothing is sent anywhere.
 */
export default function DemoAiExamples() {
  const arch = getArchetype(DEMO_AI.archetype.id);
  return (
    <section id="examples" aria-labelledby="examples-title" style={{ marginTop: "var(--sp-6)" }}>
      <h2 className="section-title" id="examples-title">What the AI features look like</h2>
      <p className="text-sm measure" style={{ color: "var(--text-muted)", marginBottom: "var(--sp-3)" }}>
        These are examples written in advance for the sample student. No AI runs in sample mode. In a real account,
        results are built from your own logged entries, and you should check them before you use them anywhere.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-3" style={{ gap: "var(--sp-3)" }}>
        <article className="card" style={{ padding: "var(--sp-3)" }}>
          <ExampleLabel />
          <h3 className="text-base" style={{ margin: "var(--sp-15) 0 var(--sp-1)" }}>{DEMO_AI.narrative.title}</h3>
          <p className="text-sm" style={{ color: "var(--text-muted)", marginBottom: "var(--sp-1)" }}>{DEMO_AI.narrative.intro}</p>
          <ol className="text-sm" style={{ display: "grid", gap: "var(--sp-1)", paddingLeft: "1.2em", listStyle: "decimal" }}>
            {DEMO_AI.narrative.paragraphs.map((p) => <li key={p}>{p}</li>)}
          </ol>
        </article>

        <article className="card" style={{ padding: "var(--sp-3)" }}>
          <ExampleLabel />
          <h3 className="text-base" style={{ margin: "var(--sp-15) 0 var(--sp-h)" }}>Archetype: {arch?.name ?? "The Clinical Immersive"}</h3>
          {arch && <p className="text-sm" style={{ color: "var(--text-muted)", marginBottom: "var(--sp-1)" }}>{arch.tagline}</p>}
          <p className="text-sm">{DEMO_AI.archetype.why}</p>
          <p className="text-sm font-semibold" style={{ marginTop: "var(--sp-15)" }}>Strengths</p>
          <ul className="text-sm" style={{ paddingLeft: "1.2em", listStyle: "disc" }}>
            {DEMO_AI.archetype.strengths.map((s) => <li key={s}>{s}</li>)}
          </ul>
          <p className="text-sm font-semibold" style={{ marginTop: "var(--sp-15)" }}>Worth adding</p>
          <ul className="text-sm" style={{ paddingLeft: "1.2em", listStyle: "disc" }}>
            {DEMO_AI.archetype.toAdd.map((s) => <li key={s}>{s}</li>)}
          </ul>
        </article>

        <article className="card" style={{ padding: "var(--sp-3)" }}>
          <ExampleLabel />
          <h3 className="text-base" style={{ margin: "var(--sp-15) 0 var(--sp-1)" }}>Advisor reply</h3>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            <span className="font-semibold" style={{ color: "var(--text)" }}>Question:</span> {DEMO_AI.advisor.question}
          </p>
          <p className="text-sm" style={{ marginTop: "var(--sp-1)" }}>{DEMO_AI.advisor.reply}</p>
        </article>
      </div>
    </section>
  );
}
