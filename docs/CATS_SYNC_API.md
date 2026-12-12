# CATS Sync API

How the website and **CATS** (the ATS at `cats.ch-erawan.com`, running in
Docker on the internal NAS) work together:

1. **Jobs in**: CATS pushes job postings to `/api/cats/jobs`. `/career` and
   `/career/[id]` render whatever is stored with `status: "open"`.
2. **Applications out by email**: the form on `/career/[id]` and
   `/career/apply` emails each application to the HR inbox (`hr@ch-erawan.com`).
   CATS already reads that inbox for jobbkk / jobthai notifications (n8n IMAP →
   CATS `/api/webhooks/ingest-email` → Gemini). So a web applicant enters CATS
   the same way. No CATS code change is needed, and the website never calls CATS.

```
CATS (NAS) ──POST/PATCH /api/cats/jobs──▶ website ──▶ /career, /career/[id]
applicant ──form──▶ website ──email──▶ hr@ch-erawan.com ──n8n IMAP──▶ CATS ingest-email
```

Also available as an OpenAPI 3.0 spec: [`openapi/cats-sync.yaml`](../openapi/cats-sync.yaml)
— import it into Swagger UI, Postman, or Insomnia for a clickable/testable view.

## Auth

Every request needs:

```
Authorization: Bearer <CATS_SYNC_SECRET>
```

`CATS_SYNC_SECRET` is a shared secret — same value in this site's env vars and
in CATS's outbound-webhook config. Generate one with:

```bash
openssl rand -hex 32
```

Missing/wrong secret → `401 { "error": "Unauthorized" }`. If `CATS_SYNC_SECRET`
isn't set on this site at all, every request 401s (fails closed).

## Endpoints

Base path: `/api/cats/jobs`

### `POST /api/cats/jobs` — create or update job postings

Body is either a single job object, or `{ "jobs": [...] }` for a batch. Existing
postings are matched by `externalId` and fully replaced (upsert) — re-push the
same `externalId` any time a job changes.

