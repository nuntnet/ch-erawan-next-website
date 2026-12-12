"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, Paperclip, X, MessageCircle } from "lucide-react";
import { EDUCATION_LEVELS_LIST, RESUME_ACCEPT, RESUME_MAX_BYTES } from "@/lib/application-constants";

interface Props {
  /** Apply to a specific posting (CATS job id). Omit for a general application. */
  jobId?: string;
  jobTitle?: string;
  /** Branch keys the job is open at; >1 shows a picker. For general applications: every branch. */
  branchOptions: { key: string; label: string }[];
  defaultBranch?: string;
  defaultPosition?: string;
  hrLineUrl: string;
  hrLineId: string;
}

const field =
  "h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-[15px] text-[#0F172A] outline-none transition placeholder:text-gray-400 focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 aria-[invalid=true]:border-[#C8102E]";
const label = "mb-1.5 block text-sm font-medium text-[#0F172A]";

const FIELD_MSG: Record<string, string> = {
  name: "กรุณากรอกชื่อ-นามสกุล",
  phone: "กรุณากรอกเบอร์มือถือ 10 หลัก เช่น 0812345678",
  age: "อายุต้องอยู่ระหว่าง 15–80 ปี",
  experienceYears: "กรอกเป็นจำนวนปี 0–60",
  email: "รูปแบบอีเมลไม่ถูกต้อง",
  position: "กรุณาระบุตำแหน่งที่สนใจ",
  consent: "กรุณายอมรับนโยบายความเป็นส่วนตัวก่อนส่งใบสมัคร",
  resume: "ไฟล์ไม่ถูกต้อง",
};

