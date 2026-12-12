import nodemailer from "nodemailer";
import { BRANDS, type BrandSlug } from "@/lib/brandConfig";
import { getNotifyEmailForBrand as getNotifyEmailFromNotion } from "@/lib/notion";

const TYPE_LABELS: Record<string, string> = {
  test_drive: "ทดลองขับ",
  service: "เข้าศูนย์บริการ",
  body_paint: "แจ้งซ่อมตัวถัง/สี",
  insurance_quote: "ขอใบเสนอราคาประกัน",
};

const BRANCH_BRAND_MAP: Record<string, BrandSlug> = {
  "มาสด้า ช.เอราวัณ นครปฐม": "mazda",
  "มาสด้า ช.เอราวัณ ศาลายา": "mazda",
  "Deepal ช.เอราวัณ ศาลายา": "deepal",
  "ฟอร์ด ช.เอราวัณ อ้อมใหญ่": "ford",
  "ฟอร์ด ช.เอราวัณ นครปฐม": "ford",
  "มิตซูบิชิ ช.เอราวัณ นครปฐม": "mitsubishi",
  "GWM ช.เอราวัณ นครปฐม": "gwm",
  "Kia ช.เอราวัณ นครปฐม": "kia",
  "GEELY ช.เอราวัณ รัชดา": "geely",
  "Lepas ช.เอราวัณ นครปฐม": "lepas",
  "GAC ช.เอราวัณ นครปฐม": "gac",
};

async function resolveNotifyEmail(brandSlug?: BrandSlug): Promise<string | undefined> {
  if (brandSlug) {
    const notionEmail = await getNotifyEmailFromNotion(brandSlug);
    if (notionEmail) return notionEmail;
  }
  return process.env.APPOINTMENT_NOTIFY_EMAIL;
}

export function resolveBrandFromBranch(branch?: string): BrandSlug | undefined {
  if (!branch) return undefined;
  return BRANCH_BRAND_MAP[branch];
}

export interface AppointmentEmailPayload {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  type: string;
  carModel?: string;
  vehicleRegistration?: string;
  branch?: string;
  brandSlug?: BrandSlug;
  preferredDate?: string;
  preferredTime?: string;
  serviceType?: string;
  mileage?: string;
  repairDetails?: string;
  notes?: string;
  damagePhotoUrls?: string[];
  insuranceDocUrls?: string[];
}

