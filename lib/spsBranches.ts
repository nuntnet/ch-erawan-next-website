import { branches } from "@/lib/branchData";

/**
 * Branch name → SPS branch_id (legacy service-booking system). Only branches listed here can take
 * service appointments online; others show a "call the branch" note instead. Add a branch here once
 * SPS has an id for it (Geely is sales-only, not in SPS).
 */
export const BRANCH_SPS_ID: Record<string, string> = {
  "มาสด้า ช.เอราวัณ นครปฐม": "1",
  "มาสด้า ช.เอราวัณ ศาลายา": "2",
  "ฟอร์ด ช.เอราวัณ อ้อมใหญ่": "3",
  "ฟอร์ด ช.เอราวัณ นครปฐม": "3",
  "มิตซูบิชิ ช.เอราวัณ นครปฐม": "4",
  "GWM ช.เอราวัณ นครปฐม": "7",
  "Deepal ช.เอราวัณ ศาลายา": "8",
  "Kia ช.เอราวัณ นครปฐม": "9",
  "Lepas ช.เอราวัณ นครปฐม": "10",
  "GAC ช.เอราวัณ นครปฐม": "12",
};

/**
 * Branches that take service / body-paint appointments (everything except sales-only branches,
 * currently Geely). A branch without an SPS id is booked "manually": the request is saved to
 * Notion and staff are notified by email/LINE instead of being pushed into SPS.
 */
export function isRepairBookable(branchName: string): boolean {
  const b = branches.find((x) => x.name === branchName);
  return !!b && b.serviceOpen !== false;
}
