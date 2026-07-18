import Link from "next/link";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(15,118,110,0.15),_transparent_28%),linear-gradient(180deg,_#f7f6f1,_#eef4ff)] px-6 py-16">
      <div className="mx-auto grid max-w-6xl gap-10">
        <section className="rounded-[40px] bg-[linear-gradient(135deg,_#11203b,_#173864_62%,_#0f766e)] px-8 py-12 text-white shadow-panel md:px-12">
          <p className="text-xs font-semibold uppercase tracking-[0.34em] text-white/60">
            Learning Project
          </p>
          <h1 className="mt-4 max-w-3xl text-5xl font-semibold tracking-tight">
            Dynamic Query Builder + Execution Engine
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-white/78">
            A backend-first Next.js app that shows how strong engineers structure safe query
            compilation, explicit RBAC, indexed filtering, cached executions, and code-anchored
            documentation around a realistic internal tool.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              className="rounded-full bg-white px-5 py-3 text-sm font-semibold text-ink"
              href="/queries"
            >
              Open Workbench
            </Link>
          </div>
        </section>

        <section className="grid gap-5 md:grid-cols-3">
          {[
            "Structured filter AST instead of raw SQL text",
            "Service + repository boundaries with explicit auth checks",
            "Performance telemetry, cache keys, and ownership isolation"
          ].map((item) => (
            <div key={item} className="rounded-[30px] border border-ink/10 bg-white/80 p-6 shadow-panel">
              <p className="text-lg font-semibold text-ink">{item}</p>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
