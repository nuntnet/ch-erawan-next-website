import { NextResponse } from "next/server";
import { listOpenJobPostings } from "@/lib/jobs";
import { jobBranchInfo } from "@/lib/job-branches";
import { categoryLabel, employmentTypeText, salaryText } from "@/lib/career-content";
import { SITE_URL } from "@/lib/site";

// Public, read-only feed of open jobs (no personal data) for AI assistants, agents and job aggregators.
export const revalidate = 300;

export async function GET() {
  const jobs = await listOpenJobPostings().catch(() => []);
  return NextResponse.json(
    {
      employer: "ช.เอราวัณ กรุ๊ป (Ch.Erawan Group)",
      careersPage: `${SITE_URL}/career`,
      generalApplication: `${SITE_URL}/career/apply`,
      count: jobs.length,
      jobs: jobs.map((j) => ({
        id: j.id,
        title: j.title,
        department: categoryLabel(j.category),
        urgent: j.urgent,
        salary: salaryText(j),
        employmentType: employmentTypeText(j),
        locations: j.branches.map((b) => {
          const info = jobBranchInfo(b);
          return { branch: info.label, brand: info.brand, address: info.address };
        }),
        requirements: j.requirements,
        description: j.description,
        datePosted: j.createdAt,
        url: `${SITE_URL}/career/${j.id}`,
        applyUrl: `${SITE_URL}/career/${j.id}#apply`,
      })),
    },
    { headers: { "Access-Control-Allow-Origin": "*" } }
  );
}
