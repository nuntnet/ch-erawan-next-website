import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createClient } from "@libsql/client";
import { NextRequest } from "next/server";
import { makeRequest, jsonBody } from "../helpers/integration-utils";

// Real SQLite file DB (libsql) so the SQL actually runs — never the shared Turso DB.
const dir = mkdtempSync(path.join(tmpdir(), "career-cats-"));
const dbUrl = `file:${path.join(dir, "test.db")}`;

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ trackEvent: vi.fn(async () => {}) }));
// Real email builder, mocked transport: capture what would reach the HR inbox.
const sendJobApplicationEmail = vi.hoisted(() => vi.fn(async (_p: unknown) => "resend" as const));
vi.mock("@/lib/email", async (orig) => ({ ...(await orig<typeof import("@/lib/email")>()), sendJobApplicationEmail }));

import { POST as jobsPOST, PATCH as jobsPATCH } from "@/app/api/cats/jobs/route";
import { POST as applyPOST } from "@/app/api/submit/job-application/route";
import { buildJobApplicationEmail, type JobApplicationEmailPayload } from "@/lib/email";

const SECRET = "test-secret-0123456789";
const auth = { authorization: `Bearer ${SECRET}` };

function applyRequest(fields: Record<string, string>, file?: File) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  if (file) fd.set("resume", file);
  return new NextRequest("http://localhost:3000/api/submit/job-application", { method: "POST", body: fd });
}

const baseApplicant = { name: "สมชาย ใจดี", phone: "081-234-5678", consent: "yes", startedAt: String(Date.now() - 60_000) };

