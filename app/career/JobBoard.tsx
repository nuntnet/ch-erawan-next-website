"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Search, MapPin, Banknote, Clock, ChevronRight, X, Briefcase } from "lucide-react";
import type { JobPosting } from "@/lib/job-types";
import { JOB_CATEGORIES, JOB_CATEGORY_LABELS } from "@/lib/job-types";
import { HQ_BRANCH_KEY, jobBranchInfo, jobBranchKeys } from "@/lib/job-branches";
import { canonicalBranchId } from "@/lib/branchData";
import { groupJobs, groupSalaryText, employmentTypeText } from "@/lib/career-content";

function daysAgo(iso: string): string {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (d <= 0) return "วันนี้";
  if (d === 1) return "เมื่อวาน";
  if (d < 30) return `${d} วันที่แล้ว`;
  return new Date(iso).toLocaleDateString("th-TH", { day: "numeric", month: "short" });
}

export function JobBoard({ jobs }: { jobs: JobPosting[] }) {
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("all");
  const [branch, setBranch] = useState("all");
  // The server renders the full list (crawlers + no-JS see every job); filters from the URL
  // and relative dates apply after mount, so nothing here needs useSearchParams/Suspense.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    setQ(sp.get("q") ?? "");
    setDept(sp.get("dept") ?? "all");
    setBranch(sp.get("branch") ? canonicalBranchId(sp.get("branch")!) : "all");
    setMounted(true);
  }, []);

  // Keep filters in the URL so a filtered list can be shared (e.g. ?branch=gac-nakhonpathom).
  useEffect(() => {
    if (!mounted) return;
    const sp = new URLSearchParams();
    if (q.trim()) sp.set("q", q.trim());
    if (dept !== "all") sp.set("dept", dept);
    if (branch !== "all") sp.set("branch", branch);
    const next = sp.toString();
    if (next !== window.location.search.replace(/^\?/, "")) {
      window.history.replaceState(null, "", `${window.location.pathname}${next ? `?${next}` : ""}${window.location.hash}`);
    }
  }, [q, dept, branch, mounted]);

  // Every branch from branchData is listed (0 when it has no openings yet), so a
  // new showroom shows up here the day it is added; branches with jobs come first.
  const branchOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const j of jobs) for (const b of j.branches) counts.set(b, (counts.get(b) ?? 0) + 1);
    const keys = jobBranchKeys().filter((k) => k !== HQ_BRANCH_KEY || counts.has(k));
    for (const k of counts.keys()) if (!keys.includes(k)) keys.push(k);
    return keys
      .map((key, i) => ({ key, i, count: counts.get(key) ?? 0, label: jobBranchInfo(key).label }))
      .sort((a, b) => b.count - a.count || a.i - b.i);
  }, [jobs]);

  const deptCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const j of jobs) c[j.category] = (c[j.category] ?? 0) + 1;
    return c;
  }, [jobs]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return jobs.filter((j) => {
      if (dept !== "all" && j.category !== dept) return false;
      if (branch !== "all" && !j.branches.includes(branch)) return false;
      if (!needle) return true;
      const hay = [j.title, j.code, j.description, ...j.requirements, ...j.branches.map((b) => jobBranchInfo(b).label)]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(needle);
    });
  }, [jobs, q, dept, branch]);

  const groups = useMemo(() => groupJobs(filtered), [filtered]);
  const hasFilter = q.trim() || dept !== "all" || branch !== "all";

  return (
    <div>
      {/* Search + filters */}
      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
        <label className="relative block">
          <span className="sr-only">ค้นหาตำแหน่งงาน</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ค้นหาตำแหน่ง เช่น ที่ปรึกษาการขาย, ช่างสี, บัญชี"
            className="h-12 w-full rounded-xl border border-gray-200 bg-gray-50 pl-10 pr-4 text-[15px] outline-none transition focus:border-[#0F172A] focus:bg-white focus:ring-2 focus:ring-[#0F172A]/10"
          />
        </label>

        <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_auto]">
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible" role="group" aria-label="กรองตามแผนก">
            {[{ id: "all", label: "ทุกแผนก", count: jobs.length }, ...JOB_CATEGORIES.filter((c) => deptCounts[c]).map((c) => ({ id: c, label: JOB_CATEGORY_LABELS[c], count: deptCounts[c] }))].map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setDept(c.id)}
                aria-pressed={dept === c.id}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  dept === c.id ? "border-[#0F172A] bg-[#0F172A] text-white" : "border-gray-200 bg-white text-gray-600 hover:border-gray-400"
                }`}
              >
                {c.label} <span className={dept === c.id ? "text-white/60" : "text-gray-400"}>{c.count}</span>
              </button>
            ))}
          </div>

          <label className="block">
            <span className="sr-only">เลือกสาขา</span>
            <select
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              className="h-10 w-full rounded-full border border-gray-200 bg-white px-4 text-sm text-gray-700 outline-none focus:border-[#0F172A] lg:w-56"
            >
              <option value="all">ทุกสาขา ({jobs.length})</option>
              {branchOptions.map((b) => (
                <option key={b.key} value={b.key}>
                  {b.label} ({b.count})
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Result count */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-sm text-gray-500" aria-live="polite">
        <p>
          พบ <strong className="text-[#0F172A]">{filtered.length}</strong> ตำแหน่ง
          {groups.length !== filtered.length && <> ใน {groups.length} สายงาน</>}
        </p>
        {hasFilter && (
          <button
            type="button"
            onClick={() => {
              setQ("");
              setDept("all");
              setBranch("all");
            }}
            className="inline-flex items-center gap-1 text-[#C8102E] hover:underline"
          >
            <X className="h-3.5 w-3.5" /> ล้างตัวกรอง
          </button>
        )}
      </div>

      {/* Cards */}
      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {groups.map((g) => {
          const single = g.jobs.length === 1 ? g.jobs[0] : null;
          const first = g.jobs[0];
          return (
            <li key={g.key} className="group relative flex flex-col rounded-2xl border border-gray-200 bg-white p-5 transition hover:border-gray-300 hover:shadow-md">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-gray-100 px-2.5 py-0.5 font-medium text-gray-600">{JOB_CATEGORY_LABELS[g.category as keyof typeof JOB_CATEGORY_LABELS] ?? g.category}</span>
                {g.urgent && <span className="rounded-full bg-red-50 px-2.5 py-0.5 font-semibold text-[#C8102E]">รับด่วน</span>}
                {mounted && <span className="ml-auto text-gray-400">อัปเดต {daysAgo(g.latest)}</span>}
              </div>

              <h3 className="text-lg font-semibold leading-snug text-[#0F172A]">
                {single ? (
                  <Link href={`/career/${single.id}`} className="after:absolute after:inset-0 after:rounded-2xl focus:outline-none">
                    {g.title}
                  </Link>
                ) : (
                  g.title
                )}
              </h3>

              <dl className="mt-3 space-y-1.5 text-sm text-gray-600">
                <div className="flex items-start gap-2">
                  <Banknote className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" aria-hidden />
                  <dt className="sr-only">เงินเดือน</dt>
                  <dd>{groupSalaryText(g.jobs)}</dd>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" aria-hidden />
                  <dt className="sr-only">ประเภทงาน</dt>
                  <dd>{new Set(g.jobs.map((j) => employmentTypeText(j))).size === 1 ? employmentTypeText(first) : "แตกต่างตามสาขา"}</dd>
                </div>
                {single && (
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" aria-hidden />
                    <dt className="sr-only">สาขา</dt>
                    <dd>{single.branches.map((b) => jobBranchInfo(b).label).join(", ")}</dd>
                  </div>
                )}
              </dl>

              {single ? (
                <span className="mt-4 inline-flex items-center gap-1 self-start text-sm font-semibold text-[#C8102E]">
                  ดูรายละเอียด & สมัคร <ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden />
                </span>
              ) : (
                <div className="mt-4">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-gray-500">
                    <MapPin className="h-3.5 w-3.5" aria-hidden /> เปิดรับ {g.jobs.length} สาขา — เลือกสาขาเพื่อสมัคร
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {g.jobs.map((j) => (
                      <Link
                        key={j.id}
                        href={`/career/${j.id}`}
                        className="inline-flex items-center gap-1 rounded-full border border-gray-200 px-3 py-1.5 text-sm text-[#0F172A] transition hover:border-[#C8102E] hover:text-[#C8102E]"
                      >
                        {j.branches.map((b) => jobBranchInfo(b).label).join(", ")}
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {filtered.length === 0 && (
        <div className="mt-6 rounded-2xl border border-dashed border-gray-300 py-14 text-center">
          <Briefcase className="mx-auto mb-3 h-10 w-10 text-gray-300" aria-hidden />
          <p className="font-medium text-[#0F172A]">
            {jobs.length === 0
              ? "ยังไม่มีตำแหน่งที่เปิดรับในขณะนี้"
              : branch !== "all" && !jobs.some((j) => j.branches.includes(branch))
                ? `${jobBranchInfo(branch).label} ยังไม่มีตำแหน่งที่เปิดรับในขณะนี้`
                : "ไม่พบตำแหน่งที่ตรงกับเงื่อนไข"}
          </p>
          <p className="mt-1 text-sm text-gray-500">ฝากประวัติไว้ได้ ฝ่ายบุคคลจะติดต่อกลับเมื่อมีตำแหน่งที่เหมาะสม</p>
          <Link href="/career/apply" className="mt-4 inline-flex items-center gap-1 rounded-xl bg-[#C8102E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#a00d25]">
            ฝากประวัติ <ChevronRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      )}
    </div>
  );
}
