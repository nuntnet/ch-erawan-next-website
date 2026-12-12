import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { EDUCATION_LEVELS_LIST, RESUME_MAX_BYTES } from "@/lib/application-constants";
import { getJobPosting } from "@/lib/jobs";
import { jobBranchInfo, resolveJobBranch } from "@/lib/job-branches";
import { checkApplicationRateLimit } from "@/lib/ratelimit";
import { sendJobApplicationEmail } from "@/lib/email";
import { trackEvent } from "@/lib/analytics";
import { canonicalUrl } from "@/lib/site";

export const runtime = "nodejs";
export const maxDuration = 30;

// Public intake for /career. Each application is emailed to the HR inbox that
// CATS already reads (n8n IMAP → CATS ingest-email), the same path as jobbkk /
// jobthai notifications — nothing is stored on this site.

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v ?? "");

// "" from an untouched number input must stay empty, not coerce to 0. An
// out-of-range value is a field error (the form has noValidate), never silently dropped.
const optInt = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().int().min(min).max(max).optional());

const schema = z.object({
  jobId: opt(100),
  position: opt(150), // free text for a general application
  branch: opt(60),
  name: z.string().trim().min(2).max(120),
  nickname: opt(60),
  phone: z
    .string()
    .transform((v) => v.replace(/\D/g, ""))
    .refine((v) => /^0\d{8,9}$/.test(v), "phone"),
  email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "email")
    .transform((v) => v ?? ""),
  lineId: opt(60),
  age: optInt(15, 80),
  educationLevel: z.enum(EDUCATION_LEVELS_LIST).optional().catch(undefined),
  experienceYears: optInt(0, 60),
  currentPosition: opt(150),
  expectedSalary: opt(60),
  availableFrom: opt(60),
  coverNote: opt(2000),
  sourceDetail: opt(120),
  consent: z.literal("yes"),
  // anti-spam
  website: z.string().max(0).optional(), // honeypot — must stay empty
  startedAt: z.coerce.number().optional(),
});

function clientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

function bad(message: string, status = 400, fields?: string[]) {
  return NextResponse.json({ error: message, ...(fields ? { fields } : {}) }, { status });
}

export async function POST(req: NextRequest) {
  if (!(await checkApplicationRateLimit(clientIp(req)))) {
    return bad("ส่งใบสมัครบ่อยเกินไป กรุณาลองใหม่ในอีกสักครู่", 429);
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return bad("ไฟล์ใหญ่เกินไปหรือข้อมูลไม่ถูกต้อง");
  }

  const fields: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string") fields[k] = v;

  const parsed = schema.safeParse(fields);
  if (!parsed.success) {
    const paths = parsed.error.issues.map((i) => String(i.path[0]));
    if (paths.includes("website")) return NextResponse.json({ success: true }); // bot: pretend success
    return bad("กรุณาตรวจสอบข้อมูลอีกครั้ง", 400, paths);
  }
  const data = parsed.data;

  // Bots submit instantly; people take more than a few seconds.
  if (data.startedAt && Date.now() - data.startedAt < 3000) return NextResponse.json({ success: true });

  // Job must exist and still be open; a general application needs a position.
  let position = data.position;
  let jobUrl = canonicalUrl("/career/apply");
  let branchKey = data.branch ? resolveJobBranch(data.branch) : null;
  if (data.jobId) {
    const job = await getJobPosting(data.jobId);
    if (!job) return bad("ไม่พบตำแหน่งงานนี้");
    if (job.status !== "open") return bad("ตำแหน่งนี้ปิดรับสมัครแล้ว");
    position = job.title;
    jobUrl = canonicalUrl(`/career/${job.id}`);
    if (!branchKey || !job.branches.includes(branchKey)) branchKey = job.branches[0] ?? null;
  } else if (!position) {
    return bad("กรุณาระบุตำแหน่งที่สนใจ", 400, ["position"]);
  }
  const branch = branchKey ? jobBranchInfo(branchKey) : null;

  // Résumé (optional). PDF only: the n8n workflow forwards PDF attachments to CATS's AI reader.
  const file = form.get("resume");
  let resume: { filename: string; content: Buffer; contentType: string } | undefined;
  if (file instanceof File && file.size > 0) {
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      return bad("รองรับไฟล์ PDF เท่านั้น", 400, ["resume"]);
    }
    if (file.size > RESUME_MAX_BYTES) return bad("ไฟล์ต้องไม่เกิน 4 MB", 400, ["resume"]);
    const safeName = data.name.replace(/[^\p{L}\p{N}]+/gu, "_").slice(0, 60) || "applicant";
    resume = { filename: `resume-${safeName}.pdf`, content: Buffer.from(await file.arrayBuffer()), contentType: "application/pdf" };
  }

  try {
    await sendJobApplicationEmail({
      position,
      brand: branch?.brand ?? "",
      branchLabel: branch?.label ?? "",
      jobUrl,
      name: data.name,
      nickname: data.nickname,
      phone: data.phone,
      email: data.email,
      lineId: data.lineId,
      age: data.age != null ? String(data.age) : "",
      educationLevel: data.educationLevel ?? "",
      experienceYears: data.experienceYears != null ? String(data.experienceYears) : "",
      currentPosition: data.currentPosition,
      expectedSalary: data.expectedSalary,
      availableFrom: data.availableFrom,
      coverNote: data.coverNote,
      sourceDetail: data.sourceDetail,
      consentAt: new Date().toLocaleString("th-TH", { timeZone: "Asia/Bangkok" }),
      resume,
    });
  } catch (err) {
    console.error("[job-application] email failed:", err);
    return bad("ส่งใบสมัครไม่สำเร็จ กรุณาลองใหม่ หรือติดต่อ HR ทาง LINE @ads1599i", 502);
  }

  void trackEvent("job_application", { path: data.jobId ? `/career/${data.jobId}` : "/career/apply" });
  return NextResponse.json({ success: true });
}