beforeAll(async () => {
  vi.stubEnv("TURSO_DATABASE_URL", dbUrl);
  vi.stubEnv("CATS_SYNC_SECRET", SECRET);
  const c = createClient({ url: dbUrl });
  await c.execute(`CREATE TABLE job_postings (
    id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, code TEXT, category TEXT NOT NULL,
    branches TEXT NOT NULL, salary TEXT, employment_type TEXT, requirements TEXT, description TEXT,
    urgent INTEGER DEFAULT 0 NOT NULL, status TEXT DEFAULT 'open' NOT NULL, source TEXT DEFAULT 'cats' NOT NULL,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
  c.close();
});

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("TURSO_DATABASE_URL", dbUrl);
  vi.stubEnv("CATS_SYNC_SECRET", SECRET);
});

afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

describe("CATS job push — branches from branchData", () => {
  it("accepts new-brand branches and legacy codes, stores canonical ids", async () => {
    const res = await jobsPOST(
      makeRequest("/api/cats/jobs", {
        method: "POST",
        headers: auth,
        body: {
          jobs: [
            { externalId: "job-gac", title: "ที่ปรึกษาการขาย", category: "sales", branches: ["gac-nakhonpathom"], status: "open" },
            { externalId: "job-mazda", title: "ช่างสี", category: "service", branches: ["mazda_npt"], status: "open" },
          ],
        },
      })
    );
    expect(await jsonBody(res)).toMatchObject({ ok: true, upserted: ["job-gac", "job-mazda"] });

    const { getJobPosting } = await import("@/lib/jobs");
    expect((await getJobPosting("job-mazda"))?.branches).toEqual(["mazda-nakhonpathom"]);
  });

  it("rejects an unknown branch and lists valid codes", async () => {
    const res = await jobsPOST(
      makeRequest("/api/cats/jobs", {
        method: "POST",
        headers: auth,
        body: { externalId: "job-x", title: "x", category: "sales", branches: ["nissan_npt"], status: "open" },
      })
    );
    const body = (await jsonBody(res)) as { ok: boolean; errors: { issues: { message: string }[] }[] };
    expect(body.ok).toBe(false);
    expect(body.errors[0].issues[0].message).toContain("gac-nakhonpathom");
  });

  it("requires the secret", async () => {
    const res = await jobsPOST(makeRequest("/api/cats/jobs", { method: "POST", body: {} }));
    expect(res.status).toBe(401);
  });
});

describe("application form → HR inbox email (the path CATS already ingests)", () => {
  const lastPayload = () => sendJobApplicationEmail.mock.calls.at(-1)![0] as unknown as JobApplicationEmailPayload;

  it("emails an application for an open job with brand, branch and the PDF résumé", async () => {
    const file = new File([new Uint8Array([37, 80, 68, 70])], "my cv.pdf", { type: "application/pdf" });
    const res = await applyPOST(applyRequest({ ...baseApplicant, jobId: "job-gac", educationLevel: "ปริญญาตรี" }, file));
    expect(res.status).toBe(200);
    expect(await jsonBody(res)).toEqual({ success: true });

    const p = lastPayload();
    expect(p).toMatchObject({
      position: "ที่ปรึกษาการขาย",
      brand: "GAC",
      branchLabel: "GAC นครปฐม",
      name: "สมชาย ใจดี",
      phone: "0812345678",
      educationLevel: "ปริญญาตรี",
      age: "",
      experienceYears: "",
    });
    expect(p.jobUrl).toMatch(/\/career\/job-gac$/);
    expect(p.resume?.contentType).toBe("application/pdf");
    expect(p.resume?.filename).toMatch(/\.pdf$/);

    // Subject carries brand + position so CATS can match the brand and the open job.
    const { subject, text } = buildJobApplicationEmail(p);
    expect(subject).toBe("สมัครงาน: ที่ปรึกษาการขาย - GAC นครปฐม - สมชาย ใจดี (เว็บไซต์ ch-erawan.com)");
    // every field present, "" when empty
    expect(text).toContain("อายุ: \n");
    expect(text).toContain("LINE ID: ");
  });

  it("uses the job's branch even if the form sends another", async () => {
    await applyPOST(applyRequest({ ...baseApplicant, jobId: "job-gac", branch: "ford-omyai" }));
    expect(lastPayload().branchLabel).toBe("GAC นครปฐม");
  });

  it("refuses a closed job", async () => {
    await jobsPATCH(makeRequest("/api/cats/jobs", { method: "PATCH", headers: auth, body: { externalId: "job-mazda", status: "closed" } }));
    const res = await applyPOST(applyRequest({ ...baseApplicant, jobId: "job-mazda" }));
    expect(res.status).toBe(400);
  });

  it("emails a general application with a free-text position and optional branch", async () => {
    const res = await applyPOST(applyRequest({ ...baseApplicant, position: "ช่างยนต์", branch: "hq", age: "", experienceYears: "" }));
    expect(res.status).toBe(200);
    expect(lastPayload()).toMatchObject({ position: "ช่างยนต์", brand: "", branchLabel: "สำนักงานใหญ่", age: "", experienceYears: "" });
  });

  it("passes a valid age and experience through to the email", async () => {
    await applyPOST(applyRequest({ ...baseApplicant, position: "x", age: "25", experienceYears: "0" }));
    expect(lastPayload()).toMatchObject({ age: "25", experienceYears: "0" });
  });

  it("flags an out-of-range age instead of silently dropping it", async () => {
    const res = await applyPOST(applyRequest({ ...baseApplicant, position: "x", age: "2" }));
    expect(res.status).toBe(400);
    expect(((await jsonBody(res)) as { fields: string[] }).fields).toEqual(["age"]);
  });

  it("rejects a non-PDF résumé", async () => {
    const doc = new File(["x"], "cv.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
    const res = await applyPOST(applyRequest({ ...baseApplicant, position: "x" }, doc));
    expect(res.status).toBe(400);
    expect(((await jsonBody(res)) as { fields: string[] }).fields).toEqual(["resume"]);
  });

  it("validates required fields and consent", async () => {
    const res = await applyPOST(applyRequest({ name: "ก", phone: "123", consent: "no", position: "x" }));
    expect(res.status).toBe(400);
    const body = (await jsonBody(res)) as { fields: string[] };
    expect(body.fields).toEqual(expect.arrayContaining(["name", "phone", "consent"]));
  });

  it("silently drops bots (honeypot filled) without sending email", async () => {
    sendJobApplicationEmail.mockClear();
    const res = await applyPOST(applyRequest({ ...baseApplicant, position: "x", website: "spam" }));
    expect(await jsonBody(res)).toEqual({ success: true });
    expect(sendJobApplicationEmail).not.toHaveBeenCalled();
  });

  it("reports failure (not success) when no email provider delivered it", async () => {
    sendJobApplicationEmail.mockRejectedValueOnce(new Error("no provider"));
    const res = await applyPOST(applyRequest({ ...baseApplicant, position: "x" }));
    expect(res.status).toBe(502);
  });
});
