import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CheckCircle, Phone, Mail, MessageCircle, ChevronRight, FileText } from "lucide-react";
import { getYearsLabel, getYearsOfExperience } from "@/lib/company";
import { listOpenJobPostings } from "@/lib/jobs";
import { JsonLd, faqPageJsonLd, itemListJsonLd, DEALER_BRANDS } from "@/lib/seo";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/site";
import { APPLY_STEPS, BRANCH_COUNT, BRAND_COUNT, CAREER_BENEFITS, HR_CONTACT, careerFaqs } from "@/lib/career-content";
import { JobBoard } from "./JobBoard";

// Rebuilt on every CATS push (revalidatePath in /api/cats/jobs); the timer is a safety net.
export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const count = (await listOpenJobPostings()).length;
  return pageMetadata({
    title: `สมัครงาน ช.เอราวัณ กรุ๊ป — เปิดรับ ${count} ตำแหน่ง`,
    description: `สมัครงานออนไลน์กับ ช.เอราวัณ กรุ๊ป ดีลเลอร์รถยนต์ ${BRAND_COUNT} แบรนด์ ${BRANCH_COUNT} สาขา นครปฐมและกรุงเทพฯ เปิดรับ ${count} ตำแหน่ง ฝ่ายขาย ช่าง บริการ บัญชี สวัสดิการครบ`,
    path: "/career",
  });
}