function buildPlainTextBody(data: AppointmentEmailPayload): string {
  const lines = [
    "มีการนัดหมายใหม่จากเว็บไซต์ ช.เอราวัณ กรุ๊ป",
    "",
    `ประเภท: ${TYPE_LABELS[data.type] ?? data.type}`,
    `ชื่อลูกค้า: ${data.customerName}`,
    `เบอร์โทร: ${data.customerPhone}`,
    // Every field below always renders — "" when a booking type doesn't
    // collect it — so the email format is fixed/predictable regardless of type.
    `อีเมล: ${data.customerEmail ?? ""}`,
    `รุ่นรถ: ${data.carModel ?? ""}`,
    `ทะเบียนรถ: ${data.vehicleRegistration ?? ""}`,
    `สาขา: ${data.branch ?? ""}`,
    `วันที่ต้องการ: ${data.preferredDate ?? ""}`,
    `เวลา: ${data.preferredTime ?? ""}`,
    `ประเภทบริการ: ${data.serviceType ?? ""}`,
    `เลขไมล์: ${data.mileage ?? ""}`,
    `รายละเอียด/อาการ: ${data.repairDetails ?? ""}`,
    `หมายเหตุ: ${data.notes ?? ""}`,
  ];
  if (data.damagePhotoUrls?.length) lines.push("", "รูปความเสียหาย:", ...data.damagePhotoUrls);
  if (data.insuranceDocUrls?.length) lines.push("", "เอกสารแนบ/ประกัน:", ...data.insuranceDocUrls);
  lines.push("", "กรุณาติดต่อลูกค้าภายใน 24 ชั่วโมง");
  return lines.join("\n");
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** HTML version with inline photo thumbnails — only built when there's something to attach,
 * so a normal test_drive/service booking email stays plain text. */
function buildAppointmentHtmlBody(data: AppointmentEmailPayload): string | undefined {
  if (!data.damagePhotoUrls?.length && !data.insuranceDocUrls?.length) return undefined;

  const rows: string[] = [
    `<p>มีการนัดหมายใหม่จากเว็บไซต์ ช.เอราวัณ กรุ๊ป</p>`,
    `<p><b>ประเภท:</b> ${escapeHtml(TYPE_LABELS[data.type] ?? data.type)}<br/>`,
    `<b>ชื่อลูกค้า:</b> ${escapeHtml(data.customerName)}<br/>`,
    `<b>เบอร์โทร:</b> ${escapeHtml(data.customerPhone)}<br/>` +
      // Every field below always renders — "" when a booking type doesn't
      // collect it — so the email format is fixed/predictable regardless of type.
      `<b>อีเมล:</b> ${escapeHtml(data.customerEmail ?? "")}<br/>` +
      `<b>รุ่นรถ:</b> ${escapeHtml(data.carModel ?? "")}<br/>` +
      `<b>ทะเบียนรถ:</b> ${escapeHtml(data.vehicleRegistration ?? "")}<br/>` +
      `<b>สาขา:</b> ${escapeHtml(data.branch ?? "")}<br/>` +
      `<b>วันที่ต้องการ:</b> ${escapeHtml(data.preferredDate ?? "")}<br/>` +
      `<b>เวลา:</b> ${escapeHtml(data.preferredTime ?? "")}<br/>` +
      `<b>ประเภทบริการ:</b> ${escapeHtml(data.serviceType ?? "")}<br/>` +
      `<b>เลขไมล์:</b> ${escapeHtml(data.mileage ?? "")}<br/>` +
      `<b>รายละเอียด/อาการ:</b> ${escapeHtml(data.repairDetails ?? "")}` +
      `</p>`,
    `<p><b>หมายเหตุ:</b><br/>${escapeHtml(data.notes ?? "").replace(/\n/g, "<br/>")}</p>`,
  ];

  if (data.damagePhotoUrls?.length) {
    rows.push(`<p><b>รูปความเสียหาย (${data.damagePhotoUrls.length}):</b></p>`);
    rows.push(
      `<div>${data.damagePhotoUrls
        .map((url) => `<a href="${url}"><img src="${url}" width="160" style="border-radius:8px;margin:0 8px 8px 0" /></a>`)
        .join("")}</div>`
    );
  }
  if (data.insuranceDocUrls?.length) {
    rows.push(`<p><b>เอกสารแนบ/ประกัน (${data.insuranceDocUrls.length}):</b></p>`);
    rows.push(
      `<p>${data.insuranceDocUrls.map((url, i) => `<a href="${url}">เอกสาร ${i + 1}</a>`).join(" · ")}</p>`
    );
  }
  rows.push(`<p>กรุณาติดต่อลูกค้าภายใน 24 ชั่วโมง</p>`);
  return rows.join("\n");
}

export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

interface SendExtras {
  attachments?: EmailAttachment[];
  replyTo?: string;
}

async function sendViaResend(to: string, subject: string, text: string, html?: string, extras: SendExtras = {}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
  if (!apiKey) return false;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to,
      subject,
      text,
      ...(html ? { html } : {}),
      ...(extras.replyTo ? { reply_to: extras.replyTo } : {}),
      ...(extras.attachments?.length
        ? { attachments: extras.attachments.map((a) => ({ filename: a.filename, content: a.content.toString("base64") })) }
        : {}),
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error("[email] Resend failed:", res.status, err);
    return false;
  }
  return true;
}

