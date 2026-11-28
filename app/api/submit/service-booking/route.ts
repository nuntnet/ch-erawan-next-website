import { NextRequest, NextResponse } from "next/server";
import { BRANCH_SPS_ID, isRepairBookable } from "@/lib/spsBranches";
import { z } from "zod";
import { Client } from "@notionhq/client";
import { sendAppointmentNotification, resolveBrandFromBranch } from "@/lib/email";
import { sendServiceCheckinNotification } from "@/lib/bola";
import { logSpsCall } from "@/lib/sps-log";

const notion = new Client({ auth: process.env.NOTION_API_KEY });

const SPS_ENDPOINT = process.env.SPS_BASE_URL
  ? `${process.env.SPS_BASE_URL}/servicebooking_form.php`
  : "https://system.ch-erawan.com/sps/servicebooking_form.php";


const schema = z.object({
  customerName: z.string().min(1),
  customerPhone: z.string().min(1),
  customerEmail: z.string().email().optional().or(z.literal("")),
  carModel: z.string().optional(),
  branch: z.string().min(1),
  preferredDate: z.string().min(1),
  preferredTime: z.string().min(1),
  notes: z.string().optional(),
  vehicleRegistration: z.string().optional(),
  serviceType: z.string().optional(),
  mileage: z.string().optional(),
  repairDetails: z.string().optional(),
});

function toSpsDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

