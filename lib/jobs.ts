import { drizzle } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import { jobPostings } from "@/lib/db/schema";
import { desc, eq } from "drizzle-orm";
import { resolveJobBranch } from "@/lib/job-branches";

export function getJobsDb() {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) return null;
  const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  return drizzle(client);
}

export {
  JOB_CATEGORIES,
  JOB_STATUSES,
  JOB_CATEGORY_LABELS,
  HQ_BRANCH_KEY,
  type JobCategory,
  type JobStatus,
  type JobPostingInput,
  type JobPosting,
} from "@/lib/job-types";
import type { JobPostingInput, JobPosting, JobStatus } from "@/lib/job-types";

function toRow(job: JobPostingInput, now: Date) {
  return {
    id: job.externalId,
    title: job.title,
    code: job.code ?? null,
    category: job.category,
    branches: JSON.stringify(job.branches),
    salary: job.salary ?? null,
    employmentType: job.employmentType ?? null,
    requirements: job.requirements ? JSON.stringify(job.requirements) : null,
    description: job.description ?? null,
    urgent: job.urgent ?? false,
    status: job.status,
    source: "cats",
    updatedAt: now,
  };
}

/** Upsert a job posting (create if new externalId, otherwise full replace). */
export async function upsertJobPosting(job: JobPostingInput) {
  const db = getJobsDb();
  if (!db) throw new Error("Turso not configured");
  const now = new Date();
  const row = toRow(job, now);
  await db
    .insert(jobPostings)
    .values({ ...row, createdAt: now })
    .onConflictDoUpdate({ target: jobPostings.id, set: row });
}

/** Lightweight status-only update — used for a bare open/close toggle. */
export async function setJobPostingStatus(externalId: string, status: JobStatus) {
  const db = getJobsDb();
  if (!db) throw new Error("Turso not configured");
  const result = await db
    .update(jobPostings)
    .set({ status, updatedAt: new Date() })
    .where(eq(jobPostings.id, externalId))
    .returning({ id: jobPostings.id });
  return result.length > 0;
}

function parseList(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

/** Rows written before branch keys were unified may hold legacy codes — normalize on read. */
function normalizeBranches(raw: string[]): string[] {
  const out: string[] = [];
  for (const code of raw) {
    const key = resolveJobBranch(code) ?? code;
    if (!out.includes(key)) out.push(key);
  }
  return out;
}

function toIso(d: Date | null | undefined): string {
  return d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString() : new Date(0).toISOString();
}

function fromRow(r: typeof jobPostings.$inferSelect): JobPosting {
  return {
    id: r.id,
    title: r.title,
    code: r.code,
    category: r.category,
    branches: normalizeBranches(parseList(r.branches)),
    salary: r.salary,
    employmentType: r.employmentType,
    requirements: parseList(r.requirements),
    description: r.description,
    urgent: r.urgent,
    status: r.status,
    createdAt: toIso(r.createdAt),
    updatedAt: toIso(r.updatedAt),
  };
}

/** Open postings only — what the public career page renders. Urgent first, then newest. */
export async function listOpenJobPostings(): Promise<JobPosting[]> {
  const db = getJobsDb();
  if (!db) return [];
  const rows = await db
    .select()
    .from(jobPostings)
    .where(eq(jobPostings.status, "open"))
    .orderBy(desc(jobPostings.urgent), desc(jobPostings.updatedAt));
  return rows.map(fromRow);
}

/** One posting by id, any status (the detail page shows "closed" instead of 404ing). */
export async function getJobPosting(id: string): Promise<JobPosting | null> {
  const db = getJobsDb();
  if (!db) return null;
  const rows = await db.select().from(jobPostings).where(eq(jobPostings.id, id)).limit(1);
  return rows[0] ? fromRow(rows[0]) : null;
}

/** All postings regardless of status — for CATS-side verification / admin. */
export async function listAllJobPostings(): Promise<JobPosting[]> {
  const db = getJobsDb();
  if (!db) return [];
  const rows = await db.select().from(jobPostings);
  return rows.map(fromRow);
}
