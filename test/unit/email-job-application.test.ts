import { describe, it, expect, vi, afterEach } from "vitest";
import { sendJobApplicationEmail, jobApplicationRecipient, smtpSender, type JobApplicationEmailPayload } from "@/lib/email";

const payload: JobApplicationEmailPayload = {
  position: "ที่ปรึกษาการขาย", brand: "Mazda", branchLabel: "Mazda นครปฐม", jobUrl: "https://www.ch-erawan.com/career/x",
  name: "สมชาย ใจดี", nickname: "", phone: "0812345678", email: "a@b.co", lineId: "", age: "", educationLevel: "",
  experienceYears: "", currentPosition: "", expectedSalary: "", availableFrom: "", coverNote: "", sourceDetail: "",
  consentAt: "12/12/2569", resume: { filename: "resume.pdf", content: Buffer.from("%PDF"), contentType: "application/pdf" },
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("sendJobApplicationEmail", () => {
  it("falls back to Resend (PDF attached, reply-to applicant) when SMTP isn't configured", async () => {
    vi.stubEnv("SMTP_HOST", "");
    vi.stubEnv("RESEND_API_KEY", "re_test");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
    await expect(sendJobApplicationEmail(payload)).resolves.toBe("resend");
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]!.body));
    expect(body.to).toBe("hr@ch-erawan.com");
    expect(body.reply_to).toBe("a@b.co");
    expect(body.subject).toContain("Mazda นครปฐม");
    expect(body.attachments).toEqual([{ filename: "resume.pdf", content: Buffer.from("%PDF").toString("base64") }]);
  });

  it("prefers SMTP (Zimbra) over Resend when both are configured", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("SMTP_HOST", "mail.example.com");
    vi.stubEnv("SMTP_USER", "noreply@example.com");
    vi.stubEnv("SMTP_PASS", "x");
    const sendMail = vi.fn(async () => ({}));
    const nodemailer = (await import("nodemailer")).default;
    vi.spyOn(nodemailer, "createTransport").mockReturnValue({ sendMail } as never);
    const fetchMock = vi.spyOn(globalThis, "fetch");
    await expect(sendJobApplicationEmail(payload)).resolves.toBe("smtp");
    expect(fetchMock).not.toHaveBeenCalled();
    const mail = (sendMail.mock.calls[0] as unknown as [Record<string, unknown>])[0];
    expect(mail.from).toEqual({ name: "ช.เอราวัณ กรุ๊ป", address: "noreply@example.com" });
    expect(mail.replyTo).toBe("a@b.co");
    expect((mail.attachments as { filename: string }[])[0].filename).toBe("resume.pdf");
  });

  it("recipient is configurable", () => {
    vi.stubEnv("CAREER_APPLICATION_EMAIL", " jobs@example.com ");
    expect(jobApplicationRecipient()).toBe("jobs@example.com");
  });

  it("throws when no provider is configured, so the form never fakes success", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("SMTP_HOST", "");
    await expect(sendJobApplicationEmail(payload)).rejects.toThrow();
  });
});

describe("smtpSender", () => {
  afterEach(() => vi.unstubAllEnvs());
  const cases: [string, string, { name: string; address: string }][] = [
    ["ช.เอราวัณ กรุ๊ป <noreply@ch-erawan.com>", "noreply", { name: "ช.เอราวัณ กรุ๊ป", address: "noreply@ch-erawan.com" }],
    ['"ช.เอราวัณ กรุ๊ป <noreply@ch-erawan.com>"', "", { name: "ช.เอราวัณ กรุ๊ป", address: "noreply@ch-erawan.com" }],
    ["noreply@ch-erawan.com", "", { name: "ช.เอราวัณ กรุ๊ป", address: "noreply@ch-erawan.com" }],
    ["ฝ่ายบุคคล", "noreply@ch-erawan.com", { name: "ฝ่ายบุคคล", address: "noreply@ch-erawan.com" }],
    ["", "noreply@ch-erawan.com", { name: "ช.เอราวัณ กรุ๊ป", address: "noreply@ch-erawan.com" }],
  ];
  it.each(cases)("SMTP_FROM=%j SMTP_USER=%j", (from, user, expected) => {
    vi.stubEnv("SMTP_FROM", from);
    vi.stubEnv("SMTP_USER", user);
    expect(smtpSender()).toEqual(expected);
  });
  it("throws when neither has an email address (would become MAILER-DAEMON)", () => {
    vi.stubEnv("SMTP_FROM", "ช.เอราวัณ กรุ๊ป");
    vi.stubEnv("SMTP_USER", "noreply");
    expect(() => smtpSender()).toThrow(/SMTP_FROM/);
  });
});
