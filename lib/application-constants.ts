// Shared by the application form (client) and /api/submit/job-application (server).
export const EDUCATION_LEVELS_LIST = [
  "ต่ำกว่า ม.3",
  "ม.3",
  "ม.6 / ปวช.",
  "ปวส. / อนุปริญญา",
  "ปริญญาตรี",
  "สูงกว่าปริญญาตรี",
] as const;

// PDF only: the HR inbox → n8n → CATS pipeline forwards PDF attachments to its AI reader.
export const RESUME_ACCEPT = ".pdf,application/pdf";

export const RESUME_MAX_BYTES = 4 * 1024 * 1024; // Vercel functions cap request bodies at ~4.5 MB
