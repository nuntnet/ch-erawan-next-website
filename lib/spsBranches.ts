/**
 * Branch name → SPS branch_id (legacy service-booking system). Only branches listed here can take
 * service appointments online; others show a "call the branch" note instead. Add a branch here once
 * SPS has an id for it (Geely / Lepas are not in SPS yet).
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
  "GAC ช.เอราวัณ นครปฐม": "12",
};
