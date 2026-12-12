import { canonicalUrl, SITE_URL } from "@/lib/site";
import { LOGO_URL, ORGANIZATION_NAME } from "./constants";
import type { JobPosting } from "@/lib/job-types";
import { jobBranchInfo } from "@/lib/job-branches";
import {
  CAREER_BENEFITS,
  descriptionLines,
  employmentTypeText,
  jobSummary,
  parseSalaryRange,
  salaryText,
  schemaEmploymentType,
} from "@/lib/career-content";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** HTML description for Google for Jobs (it requires HTML, and a thin one gets ignored). */
function descriptionHtml(job: JobPosting): string {
  const parts = [`<p>${esc(jobSummary(job))}</p>`];
  const lines = descriptionLines(job.description);
  if (lines.length) parts.push(`<p><strong>รายละเอียดงาน / คุณสมบัติ</strong></p><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`);
  if (job.requirements.length) parts.push(`<p><strong>คุณสมบัติ</strong></p><ul>${job.requirements.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>`);
  parts.push(`<p><strong>เงินเดือน:</strong> ${esc(salaryText(job))} · <strong>ประเภทงาน:</strong> ${esc(employmentTypeText(job))}</p>`);
  parts.push(`<p><strong>สวัสดิการ</strong></p><ul>${CAREER_BENEFITS.flatMap((b) => b.items).map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`);
  return parts.join("");
}

/** schema.org JobPosting — only for OPEN jobs (closed ones must not carry it). */
export function jobPostingJsonLd(job: JobPosting) {
  const salary = parseSalaryRange(job.salary);
  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: descriptionHtml(job),
    identifier: { "@type": "PropertyValue", name: ORGANIZATION_NAME, value: job.id },
    datePosted: job.createdAt,
    employmentType: schemaEmploymentType(job.employmentType),
    directApply: true,
    url: canonicalUrl(`/career/${job.id}`),
    hiringOrganization: {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: ORGANIZATION_NAME,
      sameAs: SITE_URL,
      logo: LOGO_URL,
    },
    jobLocation: job.branches.map((key) => {
      const b = jobBranchInfo(key);
      return {
        "@type": "Place",
        name: b.label,
        address: {
          "@type": "PostalAddress",
          streetAddress: b.address,
          addressLocality: b.locality,
          addressRegion: b.locality,
          ...(b.postalCode ? { postalCode: b.postalCode } : {}),
          addressCountry: "TH",
        },
        ...(b.lat ? { geo: { "@type": "GeoCoordinates", latitude: b.lat, longitude: b.lng } } : {}),
      };
    }),
    ...(salary
      ? {
          baseSalary: {
            "@type": "MonetaryAmount",
            currency: "THB",
            value: {
              "@type": "QuantitativeValue",
              ...(salary.max ? { minValue: salary.min, maxValue: salary.max } : { value: salary.min }),
              unitText: "MONTH",
            },
          },
        }
      : {}),
    ...(job.requirements.length ? { qualifications: job.requirements.join(", ") } : {}),
    jobBenefits: CAREER_BENEFITS.flatMap((b) => b.items).join(", "),
  };
}
