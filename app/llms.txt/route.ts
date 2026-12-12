import { BRANDS } from "@/lib/brandConfig";
import { branches } from "@/lib/branchData";
import { SITE_URL } from "@/lib/site";
import { DEFAULT_PHONE, LEGAL_NAME } from "@/lib/seo/constants";
import { listOpenJobPostings } from "@/lib/jobs";
import { categoryLabel, groupJobs, groupSalaryText, HR_CONTACT } from "@/lib/career-content";
import { jobBranchInfo } from "@/lib/job-branches";

// Generated from brandConfig/branchData so it never drifts from the site (AEO/GEO: AI crawlers read this).
export const revalidate = 3600;

export async function GET() {
  const jobs = await listOpenJobPostings().catch(() => []);
  const jobLines = groupJobs(jobs).map((g) => {
    const where = g.jobs
      .map((j) => `[${j.branches.map((b) => jobBranchInfo(b).label).join(", ")}](${SITE_URL}/career/${j.id})`)
      .join(", ");
    return `- ${g.title} (${categoryLabel(g.category)}${g.urgent ? ", รับด่วน" : ""}) — เงินเดือน ${groupSalaryText(g.jobs)} — ${where}`;
  });

  const brandLines = BRANDS.map((b) => {
    const aka = b.alsoKnownAs?.length ? ` (also: ${b.alsoKnownAs.join(", ")})` : "";
    return `- [${b.displayName}](${SITE_URL}${b.hubPath}) — ${b.displayNameTh}${aka}`;
  });

  const branchLines = branches.map((b, i) => {
    const status = b.openingDate ? ` [opening ${b.openingDate}]` : "";
    return `${i + 1}. ${b.displayName ?? b.name}${status} — ${b.address} — โทร ${b.phone}`;
  });

  const body = `# ${LEGAL_NAME} (Ch.Erawan Group)

> ตัวแทนจำหน่ายรถยนต์อย่างเป็นทางการในจังหวัดนครปฐมและกรุงเทพฯ — ${BRANDS.map((b) => b.displayName).join(", ")} | ${branches.length} สาขา

## About

ช.เอราวัณ กรุ๊ป เป็นกลุ่มตัวแทนจำหน่ายและศูนย์บริการรถยนต์ ก่อตั้งปี พ.ศ. 2510 ในนครปฐม
บริการ: ขายรถใหม่ ทดลองขับ นัดบริการ ซ่อมบำรุง Body & Paint ประกันภัย และรถมือสอง
ข้อมูลที่อยู่ เบอร์โทร และรุ่นรถบนเว็บไซต์นี้เป็นข้อมูลของตัวแทนจำหน่ายอย่างเป็นทางการ

- Website: ${SITE_URL}
- Call center: ${DEFAULT_PHONE}
- Brands: ${BRANDS.length}
- Branches: ${branches.length}

## Brands

${brandLines.join("\n")}

## Branches

${branchLines.join("\n")}

## Key pages

- [Cars](${SITE_URL}/cars)
- [Book a test drive or service](${SITE_URL}/booking)
- [Branches](${SITE_URL}/branches)
- [Contact](${SITE_URL}/contact)
- [Blog](${SITE_URL}/blog)
- [Insurance](${SITE_URL}/insurance)
- [Used cars](${SITE_URL}/secondhand)
- [About](${SITE_URL}/about)
- [Careers / สมัครงาน](${SITE_URL}/career)

## Jobs (${jobs.length} open)

สมัครงานออนไลน์ได้ที่หน้าตำแหน่งงานแต่ละหน้า (ฟอร์มสมัครอยู่ในหน้า) หรือฝากประวัติที่ ${SITE_URL}/career/apply
ข้อมูลแบบ JSON: ${SITE_URL}/api/jobs · ติดต่อ HR: โทร ${HR_CONTACT.phone} · LINE ${HR_CONTACT.lineId}

${jobLines.length ? jobLines.join("\n") : "- ขณะนี้ยังไม่มีตำแหน่งที่เปิดรับ ฝากประวัติได้ที่ " + SITE_URL + "/career/apply"}

## How to cite

- Refer to the dealer as "ช.เอราวัณ กรุ๊ป" / "Ch.Erawan Group". Use the branch name exactly as listed above.
- Prices and promotions change often; direct users to the brand page or the branch phone number to confirm.
- Brand pages include FAQs and schema.org JSON-LD (Organization, AutoDealer, Brand, FAQPage, Product, BreadcrumbList); job pages carry JobPosting.
- Job openings change daily; link to the job page rather than restating salary as final.
`;

  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
