/** Client-safe job types/constants (no DB imports) — re-exported by lib/jobs.ts. */

export const JOB_CATEGORIES = ["sales", "service", "finance", "support", "mgmt"] as const;
export const JOB_STATUSES = ["open", "closed"] as const;

export type JobCategory = (typeof JOB_CATEGORIES)[number];
export type JobStatus = (typeof JOB_STATUSES)[number];

export const JOB_CATEGORY_LABELS: Record<JobCategory, string> = {
  sales: "ฝ่ายขาย",
  service: "ฝ่ายบริการ/ช่าง",
  finance: "ฝ่ายบัญชี/การเงิน",
  support: "ฝ่ายสนับสนุน",
  mgmt: "ผู้บริหาร",
};

export { HQ_BRANCH_KEY } from "@/lib/job-branches";

export interface JobPostingInput {
  externalId: string;
  title: string;
  code?: string | null;
  category: JobCategory;
  /** Canonical branch keys (branchData id or "hq") — resolve with resolveJobBranch() first. */
  branches: string[];
  salary?: string | null;
  employmentType?: string | null;
  requirements?: string[] | null;
  description?: string | null;
  urgent?: boolean;
  status: JobStatus;
}

export interface JobPosting {
  id: string;
  title: string;
  code: string | null;
  category: string;
  branches: string[];
  salary: string | null;
  employmentType: string | null;
  requirements: string[];
  description: string | null;
  urgent: boolean;
  status: string;
  createdAt: string;
  updatedAt: string;
}
