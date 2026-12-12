import { describe, it, expect } from "vitest";
import { groupJobs, parseSalaryRange, schemaEmploymentType, descriptionLines } from "@/lib/career-content";
import { jobPostingJsonLd } from "@/lib/seo/job-posting";
import type { JobPosting } from "@/lib/job-types";

const job = (over: Partial<JobPosting>): JobPosting => ({
  id: "j1",
  title: "ที่ปรึกษาการขาย",
  code: null,
  category: "sales",
  branches: ["mazda-nakhonpathom"],
  salary: null,
  employmentType: null,
  requirements: [],
  description: null,
  urgent: false,
  status: "open",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  ...over,
});

describe("parseSalaryRange", () => {
  it("parses ranges and single values, ignores non-numeric text", () => {
    expect(parseSalaryRange("15,000–25,000 บาท")).toEqual({ min: 15000, max: 25000 });
    expect(parseSalaryRange("18000")).toEqual({ min: 18000 });
    expect(parseSalaryRange("ตามประสบการณ์")).toBeNull();
    expect(parseSalaryRange(null)).toBeNull();
  });
});

describe("schemaEmploymentType", () => {
  it("maps Thai labels", () => {
    expect(schemaEmploymentType("งานประจำ")).toBe("FULL_TIME");
    expect(schemaEmploymentType("พาร์ทไทม์")).toBe("PART_TIME");
    expect(schemaEmploymentType(null)).toBe("FULL_TIME");
  });
});

describe("descriptionLines", () => {
  it("splits lines and strips bullets", () => {
    expect(descriptionLines("- วุฒิ ปวส.\n\n• มีใบขับขี่")).toEqual(["วุฒิ ปวส.", "มีใบขับขี่"]);
  });
});

describe("groupJobs", () => {
  it("groups one-job-per-branch postings into one role, urgent first", () => {
    const groups = groupJobs([
      job({ id: "a", branches: ["mazda-nakhonpathom"] }),
      job({ id: "b", branches: ["kia-nakhonpathom"] }),
      job({ id: "c", title: "ช่างสี", category: "service", urgent: true }),
    ]);
    expect(groups.map((g) => [g.title, g.jobs.length])).toEqual([
      ["ช่างสี", 1],
      ["ที่ปรึกษาการขาย", 2],
    ]);
  });
});

describe("jobPostingJsonLd", () => {
  it("builds a Google-for-Jobs JobPosting with location and salary", () => {
    const ld = jobPostingJsonLd(job({ salary: "15,000-20,000", branches: ["gac-nakhonpathom"], description: "<b>ขายรถ</b>" }));
    expect(ld["@type"]).toBe("JobPosting");
    expect(ld.directApply).toBe(true);
    expect(ld.jobLocation[0].address.postalCode).toBe("73000");
    expect(ld.baseSalary?.value).toMatchObject({ minValue: 15000, maxValue: 20000, unitText: "MONTH" });
    expect(ld.description).toContain("&lt;b&gt;ขายรถ&lt;/b&gt;"); // escaped, never raw HTML from CATS
    expect(ld.url).toMatch(/\/career\/j1$/);
  });
});
