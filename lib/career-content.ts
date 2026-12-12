import { branches } from "@/lib/branchData";
import { DEALER_BRANDS } from "@/lib/seo/constants";
import type { FaqItem } from "@/lib/seo/faq";
import { JOB_CATEGORY_LABELS, type JobCategory, type JobPosting } from "@/lib/job-types";
import { jobBranchInfo } from "@/lib/job-branches";

/** Static copy for /career — counts derive from branchData so they never go stale. */

export const HR_CONTACT = {
  phone: "099-212-1177",
  phoneAlt: "034-305-500 ต่อ 7 หรือ 127",
  hours: "จันทร์–เสาร์ 08:30–17:00 น.",
  lineId: "@ads1599i",
  lineUrl: "https://line.me/R/ti/p/@ads1599i",
  email: "cherawan.hr@gmail.com",
};

export const BRANCH_COUNT = branches.length;
export const BRAND_COUNT = DEALER_BRANDS.length;

export const CAREER_BENEFITS = [
  { title: "สวัสดิการพื้นฐาน", items: ["ประกันสังคม", "เบี้ยขยันรายเดือน", "โบนัสประจำปี", "ค่าล่วงเวลา"] },
  { title: "การพัฒนาอาชีพ", items: ["อบรมจากผู้ผลิตรถยนต์โดยตรง", "เส้นทางความก้าวหน้าชัดเจน", "Mentoring จากผู้บริหาร"] },
  { title: "วันหยุดและวันลา", items: ["ลาพักร้อน 6 วัน/ปี", "ลาป่วย 30 วัน/ปี", "ลากิจ 3 วัน/ปี", "วันหยุดนักขัตฤกษ์"] },
  { title: "สิทธิพิเศษพนักงาน", items: ["ส่วนลดซื้อรถและซ่อมรถ", "ส่วนลดประกัน พ.ร.บ.", "กิจกรรม Team Building ประจำปี", "ของขวัญวันเกิดพนักงาน"] },
] as const;

export const APPLY_STEPS = [
  { title: "เลือกตำแหน่ง", text: "ค้นหาตามแผนกหรือสาขาที่สะดวก แล้วเปิดดูรายละเอียดงาน" },
  { title: "กรอกใบสมัครออนไลน์", text: "ใช้เวลาประมาณ 3 นาที แนบ Resume ได้ (ไม่บังคับ)" },
  { title: "HR ติดต่อกลับ", text: "ฝ่ายบุคคลตรวจใบสมัครและโทรนัดหมายภายในไม่กี่วันทำการ" },
  { title: "สัมภาษณ์และเริ่มงาน", text: "สัมภาษณ์ที่สาขาที่สมัคร แจ้งผลและวันเริ่มงาน" },
] as const;

export function careerFaqs(openCount: number): FaqItem[] {
  return [
    {
      question: "ช.เอราวัณ กรุ๊ป เปิดรับสมัครงานตำแหน่งอะไรบ้าง?",
      answer: `ขณะนี้เปิดรับ ${openCount} ตำแหน่ง ทั้งฝ่ายขาย (ที่ปรึกษาการขาย) ฝ่ายบริการและช่าง (ช่างยนต์ ช่างสี ช่างเคาะ ที่ปรึกษางานบริการ) ฝ่ายอะไหล่ บัญชี/การเงิน และฝ่ายสนับสนุน ใน ${BRANCH_COUNT} สาขา ดูรายการล่าสุดได้ที่หน้านี้`,
    },
    {
      question: "สมัครงานออนไลน์ได้อย่างไร?",
      answer: "เลือกตำแหน่งที่สนใจ กดปุ่ม \"สมัครงานนี้\" แล้วกรอกชื่อ เบอร์โทร และข้อมูลการทำงาน แนบ Resume เป็นไฟล์ PDF ได้ (ไม่เกิน 4 MB) ใบสมัครจะส่งถึงฝ่ายบุคคลทันที",
    },
    {
      question: "ไม่มี Resume สมัครได้ไหม?",
      answer: "สมัครได้ Resume ไม่บังคับ กรอกข้อมูลในฟอร์มให้ครบ ฝ่ายบุคคลจะติดต่อกลับเพื่อสอบถามเพิ่มเติม",
    },
    {
      question: "สาขาของ ช.เอราวัณ กรุ๊ป อยู่ที่ไหนบ้าง?",
      answer: `มี ${BRANCH_COUNT} สาขาในนครปฐมและกรุงเทพฯ ได้แก่ ${branches.map((b) => b.shortName).join(", ")} และสำนักงานใหญ่ที่นครปฐม`,
    },
    {
      question: "ไม่เห็นตำแหน่งที่ต้องการ ทำอย่างไร?",
      answer: "ฝากประวัติไว้ได้ที่ \"ฝากประวัติ / สมัครทั่วไป\" ระบุตำแหน่งและสาขาที่สนใจ ฝ่ายบุคคลจะติดต่อกลับเมื่อมีตำแหน่งที่เหมาะสม",
    },
    {
      question: "ติดต่อฝ่ายบุคคลได้ทางไหน?",
      answer: `โทร ${HR_CONTACT.phone} หรือ ${HR_CONTACT.phoneAlt} (${HR_CONTACT.hours}) LINE ${HR_CONTACT.lineId} หรืออีเมล ${HR_CONTACT.email}`,
    },
  ];
}

