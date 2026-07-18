import { QueryWorkbench } from "@/components/query-builder/QueryWorkbench";

export default function QueriesPage() {
  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(15,118,110,0.09),_transparent_30%),linear-gradient(180deg,_#f7f6f1,_#eef4ff)]">
      <QueryWorkbench />
    </main>
  );
}
