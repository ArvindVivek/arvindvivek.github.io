"use client";
// /work/ grid (DESIGN.md "/work/"): kind chips and a Top / Newest sort, mirrored to ?kind=&sort= with
// history.replaceState. The server renders the full unfiltered grid; the URL is read after hydration.
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { motion } from "motion/react";
import FilterChips from "@/components/ui/FilterChips";
import { useReducedMotion } from "@/lib/env";
import ProjectFrame, { type ProjectCard } from "./ProjectFrame";
import { KIND_ONE, STATUS_LABEL } from "./labels";

const QUERY_EVENT = "av:work-query";
const SORTS = [
  { value: "top", label: "Top" },
  { value: "newest", label: "Newest" },
];

function subscribe(cb: () => void) {
  window.addEventListener(QUERY_EVENT, cb);
  window.addEventListener("popstate", cb);
  return () => {
    window.removeEventListener(QUERY_EVENT, cb);
    window.removeEventListener("popstate", cb);
  };
}
const readSearch = () => window.location.search;
const serverSearch = () => "";

export default function WorkIndex({ projects, kindOrder }: { projects: ProjectCard[]; kindOrder: string[] }) {
  const search = useSyncExternalStore(subscribe, readSearch, serverSearch);
  const reduced = useReducedMotion();

  const kinds = useMemo(
    () =>
      kindOrder
        .map((k) => {
          const items = projects.filter((p) => p.kind === k);
          return { value: k, label: items[0]?.kindLabel ?? k, count: items.length };
        })
        .filter((o) => o.count > 0),
    [projects, kindOrder],
  );

  const q = new URLSearchParams(search);
  const kind = kinds.some((k) => k.value === q.get("kind")) ? (q.get("kind") as string) : "all";
  const sort = q.get("sort") === "newest" ? "newest" : "top";

  const update = useCallback((key: "kind" | "sort", value: string, fallback: string) => {
    const next = new URLSearchParams(window.location.search);
    if (value === fallback) next.delete(key);
    else next.set(key, value);
    const qs = next.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
    window.dispatchEvent(new Event(QUERY_EVENT));
  }, []);

  const shown = useMemo(() => {
    const list = kind === "all" ? projects : projects.filter((p) => p.kind === kind);
    return sort === "newest" ? [...list].sort((a, b) => b.year - a.year || a.rank - b.rank) : list;
  }, [projects, kind, sort]);

  return (
    <div>
      <div className="flex flex-col gap-5 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
        <FilterChips
          label="Filter projects by type"
          options={[{ value: "all", label: "All", count: projects.length }, ...kinds]}
          value={kind}
          onChange={(v) => update("kind", v, "all")}
        />
        <div className="flex shrink-0 items-center gap-3">
          <span className="label text-ink-3" id="work-sort-label">
            Sort
          </span>
          <FilterChips label="Sort projects" options={SORTS} value={sort} onChange={(v) => update("sort", v, "top")} />
        </div>
      </div>
      <p className="label mt-5 text-ink-3" aria-live="polite" data-testid="work-count">
        Showing {shown.length} of {projects.length}
      </p>
      <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6 md:gap-y-14 lg:grid-cols-4" data-testid="work-grid">
        {shown.map((p) => (
          <motion.li
            key={p.slug}
            layout={reduced ? false : "position"}
            transition={{ type: "spring", stiffness: 260, damping: 22 }}
            className="min-w-0"
            data-testid="work-card"
            data-kind={p.kind}
          >
            <ProjectFrame project={p} sizes="(min-width: 1024px) 23vw, (min-width: 768px) 30vw, 46vw" />
            <h2 className="mt-4 text-[17px] font-[650] leading-[22px] text-ink md:text-[22px] md:leading-[26px]">{p.name}</h2>
            <p className="label mt-1.5 text-ink-3">
              {p.year} · {KIND_ONE[p.kind]}
              {p.status === "coming-soon" && ` · ${STATUS_LABEL[p.status]}`}
            </p>
            <p className="mt-2 line-clamp-2 text-[14px] leading-[21px] text-ink-2 md:text-[15px] md:leading-[23px]">{p.tagline}</p>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
