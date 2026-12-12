import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { pageMetadata, breadcrumbJsonLd } from "@/lib/site";
import { JsonLd } from "@/lib/seo";
import { jobBranchOptions } from "@/lib/job-branches";
import { HR_CONTACT } from "@/lib/career-content";
import { ApplicationForm } from "../ApplicationForm";

export const metadata: Metadata = pageMetadata({
  title: "ฝากประวัติ / สมัครงานทั่วไป",
  description: "ฝากประวัติสมัครงานกับ ช.เอราวัณ กรุ๊ป ระบุตำแหน่งและสาขาที่สนใจ ฝ่ายบุคคลจะติดต่อกลับเมื่อมีตำแหน่งที่เหมาะสม",
  path: "/career/apply",
});

export default function GeneralApplyPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] pt-[68px]">
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "หน้าแรก", path: "/" },
          { name: "ร่วมงานกับเรา", path: "/career" },
          { name: "ฝากประวัติ", path: "/career/apply" },
        ])}
      />
      <div className="container max-w-2xl py-10">
        <nav aria-label="breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-sm text-gray-500">
          <Link href="/" className="hover:text-[#0F172A]">หน้าแรก</Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          <Link href="/career" className="hover:text-[#0F172A]">ร่วมงานกับเรา</Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          <span className="text-[#0F172A]">ฝากประวัติ</span>
        </nav>
        <h1 className="text-2xl font-bold text-[#0F172A] lg:text-3xl">ฝากประวัติ / สมัครงานทั่วไป</h1>
        <p className="mb-6 mt-2 text-gray-600">
          ยังไม่เห็นตำแหน่งที่ใช่? บอกเราว่าสนใจงานอะไรและสะดวกสาขาไหน ฝ่ายบุคคลจะติดต่อกลับเมื่อมีตำแหน่งที่เหมาะสม
          หรือ <Link href="/career#jobs" className="text-[#C8102E] underline">ดูตำแหน่งที่เปิดรับอยู่</Link>
        </p>
        <div className="rounded-2xl border border-gray-200 bg-white p-6">
          {/* ?position=… (e.g. from a closed job) is prefilled client-side so this page stays static */}
          <ApplicationForm branchOptions={jobBranchOptions()} hrLineUrl={HR_CONTACT.lineUrl} hrLineId={HR_CONTACT.lineId} />
        </div>
      </div>
    </div>
  );
}