function isSunday(isoDate: string): boolean {
  return new Date(isoDate).getDay() === 0;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const data = schema.parse(body);

    if (isSunday(data.preferredDate)) {
      return NextResponse.json(
        { error: "ไม่สามารถจองวันอาทิตย์ได้ ศูนย์บริการปิดทำการ" },
        { status: 400 }
      );
    }

    const branchId = BRANCH_SPS_ID[data.branch];
    // No SPS id (e.g. Lepas): still accept the appointment, but manually — Notion + email/LINE, no SPS push.
    const manual = !branchId;
    if (manual && !isRepairBookable(data.branch)) {
      return NextResponse.json(
        { error: "สาขาที่เลือกไม่รองรับการจองผ่านระบบนี้" },
        { status: 400 }
      );
    }

    // Build SPS form data
    const spsParams = new URLSearchParams();
    if (process.env.SPS_API_KEY) {
      spsParams.set("api_key", process.env.SPS_API_KEY);
    }
    // preferredTime is a 2-hour window like "08:00-10:00" — split into SPS's
    // own start/end fields instead of leaving svb_time2 unused.
    const [timeStart, timeEnd] = data.preferredTime.includes("-")
      ? data.preferredTime.split("-")
      : [data.preferredTime, ""];
    spsParams.set("branch_id", branchId ?? "");
    spsParams.set("svb_date", toSpsDate(data.preferredDate));
    spsParams.set("svb_time", timeStart);
    spsParams.set("svb_time2", timeEnd);
    spsParams.set("sbth_id", "");
    spsParams.set("svb_iscustomer", "n");
    spsParams.set("vehicle_owner_code", "");
    spsParams.set("svb_tabien", data.vehicleRegistration || "");
    spsParams.set("svb_tabien_id", "");
    spsParams.set("svb_model", data.carModel || "");
    spsParams.set("svb_model_id", "");
    spsParams.set("cus_id", "");
    spsParams.set("svb_customer", data.customerName);
    spsParams.set("svb_customer_id", "");
    spsParams.set("svb_tel", data.customerPhone);
    spsParams.set("svb_tel_id", "");
    spsParams.set("svb_tel2", "");
    spsParams.set("svb_mail", data.customerEmail || "");
    spsParams.set("svb_type", data.serviceType || "ซ่อมทั่วไป");
    spsParams.set("svb_typedetail", data.mileage || "");
    spsParams.set("svb_desc", data.repairDetails || "");
    const remarkParts = ["[นัดหมายจากเว็บไซต์]"];
    if (data.notes) remarkParts.push(data.notes);
    spsParams.set("svb_remark", remarkParts.join(" "));
    spsParams.set("svb_appoint", "1"); // 1 = ลูกค้า (customer-initiated)
    spsParams.set("svb_remind", "1"); // 1 = เตือน
    spsParams.set("Submit", "บันทึก");
    spsParams.set("Submit_right", "");
    spsParams.set("svb_id", "");

    // POST to SPS
    let spsSuccess = false;
    let spsStatus: number | undefined;
    let spsResponseBody: string | undefined;
    let spsErrorMessage: string | undefined;
    try {
      if (manual) throw new Error("manual-booking");
      const spsRes = await fetch(SPS_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: spsParams.toString(),
      });
      spsStatus = spsRes.status;
      const html = await spsRes.text();
      spsResponseBody = html;
      spsSuccess = html.includes("ขอขอบคุณสำหรับการนัดหมาย");
      if (!spsSuccess) {
        console.error("[service-booking] SPS did not return success marker");
      }
    } catch (err) {
      spsErrorMessage = err instanceof Error ? err.message : String(err);
      if (!manual) console.error("[service-booking] SPS proxy error:", spsErrorMessage);
    }

    // Fold service details into Notes (appointments DB has no dedicated
    // Service Type / Mileage / Repair Details columns).
    const notesText = [
      data.serviceType ? `ประเภทบริการ: ${data.serviceType}` : "",
      data.mileage ? `เลขไมล์: ${data.mileage}` : "",
      data.repairDetails ? `รายละเอียด/อาการ: ${data.repairDetails}` : "",
      data.notes,
    ].filter(Boolean).join("\n");

    // Also save to Notion as backup — created before the SPS log entry so
    // that log entry can reference back to it (see /admin/sps-log).
    let notionPageId: string | undefined;
    try {
      const page = await notion.pages.create({
        parent: { database_id: process.env.NOTION_APPOINTMENTS_DB_ID! },
        properties: {
          "Customer Name": { title: [{ text: { content: data.customerName } }] },
          Type: { select: { name: "service" } },
          // Always starts pending, same as every other submit route — SPS
          // accepting the API call isn't the same as staff confirming the
          // appointment. Staff advance this manually from /admin/appointments.
          Status: { select: { name: "pending" } },
          "Customer Phone": { phone_number: data.customerPhone },
          ...(data.customerEmail ? { "Customer Email": { email: data.customerEmail } } : {}),
          ...(data.carModel ? { "Car Model": { rich_text: [{ text: { content: data.carModel } }] } } : {}),
          Branch: { rich_text: [{ text: { content: data.branch } }] },
          "Preferred Date": { date: { start: data.preferredDate } },
          "Preferred Time": { rich_text: [{ text: { content: data.preferredTime } }] },
          ...(notesText ? { Notes: { rich_text: [{ text: { content: notesText } }] } } : {}),
          ...(data.vehicleRegistration ? { "Vehicle Registration": { rich_text: [{ text: { content: data.vehicleRegistration } }] } } : {}),
          "Submitted At": { date: { start: new Date().toISOString() } },
        },
      });
      notionPageId = page.id;
    } catch (notionErr) {
      console.error("[service-booking] Notion backup error:", notionErr);
    }

    // Persist the call outcome for /admin/sps-log — redact the shared API
    // key before storing since this log is otherwise just JSON in Turso.
    const loggedPayload = Object.fromEntries(spsParams);
    if (loggedPayload.api_key) loggedPayload.api_key = "[redacted]";
    if (!manual) await logSpsCall({
      branch: data.branch,
      branchId,
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      preferredDate: data.preferredDate,
      preferredTime: data.preferredTime,
      requestPayload: loggedPayload,
      responseStatus: spsStatus,
      responseBody: spsResponseBody,
      success: spsSuccess,
      errorMessage: spsErrorMessage,
      notionPageId,
    });

    // Send email notification
    await sendAppointmentNotification({
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      customerEmail: data.customerEmail || undefined,
      type: "service",
      carModel: data.carModel,
      vehicleRegistration: data.vehicleRegistration,
      branch: data.branch,
      brandSlug: resolveBrandFromBranch(data.branch),
      preferredDate: data.preferredDate,
      preferredTime: data.preferredTime,
      serviceType: data.serviceType,
      mileage: data.mileage,
      repairDetails: data.repairDetails,
      notes: data.notes,
    });

    // Extra LINE notification channel (via Bola), alongside the email above.
    const bolaResult = await sendServiceCheckinNotification({
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      customerEmail: data.customerEmail || undefined,
      carModel: data.carModel,
      vehicleRegistration: data.vehicleRegistration,
      branch: data.branch,
      preferredDate: data.preferredDate,
      preferredTime: data.preferredTime,
      serviceType: data.serviceType,
      mileage: data.mileage,
      repairDetails: data.repairDetails,
      notes: data.notes,
    });
    console.log("[service-booking] Bola LINE notification result:", JSON.stringify(bolaResult));

    if (manual) {
      // Not an SPS failure: this branch is handled by staff from the Notion/email/LINE notification.
      return NextResponse.json({ success: true, spsSuccess: true, manual: true });
    }

    if (!spsSuccess) {
      return NextResponse.json({
        success: true,
        spsSuccess: false,
        message: "บันทึกข้อมูลเรียบร้อย แต่ระบบ SPS อาจยังไม่ได้รับข้อมูล ทีมงานจะติดต่อกลับเพื่อยืนยัน",
      });
    }

    return NextResponse.json({ success: true, spsSuccess: true });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "กรุณากรอกข้อมูลให้ครบถ้วน", issues: err.issues },
        { status: 400 }
      );
    }
    console.error("[service-booking] Error:", err);
    return NextResponse.json(
      { error: "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง" },
      { status: 500 }
    );
  }
}