export function categoryLabel(category: string): string {
  return JOB_CATEGORY_LABELS[category as JobCategory] ?? category;
}

/** Human-readable salary, never empty. */
export function salaryText(job: Pick<JobPosting, "salary">): string {
  return job.salary?.trim() || "ตามประสบการณ์ / ตกลงกันได้";
}

/** Salary for a group of postings: the shared value, or a pointer to the per-branch pages. */
export function groupSalaryText(jobs: Pick<JobPosting, "salary">[]): string {
  const values = new Set(jobs.map((j) => salaryText(j)));
  return values.size === 1 ? [...values][0] : "แตกต่างตามสาขา — ดูในรายละเอียด";
}

export function employmentTypeText(job: Pick<JobPosting, "employmentType">): string {
  return job.employmentType?.trim() || "งานประจำ (Full-time)";
}

export function jobLocationText(job: Pick<JobPosting, "branches">): string {
  return job.branches.map((k) => jobBranchInfo(k).label).join(", ") || "นครปฐม";
}

/**
 * The description CATS sends is often short (or null). Build a full, self-contained
 * plain-text description for the page body, meta description and JobPosting schema.
 */
export function jobSummary(job: JobPosting): string {
  const where = jobLocationText(job);
  return `ช.เอราวัณ กรุ๊ป เปิดรับสมัคร ${job.title} (${categoryLabel(job.category)}) ประจำ ${where} ${employmentTypeText(job)} เงินเดือน ${salaryText(job)} สมัครงานออนไลน์ได้ทันที`;
}

/** Parse "15,000–25,000 บาท" / "18000" into numbers for schema.org baseSalary (null if not numeric). */
export function parseSalaryRange(salary: string | null): { min: number; max?: number } | null {
  if (!salary) return null;
  const nums = (salary.replace(/,/g, "").match(/\d{4,7}/g) ?? []).map(Number).filter((n) => n >= 3000);
  if (!nums.length) return null;
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  return max > min ? { min, max } : { min };
}

export function schemaEmploymentType(text: string | null): string {
  const t = (text ?? "").toLowerCase();
  if (/part|พาร์ท|ชั่วคราว/.test(t)) return "PART_TIME";
  if (/สัญญา|contract/.test(t)) return "CONTRACTOR";
  if (/ฝึกงาน|intern/.test(t)) return "INTERN";
  return "FULL_TIME";
}

/** Split CATS's free-text description into paragraphs/bullets for display. */
export function descriptionLines(description: string | null): string[] {
  if (!description) return [];
  return description
    .split(/\r?\n/)
    .map((l) => l.replace(/^[\s•\-*·]+|\s+$/g, ""))
    .filter(Boolean);
}

export interface JobGroup {
  key: string;
  title: string;
  category: string;
  urgent: boolean;
  jobs: JobPosting[];
  latest: string;
}

/** CATS creates one job per branch; on the list we show one card per role with its branches. */
export function groupJobs(jobs: JobPosting[]): JobGroup[] {
  const map = new Map<string, JobGroup>();
  for (const j of jobs) {
    const key = `${j.category}::${j.title.trim().toLowerCase()}`;
    const g = map.get(key);
    if (g) {
      g.jobs.push(j);
      g.urgent ||= j.urgent;
      if (j.updatedAt > g.latest) g.latest = j.updatedAt;
    } else {
      map.set(key, { key, title: j.title.trim(), category: j.category, urgent: j.urgent, jobs: [j], latest: j.updatedAt });
    }
  }
  return [...map.values()].sort(
    (a, b) => Number(b.urgent) - Number(a.urgent) || b.jobs.length - a.jobs.length || b.latest.localeCompare(a.latest)
  );
}
