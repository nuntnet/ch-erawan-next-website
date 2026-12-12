import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Banknote, Clock, MapPin, Briefcase, CalendarDays, CheckCircle, ChevronRight, Navigation } from "lucide-react";
import { getJobPosting, listOpenJobPostings } from "@/lib/jobs";
import { jobBranchInfo } from "@/lib/job-branches";
import { getBranchById } from "@/lib/branchData";
import {
  CAREER_BENEFITS,
  HR_CONTACT,
  categoryLabel,
  descriptionLines,
  employmentTypeText,
  jobLocationText,
  jobSummary,
  salaryText,
} from "@/lib/career-content";
import { JsonLd } from "@/lib/seo";
import { jobPostingJsonLd } from "@/lib/seo/job-posting";
import { breadcrumbJsonLd, fitTitle, canonicalUrl, DEFAULT_OG_IMAGE } from "@/lib/site";
import { ApplicationForm } from "../ApplicationForm";

export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  return []; // rendered on first visit, then cached (ISR) and revalidated on every CATS push
}

const loadJob = cache((id: string) => getJobPosting(decodeURIComponent(id)));

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const job = await loadJob(id);
  if (!job) return { title: "ไม่พบตำแหน่งงาน", robots: { index: false } };
  const title = `สมัครงาน ${job.title} ${jobLocationText(job)}`;
  const description = jobSummary(job).slice(0, 160);
  return {
    title: fitTitle(title),
    description,
    alternates: { canonical: canonicalUrl(`/career/${job.id}`) },
    openGraph: { title, description, url: canonicalUrl(`/career/${job.id}`), type: "website", images: [DEFAULT_OG_IMAGE] },
    // A closed posting stays reachable (old links/shares) but leaves the index and Google for Jobs.
    ...(job.status !== "open" ? { robots: { index: false, follow: true } } : {}),
  };
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric" });
}

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await loadJob(id);
  if (!job) notFound();

  const open = job.status === "open";
  const lines = descriptionLines(job.description);
  const allOpen = open ? await listOpenJobPostings() : [];
  const sameRole = allOpen.filter((j) => j.id !== job.id && j.title.trim() === job.title.trim());
  const sameBranch = allOpen.filter((j) => j.id !== job.id && j.branches.some((b) => job.branches.includes(b)) && !sameRole.includes(j)).slice(0, 6);
  const branchOptions = job.branches.map((key) => ({ key, label: jobBranchInfo(key).label }));
  const location = jobLocationText(job);

  const facts = [
    { icon: Banknote, label: "เงินเดือน", value: salaryText(job) },
    { icon: Clock, label: "ประเภทงาน", value: employmentTypeText(job) },
    { icon: Briefcase, label: "แผนก", value: categoryLabel(job.category) },
    { icon: MapPin, label: "สาขา", value: location },
    { icon: CalendarDays, label: "ลงประกาศ", value: formatDate(job.createdAt) },
  ];

  return (
    <div className={`min-h-screen bg-[#F8FAFC] pt-[68px] ${open ? "pb-20 lg:pb-0" : ""}`}>
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "หน้าแรก", path: "/" },
            { name: "ร่วมงานกับเรา", path: "/career" },
            { name: job.title, path: `/career/${job.id}` },
          ]),
          ...(open ? [jobPostingJsonLd(job)] : []),
        ]}
      />

      <div className="border-b border-gray-200 bg-white">
        <div className="container max-w-5xl py-8 lg:py-10">
          <nav aria-label="breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-sm text-gray-500">
            <Link href="/" className="hover:text-[#0F172A]">หน้าแรก</Link>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            <Link href="/career" className="hover:text-[#0F172A]">ร่วมงานกับเรา</Link>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            <span className="text-[#0F172A]">{job.title}</span>
          </nav>
          <div className="mb-3 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-gray-100 px-2.5 py-0.5 font-medium text-gray-600">{categoryLabel(job.category)}</span>
            {job.urgent && open && <span className="rounded-full bg-red-50 px-2.5 py-0.5 font-semibold text-[#C8102E]">รับด่วน</span>}
            {!open && <span className="rounded-full bg-gray-800 px-2.5 py-0.5 font-semibold text-white">ปิดรับสมัครแล้ว</span>}
          </div>
          <h1 className="text-2xl font-bold text-[#0F172A] lg:text-4xl">{job.title}</h1>
          <p className="mt-2 flex items-center gap-1.5 text-gray-600">
            <MapPin className="h-4 w-4" aria-hidden /> ช.เอราวัณ กรุ๊ป · {location}
          </p>
          {open && (
            <a href="#apply" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#C8102E] px-6 py-3 font-semibold text-white transition hover:bg-[#a00d25]">
              สมัครงานนี้ <ChevronRight className="h-4 w-4" aria-hidden />
            </a>
          )}
        </div>
      </div>

      <div className="container max-w-5xl gap-8 py-8 lg:grid lg:grid-cols-[1fr_380px] lg:py-10">
        <div className="space-y-6">
          {/* Answer-first summary: what, where, how much — the sentence AI assistants quote */}
          <section className="rounded-2xl border border-gray-200 bg-white p-6">
            <h2 className="sr-only">สรุปตำแหน่งงาน</h2>
            <p className="leading-relaxed text-gray-700">{jobSummary(job)}</p>
            <dl className="mt-5 grid gap-4 sm:grid-cols-2">
              {facts.map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex items-start gap-3">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-gray-400" aria-hidden />
                  <div>
                    <dt className="text-xs text-gray-500">{label}</dt>
                    <dd className="font-medium text-[#0F172A]">{value}</dd>
                  </div>
                </div>
              ))}
            </dl>
          </section>

          {(lines.length > 0 || job.requirements.length > 0) && (
            <section className="rounded-2xl border border-gray-200 bg-white p-6">
              <h2 className="mb-3 text-lg font-semibold text-[#0F172A]">รายละเอียดงานและคุณสมบัติ</h2>
              <ul className="space-y-2">
                {[...lines, ...job.requirements].map((l, i) => (
                  <li key={i} className="flex items-start gap-2 text-gray-700">
                    <CheckCircle className="mt-1 h-4 w-4 shrink-0 text-green-500" aria-hidden />
                    {l}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="rounded-2xl border border-gray-200 bg-white p-6">
            <h2 className="mb-3 text-lg font-semibold text-[#0F172A]">สวัสดิการ</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {CAREER_BENEFITS.flatMap((b) => b.items).map((item) => (
                <li key={item} className="flex items-center gap-2 text-sm text-gray-700">
                  <CheckCircle className="h-4 w-4 shrink-0 text-green-500" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white p-6">
            <h2 className="mb-3 text-lg font-semibold text-[#0F172A]">สถานที่ทำงาน</h2>
            <ul className="space-y-3">
              {job.branches.map((key) => {
                const info = jobBranchInfo(key);
                const branch = getBranchById(key);
                return (
                  <li key={key} className="text-sm">
                    <p className="font-medium text-[#0F172A]">{info.label}</p>
                    <p className="text-gray-600">{info.address}</p>
                    {branch?.mapUrl && (
                      <a href={branch.mapUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[#C8102E] hover:underline">
                        <Navigation className="h-3.5 w-3.5" aria-hidden /> ดูแผนที่
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {sameRole.length > 0 && (
            <section className="rounded-2xl border border-gray-200 bg-white p-6">
              <h2 className="mb-3 text-lg font-semibold text-[#0F172A]">ตำแหน่งนี้เปิดรับที่สาขาอื่นด้วย</h2>
              <div className="flex flex-wrap gap-2">
                {sameRole.map((j) => (
                  <Link key={j.id} href={`/career/${j.id}`} className="rounded-full border border-gray-200 px-3 py-1.5 text-sm hover:border-[#C8102E] hover:text-[#C8102E]">
                    {jobLocationText(j)}
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Apply */}
        <aside id="apply" className="mt-8 scroll-mt-24 lg:mt-0">
          <div className="rounded-2xl border border-gray-200 bg-white p-6 lg:sticky lg:top-24">
            {open ? (
              <>
                <h2 className="text-lg font-bold text-[#0F172A]">สมัครงานออนไลน์</h2>
                <p className="mb-5 mt-1 text-sm text-gray-500">{job.title} · {location}</p>
                <ApplicationForm
                  jobId={job.id}
                  jobTitle={job.title}
                  branchOptions={branchOptions}
                  defaultBranch={branchOptions.length === 1 ? branchOptions[0].key : undefined}
                  hrLineUrl={HR_CONTACT.lineUrl}
                  hrLineId={HR_CONTACT.lineId}
                />
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold text-[#0F172A]">ตำแหน่งนี้ปิดรับสมัครแล้ว</h2>
                <p className="mt-2 text-sm text-gray-600">ดูตำแหน่งอื่นที่เปิดรับอยู่ หรือฝากประวัติไว้ ฝ่ายบุคคลจะติดต่อกลับเมื่อมีตำแหน่งที่เหมาะสม</p>
                <div className="mt-4 flex flex-col gap-2">
                  <Link href="/career#jobs" className="rounded-xl bg-[#C8102E] px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-[#a00d25]">ดูตำแหน่งที่เปิดรับ</Link>
                  <Link href={`/career/apply?position=${encodeURIComponent(job.title)}`} className="rounded-xl border border-gray-300 px-4 py-2.5 text-center text-sm font-semibold text-[#0F172A] hover:border-gray-400">ฝากประวัติตำแหน่งนี้</Link>
                </div>
              </>
            )}
          </div>

          {sameBranch.length > 0 && (
            <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-6">
              <h2 className="mb-3 font-semibold text-[#0F172A]">ตำแหน่งอื่นที่สาขาเดียวกัน</h2>
              <ul className="space-y-2">
                {sameBranch.map((j) => (
                  <li key={j.id}>
                    <Link href={`/career/${j.id}`} className="flex items-center justify-between gap-2 text-sm text-gray-700 hover:text-[#C8102E]">
                      {j.title} <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      {/* Mobile: keep the apply action one tap away */}
      {open && (
        // pr-20 leaves room for the floating LINE button in the bottom-right corner
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white/95 p-3 pr-20 backdrop-blur lg:hidden">
          <a href="#apply" className="flex h-12 items-center justify-center rounded-xl bg-[#C8102E] font-semibold text-white">สมัครงานนี้</a>
        </div>
      )}
    </div>
  );
}