/**
 * Sender for SMTP. Nodemailer silently drops a From that isn't an email address
 * ("noreply", or a display name alone), and the mail server then shows
 * MAILER-DAEMON as the sender. So always build { name, address } with a real
 * address: the one in SMTP_FROM, else SMTP_USER when it is an email.
 */
export function smtpSender(): { name: string; address: string } {
  const raw = (process.env.SMTP_FROM ?? "").trim().replace(/^["']|["']$/g, "");
  const user = (process.env.SMTP_USER ?? "").trim();
  const emailIn = (v: string) => v.match(/[^\s<>"']+@[^\s<>"']+\.[^\s<>"']+/)?.[0];
  const address = emailIn(raw) ?? emailIn(user);
  if (!address) throw new Error("SMTP sender has no email address: set SMTP_FROM (or SMTP_USER) to e.g. noreply@ch-erawan.com");
  const name = raw.replace(/<[^>]*>/, "").replace(address, "").replace(/["']/g, "").trim() || "ช.เอราวัณ กรุ๊ป";
  return { name, address };
}

async function sendViaSmtp(to: string, subject: string, text: string, html?: string, extras: SendExtras = {}): Promise<boolean> {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return false;

  const transporter = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: smtpSender(),
    to,
    subject,
    text,
    ...(html ? { html } : {}),
    ...(extras.replyTo ? { replyTo: extras.replyTo } : {}),
    ...(extras.attachments?.length
      ? { attachments: extras.attachments.map((a) => ({ filename: a.filename, content: a.content, contentType: a.contentType })) }
      : {}),
  });
  return true;
}

export interface FormNotificationPayload {
  formType: "contact" | "feedback" | "story";
  name: string;
  phone?: string;
  email?: string;
  brandSlug?: BrandSlug;
  fields: Record<string, string>;
}

const FORM_LABELS: Record<string, string> = {
  contact: "ข้อความติดต่อ",
  feedback: "แนะนำ-ติชม",
  story: "รีวิวลูกค้า",
};

function buildFormNotificationBody(data: FormNotificationPayload): string {
  const lines = [
    `มี${FORM_LABELS[data.formType]}ใหม่จากเว็บไซต์ ช.เอราวัณ กรุ๊ป`,
    "",
    `ประเภท: ${FORM_LABELS[data.formType]}`,
    `ชื่อ: ${data.name}`,
  ];
  if (data.phone) lines.push(`เบอร์โทร: ${data.phone}`);
  if (data.email) lines.push(`อีเมล: ${data.email}`);
  for (const [key, value] of Object.entries(data.fields)) {
    if (value) lines.push(`${key}: ${value}`);
  }
  lines.push("", "กรุณาตรวจสอบใน Admin Panel");
  return lines.join("\n");
}

/** Send a password reset link to an admin user. */
export async function sendPasswordResetEmail(
  to: string,
  resetUrl: string
): Promise<{ sent: boolean; channel?: "resend" | "smtp" | "none" }> {
  const subject = "รีเซ็ตรหัสผ่าน — ช.เอราวัณ กรุ๊ป Admin Panel";
  const text = [
    "มีการขอรีเซ็ตรหัสผ่านสำหรับบัญชี Admin Panel ของคุณ",
    "",
    "กดลิงก์ด้านล่างเพื่อตั้งรหัสผ่านใหม่ (ลิงก์มีอายุ 1 ชั่วโมง):",
    resetUrl,
    "",
    "หากคุณไม่ได้เป็นผู้ขอรีเซ็ตรหัสผ่าน กรุณาเพิกเฉยต่ออีเมลนี้",
  ].join("\n");

  try {
    if (await sendViaResend(to, subject, text)) return { sent: true, channel: "resend" };
    if (await sendViaSmtp(to, subject, text)) return { sent: true, channel: "smtp" };
    console.warn("[email] No provider configured — password reset link logged only");
    console.info("[email] Password reset URL for", to, ":", resetUrl);
    return { sent: false, channel: "none" };
  } catch (err) {
    console.error("[email] Failed to send password reset email:", err);
    return { sent: false, channel: "none" };
  }
}

/** Notify admin of a new form submission (contact, feedback, story). */
export async function sendFormNotification(
  data: FormNotificationPayload
): Promise<{ sent: boolean; channel?: "resend" | "smtp" | "none" }> {
  const to = await resolveNotifyEmail(data.brandSlug);
  if (!to) {
    console.warn(`[email] No notify email — skipping ${data.formType} notification`);
    return { sent: false, channel: "none" };
  }

  const subject = `[${FORM_LABELS[data.formType]}] ${data.name}`;
  const text = buildFormNotificationBody(data);

  try {
    if (await sendViaResend(to, subject, text)) return { sent: true, channel: "resend" };
    if (await sendViaSmtp(to, subject, text)) return { sent: true, channel: "smtp" };
    console.warn(`[email] No provider — ${data.formType} notification logged only`);
    return { sent: false, channel: "none" };
  } catch (err) {
    console.error(`[email] Failed to send ${data.formType} notification:`, err);
    return { sent: false, channel: "none" };
  }
}

/**
 * Notify dealer of a new appointment. The Notion Settings per-brand emails
 * are the sales department's own list (test_drive interest only) — every
 * other appointment type (service/body_paint/insurance_quote) goes to a
 * fixed inbox instead (for now), regardless of brand.
 */
export async function sendAppointmentNotification(
  data: AppointmentEmailPayload
): Promise<{ sent: boolean; channel?: "resend" | "smtp" | "none" }> {
  const brandSlug = data.brandSlug ?? resolveBrandFromBranch(data.branch);
  const to =
    data.type === "test_drive"
      ? await resolveNotifyEmail(brandSlug)
      : process.env.NON_SALES_APPOINTMENT_NOTIFY_EMAIL || "nuntawit@ch-erawan.com";
  if (!to) {
    console.warn("[email] No notify email configured — skipping notification");
    return { sent: false, channel: "none" };
  }

  const brandLabel = brandSlug ? BRANDS.find((b) => b.slug === brandSlug)?.displayName : undefined;
  const subject = `[นัดหมายใหม่]${brandLabel ? ` ${brandLabel} —` : ""} ${TYPE_LABELS[data.type] ?? data.type} — ${data.customerName}`;
  const text = buildPlainTextBody(data);
  const html = buildAppointmentHtmlBody(data);

  try {
    if (await sendViaResend(to, subject, text, html)) {
      return { sent: true, channel: "resend" };
    }
    if (await sendViaSmtp(to, subject, text, html)) {
      return { sent: true, channel: "smtp" };
    }
    console.warn("[email] No email provider configured — notification logged only");
    console.info("[email] Would notify:", subject);
    return { sent: false, channel: "none" };
  } catch (err) {
    console.error("[email] Failed to send appointment notification:", err);
    return { sent: false, channel: "none" };
  }
}

// ── Job applications (/career form) ─────────────────────────────────────────
// Sent to the HR inbox that CATS already reads (n8n IMAP → CATS ingest-email →
// Gemini extracts the applicant), so a web application enters CATS through the
// same path as jobbkk/jobthai notifications. Keep the subject shape: CATS picks
// the brand from the subject and the job by matching the position title.

export interface JobApplicationEmailPayload {
  position: string;
  brand: string; // CATS brand name, e.g. "Mazda"; "" for HQ / any branch
  branchLabel: string;
  jobUrl: string;
  name: string;
  nickname: string;
  phone: string;
  email: string;
  lineId: string;
  age: string;
  educationLevel: string;
  experienceYears: string;
  currentPosition: string;
  expectedSalary: string;
  availableFrom: string;
  coverNote: string;
  sourceDetail: string;
  consentAt: string;
  resume?: EmailAttachment;
}

export function jobApplicationRecipient(): string {
  return (process.env.CAREER_APPLICATION_EMAIL || "hr@ch-erawan.com").trim();
}

export function buildJobApplicationEmail(d: JobApplicationEmailPayload): { subject: string; text: string; html: string } {
  // "Mazda" + "Mazda นครปฐม" → "Mazda นครปฐม" (brand name stays first in the subject for CATS's brand match)
  const where = d.branchLabel.startsWith(d.brand) ? d.branchLabel : [d.brand, d.branchLabel].filter(Boolean).join(" ");
  const subject = `สมัครงาน: ${d.position}${where ? ` - ${where}` : ""} - ${d.name} (เว็บไซต์ ch-erawan.com)`;
  // Every field always renders ("" when empty) so the format CATS/Gemini reads never shifts.
  const rows: [string, string][] = [
    ["ตำแหน่งที่สมัคร", d.position],
    ["แบรนด์", d.brand],
    ["สาขา", d.branchLabel],
    ["ชื่อ-นามสกุล", d.name],
    ["ชื่อเล่น", d.nickname],
    ["เบอร์โทร", d.phone],
    ["อีเมล", d.email],
    ["LINE ID", d.lineId],
    ["อายุ", d.age],
    ["วุฒิการศึกษา", d.educationLevel],
    ["ประสบการณ์ทำงาน (ปี)", d.experienceYears],
    ["ตำแหน่ง/งานล่าสุด", d.currentPosition],
    ["เงินเดือนที่ต้องการ", d.expectedSalary],
    ["เริ่มงานได้", d.availableFrom],
    ["แนะนำตัว", d.coverNote],
    ["Resume แนบ", d.resume ? d.resume.filename : ""],
    ["ช่องทาง", d.sourceDetail ? `เว็บไซต์ ch-erawan.com (มาจาก ${d.sourceDetail})` : "เว็บไซต์ ch-erawan.com"],
    ["ประกาศงาน", d.jobUrl],
    ["ยินยอม PDPA เมื่อ", d.consentAt],
  ];
  const text = ["มีผู้สมัครงานใหม่จากเว็บไซต์ ช.เอราวัณ กรุ๊ป", "", ...rows.map(([k, v]) => `${k}: ${v}`)].join("\n");
  const html = [
    `<p>มีผู้สมัครงานใหม่จากเว็บไซต์ ช.เอราวัณ กรุ๊ป</p>`,
    `<table cellpadding="6" style="border-collapse:collapse;font-family:sans-serif;font-size:14px">`,
    ...rows.map(
      ([k, v]) =>
        `<tr><td style="border:1px solid #ddd;background:#f6f6f6;white-space:nowrap"><b>${escapeHtml(k)}</b></td><td style="border:1px solid #ddd">${escapeHtml(v).replace(/\n/g, "<br/>")}</td></tr>`
    ),
    `</table>`,
  ].join("\n");
  return { subject, text, html };
}

/** Throws when no provider delivered it — the form must not report success for a lost application. */
export async function sendJobApplicationEmail(d: JobApplicationEmailPayload): Promise<"resend" | "smtp"> {
  const to = jobApplicationRecipient();
  const { subject, text, html } = buildJobApplicationEmail(d);
  const extras: SendExtras = {
    attachments: d.resume ? [d.resume] : undefined,
    replyTo: d.email || undefined,
  };
  // SMTP (the company's Zimbra) first: the résumé stays on our own mail server,
  // and the sender is the address CATS whitelists. Resend is only a fallback.
  try {
    if (await sendViaSmtp(to, subject, text, html, extras)) return "smtp";
  } catch (err) {
    console.error("[email] SMTP failed for job application, falling back to Resend:", err);
  }
  if (await sendViaResend(to, subject, text, html, extras)) return "resend";
  throw new Error("No email provider delivered the job application");
}