**Job object fields:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `externalId` | string | ✅ | CATS's own job id — the upsert key |
| `title` | string | ✅ | |
| `code` | string \| null | – | short code shown as a badge, e.g. `"SC"` |
| `category` | enum | ✅ | `sales` \| `service` \| `finance` \| `support` \| `mgmt` |
| `branches` | string[] | ✅ | one or more branch ids — see [Branch codes](#branch-codes) |
| `salary` | string \| null | – | free text, e.g. `"35,000–60,000 บาท"` |
| `employmentType` | string \| null | – | e.g. `"งานประจำ"` |
| `requirements` | string[] \| null | – | shown as bullet tags on the card |
| `description` | string \| null | – | shown on the job page (one bullet per line) and in the JobPosting schema |
| `urgent` | boolean | – | shows a "ด่วน!" badge |
| `status` | enum | ✅ | `open` \| `closed` — closed postings don't appear on `/career` |

**Example — single job:**

```bash
curl -X POST https://<site>/api/cats/jobs \
  -H "Authorization: Bearer $CATS_SYNC_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "externalId": "cats-1234",
    "title": "ที่ปรึกษาการขาย (Sales Consultant)",
    "code": "SC",
    "category": "sales",
    "branches": ["mazda-nakhonpathom"],
    "salary": "ตามประสบการณ์ + commission",
    "employmentType": "งานประจำ",
    "requirements": ["วุฒิ ปวส. ขึ้นไป", "มีใจรักงานบริการ"],
    "urgent": true,
    "status": "open"
  }'
```

**Example — batch:**

```json
{ "jobs": [ { "externalId": "cats-1", "...": "..." }, { "externalId": "cats-2", "...": "..." } ] }
```

**Response `200`:**

```json
{ "ok": true, "upserted": ["cats-1234"], "errors": [] }
```

If some jobs in a batch fail validation, the valid ones still get written —
check `errors` for the rest:

```json
{
  "ok": false,
  "upserted": ["cats-1"],
  "errors": [{ "externalId": "cats-2", "issues": [ /* zod validation issues */ ] }]
}
```

### `PATCH /api/cats/jobs` — open/close a posting

The lightweight path for "just flip the status" — no need to resend the full
job payload.

```bash
curl -X PATCH https://<site>/api/cats/jobs \
  -H "Authorization: Bearer $CATS_SYNC_SECRET" \
  -H "Content-Type: application/json" \
  -d '{ "externalId": "cats-1234", "status": "closed" }'
```

**Response `200`:** `{ "ok": true }`

**Response `404`** if `externalId` was never pushed via `POST`:
`{ "error": "Unknown externalId — push it via POST first" }`

### `GET /api/cats/jobs` — verification

Returns everything currently stored, regardless of status — for CATS-side
debugging after a push.

```bash
curl https://<site>/api/cats/jobs -H "Authorization: Bearer $CATS_SYNC_SECRET"
```

**Response `200`:** `{ "jobs": [ /* full JobPosting rows, any status */ ] }`

## Branch codes

The website takes branches from **one place**, `lib/branchData.ts` — the same
data `/branches`, `/contact` and booking use. A branch added there is accepted
here and appears on `/career` with no other change.

Set each branch's `careerSiteCode` in CATS (Settings → Brand & Showroom) to the
branch **id**:

| Branch | Code |
|---|---|
| Mazda นครปฐม | `mazda-nakhonpathom` |
| Mazda ศาลายา | `mazda-salaya` |
| Deepal ศาลายา | `deepal-salaya` |
| Ford อ้อมใหญ่ | `ford-omyai` (old `ford-omnoi` still accepted) |
| Mitsubishi นครปฐม | `mitsubishi-nakhonpathom` |
| GWM นครปฐม | `gwm-nakhonpathom` |
| Kia นครปฐม | `kia-nakhonpathom` |
| Lepas นครปฐม | `lepas-nakhonpathom` |
| Geely รัชดา | `geely-ratchada` |
| GAC นครปฐม | `gac-nakhonpathom` |
| สำนักงานใหญ่ | `hq` |

Underscores work in place of hyphens. The v1 codes (`mazda_npt`,
`mazda_salaya`, `deepal_salaya`, `ford_omnoi`, `mitsubishi_npt`, `gwm_npt`,
`kia_sampran`) are still accepted, so nothing in CATS has to change for the
existing seven. An unknown code fails validation for that job and the error
lists every valid code.

## Applications (website → HR inbox → CATS)

`POST /api/submit/job-application` (multipart, the form's endpoint) validates the
form and sends one email per application:

- **To:** `CAREER_APPLICATION_EMAIL` (default `hr@ch-erawan.com`, the inbox n8n reads)
- **From:** `RESEND_FROM_EMAIL`, or `SMTP_FROM` with SMTP
- **Reply-To:** the applicant's email, when given
- **Subject:** `สมัครงาน: {ตำแหน่ง} - {แบรนด์ สาขา} - {ชื่อ} (เว็บไซต์ ch-erawan.com)`.
  CATS matches the brand by name in the subject and the job by title, so the
  position is the exact CATS job title.
- **Body:** an HTML table plus a plain-text copy. Every field is always present
  (`""` when empty): ตำแหน่ง, แบรนด์, สาขา, ชื่อ, ชื่อเล่น, เบอร์โทร, อีเมล,
  LINE ID, อายุ, วุฒิ, ประสบการณ์, งานล่าสุด, เงินเดือนที่ต้องการ, เริ่มงานได้,
  แนะนำตัว, ช่องทาง, ลิงก์ประกาศ, เวลาที่ยินยอม PDPA.
- **Attachment:** the résumé, **PDF only** (≤ 4 MB). The n8n workflow forwards
  only PDF attachments to CATS's AI reader.

If no email provider delivers it, the form shows an error instead of a fake
success. Nothing is stored on the website.

### One-time setup in CATS (settings only, no code)

CATS only ingests mail from senders in **Settings → Automation → Job-post
emails**. Add the website's sender address there (the value of
`RESEND_FROM_EMAIL` / `SMTP_FROM`). Keep `jobbkk` and `jobth` in the list:
once the list is set, the built-in defaults no longer apply.

Brand matching uses CATS brand names (Mazda, Ford, Mitsubishi, GWM, Deepal,
Kia, Lepas, Geely, GAC). An HQ or "any branch" application has no brand in the
subject. CATS then reports it as unmatched and LINE-notifies HR to place it by hand.

## Public endpoints (no auth, no personal data)

- `GET /api/jobs` — JSON feed of open jobs, for AI assistants and job aggregators
- `/llms.txt` — includes the current list of open jobs
- `/career/[id]` — job page with `JobPosting` JSON-LD (Google for Jobs) and the application form
- `POST /api/submit/job-application`: the form's endpoint (multipart). Protected by validation, a honeypot field, a minimum fill time and an Upstash rate limit (5 per 10 minutes per IP, when Upstash is configured). CATS's ingest already dedups by name + phone within 24h

## Behavior notes

- Any successful `POST`/`PATCH` revalidates `/career` and every `/career/[id]` immediately (`revalidatePath`). There is no cache delay.
- `category` is validated against a fixed enum and `branches` against `lib/branchData.ts`. An unknown value fails validation for that job, so it never shows up mislabeled on the site.
- A closed job's page stays reachable for old links, but it shows "ปิดรับสมัครแล้ว", is `noindex`, has no JobPosting schema and doesn't accept applications.
- Storage: a `job_postings` table in this site's own Turso DB (not shared with CATS's database). See `lib/db/schema.ts` and `lib/jobs.ts`. Applications are not stored on the site.