export default async function Career() {
  const jobs = await listOpenJobPostings();
  const faqs = careerFaqs(jobs.length);
  const urgent = jobs.filter((j) => j.urgent).length;

  return (
    <div className="min-h-screen bg-white pt-[68px]">
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "หน้าแรก", path: "/" },
            { name: "ร่วมงานกับเรา", path: "/career" },
          ]),
          itemListJsonLd(
            "ตำแหน่งงานที่เปิดรับ ช.เอราวัณ กรุ๊ป",
            jobs.map((j) => ({ name: j.title, path: `/career/${j.id}` })),
            "/career"
          ),
          faqPageJsonLd(faqs),
        ]}
      />

      {/* ── Hero: says what the page is and gets people to the list fast ── */}
      <section className="relative overflow-hidden bg-[#0F172A]">
        <Image
          src="https://res.cloudinary.com/n5llrdnq/image/upload/f_auto,q_auto:best/ch-erawan/pages/career-hero-bg2"
          alt=""
          fill
          priority
          className="object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0F172A] via-[#0F172A]/90 to-[#0F172A]/60" />
        <div className="container relative z-10 py-12 lg:py-16">
          <nav aria-label="breadcrumb" className="mb-4 text-sm text-white/50">
            <Link href="/" className="hover:text-white">หน้าแรก</Link> <span aria-hidden>/</span> <span className="text-white/80">ร่วมงานกับเรา</span>
          </nav>
          <h1 className="max-w-3xl text-3xl font-bold leading-tight text-white lg:text-5xl">
            สมัครงาน ช.เอราวัณ กรุ๊ป
            <span className="mt-2 block text-xl font-semibold text-white/80 lg:text-2xl">
              เปิดรับ {jobs.length} ตำแหน่ง ใน {BRANCH_COUNT} สาขา นครปฐมและกรุงเทพฯ
            </span>
          </h1>
          <p className="mt-4 max-w-2xl leading-relaxed text-white/60">
            ดีลเลอร์รถยนต์อย่างเป็นทางการ {BRAND_COUNT} แบรนด์ ({DEALER_BRANDS.join(", ")}) ประสบการณ์กว่า {getYearsOfExperience()} ปี
            สมัครงานออนไลน์ได้ทันที ไม่ต้องมี Resume ก็สมัครได้
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#jobs" className="inline-flex items-center gap-2 rounded-xl bg-[#C8102E] px-6 py-3 font-semibold text-white transition hover:bg-[#a00d25]">
              ดูตำแหน่งงานทั้งหมด <ChevronRight className="h-4 w-4" aria-hidden />
            </a>
            <Link href="/career/apply" className="inline-flex items-center gap-2 rounded-xl border border-white/25 px-6 py-3 font-semibold text-white transition hover:bg-white/10">
              <FileText className="h-4 w-4" aria-hidden /> ฝากประวัติ
            </Link>
          </div>
          <dl className="mt-10 grid max-w-3xl grid-cols-2 gap-6 text-white sm:grid-cols-4">
            {[
              { num: String(jobs.length), label: "ตำแหน่งที่เปิดรับ" },
              urgent > 0 ? { num: String(urgent), label: "ตำแหน่งรับด่วน" } : { num: String(BRAND_COUNT), label: "แบรนด์รถยนต์" },
              { num: String(BRANCH_COUNT), label: "สาขา" },
              { num: getYearsLabel(), label: "ปีประสบการณ์" },
            ].map((s) => (
              <div key={s.label}>
                <dt className="text-sm text-white/50">{s.label}</dt>
                <dd className="text-2xl font-bold text-white lg:text-3xl">{s.num}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ── Jobs (first thing after the hero) ── */}
      <section id="jobs" className="scroll-mt-24 bg-[#F8FAFC] py-12 lg:py-16" aria-labelledby="jobs-heading">
        <div className="container max-w-5xl">
          <h2 id="jobs-heading" className="mb-6 text-2xl font-bold text-[#0F172A] lg:text-3xl">ตำแหน่งที่เปิดรับสมัคร</h2>
          <JobBoard jobs={jobs} />
        </div>
      </section>

      {/* ── How to apply ── */}
      <section className="container max-w-5xl py-14" aria-labelledby="steps-heading">
        <h2 id="steps-heading" className="mb-8 text-2xl font-bold text-[#0F172A]">ขั้นตอนการสมัครงาน</h2>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {APPLY_STEPS.map((s, i) => (
            <li key={s.title} className="rounded-2xl border border-gray-200 p-5">
              <span className="mb-3 flex h-8 w-8 items-center justify-center rounded-full bg-[#C8102E] text-sm font-bold text-white">{i + 1}</span>
              <h3 className="font-semibold text-[#0F172A]">{s.title}</h3>
              <p className="mt-1 text-sm text-gray-500">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ── Benefits ── */}
      <section className="bg-[#F8FAFC] py-14" aria-labelledby="benefits-heading">
        <div className="container max-w-5xl gap-12 lg:grid lg:grid-cols-2 lg:items-center">
          <div>
            <h2 id="benefits-heading" className="text-2xl font-bold text-[#0F172A]">สวัสดิการและสิทธิประโยชน์</h2>
            <p className="mb-6 mt-2 text-sm text-gray-500">เราใส่ใจคุณภาพชีวิตของพนักงาน เพื่อให้ทุกคนเติบโตและมีความสุขในการทำงาน</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {CAREER_BENEFITS.map(({ title, items }) => (
                <div key={title} className="rounded-xl border border-gray-100 bg-white p-5">
                  <h3 className="mb-2 text-sm font-semibold text-[#0F172A]">{title}</h3>
                  <ul className="space-y-1">
                    {items.map((item) => (
                      <li key={item} className="flex items-center gap-2 text-sm text-gray-600">
                        <CheckCircle className="h-3.5 w-3.5 shrink-0 text-green-500" aria-hidden />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-10 overflow-hidden rounded-2xl shadow-lg lg:mt-0">
            <Image
              src="https://res.cloudinary.com/n5llrdnq/image/upload/f_auto,q_auto:best/ch-erawan/pages/career-team-photo"
              alt="ทีมงาน ช.เอราวัณ กรุ๊ป"
              width={900}
              height={600}
              className="h-[380px] w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* ── FAQ (also FAQPage JSON-LD — answers AI assistants can quote) ── */}
      <section className="container max-w-3xl py-14" aria-labelledby="faq-heading">
        <h2 id="faq-heading" className="mb-6 text-2xl font-bold text-[#0F172A]">คำถามที่พบบ่อยเรื่องการสมัครงาน</h2>
        <div className="divide-y divide-gray-200 rounded-2xl border border-gray-200">
          {faqs.map((f) => (
            <details key={f.question} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-[#0F172A]">
                <h3>{f.question}</h3>
                <ChevronRight className="h-4 w-4 shrink-0 text-gray-400 transition group-open:rotate-90" aria-hidden />
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">{f.answer}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ── HR contact ── */}
      <section className="bg-[#0F172A] py-12" aria-labelledby="hr-heading">
        <div className="container max-w-5xl">
          <h2 id="hr-heading" className="text-2xl font-bold text-white">ติดต่อฝ่ายบุคคล</h2>
          <p className="mt-1 text-sm text-white/60">{HR_CONTACT.hours}</p>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <a href={`tel:${HR_CONTACT.phone.replace(/-/g, "")}`} className="flex items-center gap-3 rounded-xl bg-white/5 p-4 text-white transition hover:bg-white/10">
              <Phone className="h-5 w-5 text-[#C8102E]" aria-hidden />
              <span>
                <span className="block font-semibold">{HR_CONTACT.phone}</span>
                <span className="text-xs text-white/50">{HR_CONTACT.phoneAlt}</span>
              </span>
            </a>
            <a href={HR_CONTACT.lineUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-xl bg-white/5 p-4 text-white transition hover:bg-white/10">
              <MessageCircle className="h-5 w-5 text-[#06C755]" aria-hidden />
              <span>
                <span className="block font-semibold">LINE {HR_CONTACT.lineId}</span>
                <span className="text-xs text-white/50">แชทสอบถามเรื่องงาน</span>
              </span>
            </a>
            <a href={`mailto:${HR_CONTACT.email}`} className="flex items-center gap-3 rounded-xl bg-white/5 p-4 text-white transition hover:bg-white/10">
              <Mail className="h-5 w-5 text-[#C8102E]" aria-hidden />
              <span>
                <span className="block font-semibold">{HR_CONTACT.email}</span>
                <span className="text-xs text-white/50">อีเมลฝ่ายบุคคล</span>
              </span>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