export function ApplicationForm({ jobId, jobTitle, branchOptions, defaultBranch, defaultPosition, hrLineUrl, hrLineId }: Props) {
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const [file, setFile] = useState<File | null>(null);
  const startedAt = useRef(0);
  const doneRef = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const positionInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    startedAt.current = Date.now();
    const fromUrl = new URLSearchParams(window.location.search).get("position");
    if (!jobId && fromUrl && positionInput.current && !positionInput.current.value) {
      positionInput.current.value = fromUrl.slice(0, 150);
    }
  }, [jobId]);

  // Text + inputMode instead of type="number": no spinner, and the mouse wheel can't change the value.
  const digitsOnly = (e: React.FormEvent<HTMLInputElement>) => {
    e.currentTarget.value = e.currentTarget.value.replace(/\D/g, "").slice(0, 2); // filter first, then cap (maxLength would cut "2a5" to "2a")
  };
  const err = (name: string) => (invalid.has(name) ? { "aria-invalid": true as const, "aria-describedby": `${name}-err` } : {});
  const msg = (name: string) =>
    invalid.has(name) ? (
      <p id={`${name}-err`} className="mt-1 text-xs text-[#C8102E]">
        {FIELD_MSG[name] ?? "กรุณาตรวจสอบข้อมูล"}
      </p>
    ) : null;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    fd.set("startedAt", String(startedAt.current));
    if (file) fd.set("resume", file);
    else fd.delete("resume");
    if (!fd.get("consent")) {
      setInvalid(new Set(["consent"]));
      return;
    }
    // Where the applicant came from (utm_source or referrer host) — helps HR measure channels.
    const sp = new URLSearchParams(window.location.search);
    const src = sp.get("utm_source") || (document.referrer ? new URL(document.referrer).hostname : "");
    if (src && !src.endsWith("ch-erawan.com")) fd.set("sourceDetail", src.slice(0, 120));

    setStatus("sending");
    setError(null);
    setInvalid(new Set());
    try {
      const res = await fetch("/api/submit/job-application", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { error?: string; fields?: string[] };
      if (!res.ok) {
        setInvalid(new Set(data.fields ?? []));
        setError(data.error ?? "ส่งใบสมัครไม่สำเร็จ กรุณาลองใหม่");
        setStatus("idle");
        const firstBad = data.fields?.[0];
        if (firstBad) (form.elements.namedItem(firstBad) as HTMLElement | null)?.focus();
        return;
      }
      setStatus("done");
      window.gtag?.("event", "generate_lead", { lead_type: "job_application", job_id: jobId ?? "general" });
      requestAnimationFrame(() => doneRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    } catch {
      setError("เชื่อมต่อไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่");
      setStatus("idle");
    }
  }

  if (status === "done") {
    return (
      <div ref={doneRef} className="rounded-2xl border border-green-200 bg-green-50 p-6 text-center sm:p-8" role="status">
        <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-green-600" aria-hidden />
        <h3 className="text-xl font-bold text-[#0F172A]">ส่งใบสมัครเรียบร้อยแล้ว</h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-gray-600">
          ขอบคุณที่สนใจร่วมงานกับ ช.เอราวัณ กรุ๊ป{jobTitle ? ` ตำแหน่ง ${jobTitle}` : ""} ฝ่ายบุคคลจะติดต่อกลับทางเบอร์โทรที่ให้ไว้
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <a href={hrLineUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-[#06C755] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#05a847]">
            <MessageCircle className="h-4 w-4" aria-hidden /> สอบถาม HR ทาง LINE {hrLineId}
          </a>
          <Link href="/career#jobs" className="inline-flex items-center rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0F172A] hover:border-gray-400">
            ดูตำแหน่งอื่น
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {jobId && <input type="hidden" name="jobId" value={jobId} />}
      {/* honeypot: hidden from people, bots fill it */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {!jobId && (
        <div>
          <label htmlFor="position" className={label}>
            ตำแหน่งที่สนใจ <span className="text-[#C8102E]">*</span>
          </label>
          <input ref={positionInput} id="position" name="position" required maxLength={150} defaultValue={defaultPosition} placeholder="เช่น ที่ปรึกษาการขาย, ช่างยนต์" className={field} {...err("position")} />
          {msg("position")}
        </div>
      )}

      {branchOptions.length > 1 && (
        <div>
          <label htmlFor="branch" className={label}>
            สาขาที่สะดวก{jobId ? <span className="text-[#C8102E]"> *</span> : <span className="font-normal text-gray-400"> (ไม่บังคับ)</span>}
          </label>
          <select id="branch" name="branch" required={!!jobId} defaultValue={defaultBranch ?? ""} className={field}>
            <option value="">{jobId ? "เลือกสาขา" : "สาขาใดก็ได้"}</option>
            {branchOptions.map((b) => (
              <option key={b.key} value={b.key}>
                {b.label}
              </option>
            ))}
          </select>
        </div>
      )}
      {branchOptions.length === 1 && <input type="hidden" name="branch" value={branchOptions[0].key} />}

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="name" className={label}>
            ชื่อ-นามสกุล <span className="text-[#C8102E]">*</span>
          </label>
          <input id="name" name="name" required minLength={2} maxLength={120} autoComplete="name" className={field} {...err("name")} />
          {msg("name")}
        </div>
        <div>
          <label htmlFor="phone" className={label}>
            เบอร์มือถือ <span className="text-[#C8102E]">*</span>
          </label>
          <input id="phone" name="phone" type="tel" inputMode="numeric" required autoComplete="tel" placeholder="08x-xxx-xxxx" className={field} {...err("phone")} />
          {msg("phone")}
        </div>
        <div>
          <label htmlFor="lineId" className={label}>
            LINE ID <span className="font-normal text-gray-400">(ไม่บังคับ)</span>
          </label>
          <input id="lineId" name="lineId" maxLength={60} className={field} />
        </div>
        <div>
          <label htmlFor="email" className={label}>
            อีเมล <span className="font-normal text-gray-400">(ไม่บังคับ)</span>
          </label>
          <input id="email" name="email" type="email" autoComplete="email" className={field} {...err("email")} />
          {msg("email")}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="nickname" className={label}>ชื่อเล่น</label>
            <input id="nickname" name="nickname" maxLength={60} className={field} />
          </div>
          <div>
            <label htmlFor="age" className={label}>อายุ</label>
            <input id="age" name="age" type="text" inputMode="numeric" pattern="[0-9]*" onInput={digitsOnly} autoComplete="off" className={field} {...err("age")} />
            {msg("age")}
          </div>
        </div>
      </div>

      <fieldset className="grid gap-5 border-t border-gray-100 pt-5 sm:grid-cols-2">
        <legend className="mb-1 text-sm font-semibold text-gray-500">ประวัติการศึกษาและการทำงาน (ไม่บังคับ)</legend>
        <div>
          <label htmlFor="educationLevel" className={label}>วุฒิการศึกษาสูงสุด</label>
          <select id="educationLevel" name="educationLevel" defaultValue="" className={field}>
            <option value="">เลือก</option>
            {EDUCATION_LEVELS_LIST.map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="experienceYears" className={label}>ประสบการณ์ทำงาน (ปี)</label>
          <input id="experienceYears" name="experienceYears" type="text" inputMode="numeric" pattern="[0-9]*" onInput={digitsOnly} autoComplete="off" placeholder="0 = จบใหม่" className={field} {...err("experienceYears")} />
          {msg("experienceYears")}
        </div>
        <div>
          <label htmlFor="currentPosition" className={label}>ตำแหน่ง/งานล่าสุด</label>
          <input id="currentPosition" name="currentPosition" maxLength={150} className={field} />
        </div>
        <div>
          <label htmlFor="expectedSalary" className={label}>เงินเดือนที่ต้องการ</label>
          <input id="expectedSalary" name="expectedSalary" maxLength={60} inputMode="numeric" placeholder="เช่น 18,000" className={field} />
        </div>
        <div>
          <label htmlFor="availableFrom" className={label}>เริ่มงานได้</label>
          <select id="availableFrom" name="availableFrom" defaultValue="" className={field}>
            <option value="">เลือก</option>
            <option>ทันที</option>
            <option>ภายใน 2 สัปดาห์</option>
            <option>ภายใน 1 เดือน</option>
            <option>มากกว่า 1 เดือน</option>
          </select>
        </div>
        <div>
          <span className={label}>Resume / ใบสมัคร</span>
          <input
            ref={fileInput}
            id="resume"
            name="resume"
            type="file"
            accept={RESUME_ACCEPT}
            className="sr-only"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          {file ? (
            <div className="flex h-11 items-center gap-2 rounded-xl border border-gray-300 bg-gray-50 px-3 text-sm">
              <Paperclip className="h-4 w-4 shrink-0 text-gray-500" aria-hidden />
              <span className="truncate">{file.name}</span>
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  if (fileInput.current) fileInput.current.value = "";
                }}
                className="ml-auto rounded p-1 text-gray-500 hover:bg-gray-200"
                aria-label="ลบไฟล์"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <label htmlFor="resume" className="flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-gray-300 px-3 text-sm text-gray-600 hover:border-gray-400" {...err("resume")}>
              <Paperclip className="h-4 w-4" aria-hidden /> แนบไฟล์ PDF (ไม่เกิน 4 MB)
            </label>
          )}
          {file && file.size > RESUME_MAX_BYTES && <p className="mt-1 text-xs text-[#C8102E]">ไฟล์ใหญ่เกิน 4 MB</p>}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="coverNote" className={label}>แนะนำตัวสั้น ๆ</label>
          <textarea id="coverNote" name="coverNote" rows={3} maxLength={2000} placeholder="ประสบการณ์ ทักษะ หรือเหตุผลที่สนใจงานนี้" className={`${field} h-auto py-2.5`} />
        </div>
      </fieldset>

      <div>
        <label className="flex items-start gap-3 text-sm text-gray-600">
          <input type="checkbox" name="consent" value="yes" className="mt-0.5 h-4 w-4 shrink-0 accent-[#C8102E]" {...err("consent")} />
          <span>
            ข้าพเจ้ายินยอมให้ ช.เอราวัณ กรุ๊ป เก็บและใช้ข้อมูลในใบสมัครนี้เพื่อพิจารณารับเข้าทำงานและติดต่อกลับ ตาม
            <Link href="/privacy" target="_blank" className="text-[#C8102E] underline">นโยบายความเป็นส่วนตัว</Link>
          </span>
        </label>
        {msg("consent")}
      </div>

      {error && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-[#C8102E]" role="alert">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={status === "sending" || (!!file && file.size > RESUME_MAX_BYTES)}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#C8102E] text-base font-semibold text-white transition hover:bg-[#a00d25] disabled:opacity-60"
      >
        {status === "sending" ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> กำลังส่ง…
          </>
        ) : (
          "ส่งใบสมัคร"
        )}
      </button>
      <p className="text-center text-xs text-gray-400">ใช้เวลาประมาณ 3 นาที · ช่องที่มี * จำเป็นต้องกรอก</p>
    </form>
  );
}
