"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, Wrench, Shield, CheckCircle, X, FileText, Image as ImageIcon, Phone, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { isValidEmail, EMAIL_ERROR } from "@/lib/form-validation";
import { getBranchContact, branches as branchDirectory, canonicalBranchId } from "@/lib/branchData";
import { BRANDS } from "@/lib/brandConfig";
import BrandLogo from "@/components/BrandLogo";
import { trackGenerateLead } from "@/lib/ga4-events";
import { isRepairBookable } from "@/lib/spsBranches";

type BookingType = "test_drive" | "service" | "body_paint" | "insurance_quote";

// Service and body-paint (repair) bookings exclude sales-only branches.
const isRepairType = (t: BookingType | null | undefined) => t === "service" || t === "body_paint";

const bookingTypes = [
  { id: "test_drive" as BookingType, icon: Calendar, title: "นัดหมายทดลองขับ", desc: "สัมผัสประสบการณ์ขับขี่จริงก่อนตัดสินใจ" },
  { id: "service" as BookingType, icon: Wrench, title: "นัดหมายเข้าศูนย์บริการ", desc: "จองคิวล่วงหน้า ไม่ต้องรอนาน" },
  { id: "body_paint" as BookingType, icon: Shield, title: "แจ้งซ่อมตัวถังและสี", desc: "ส่งรูปและเอกสารล่วงหน้า ประกันอนุมัติก่อน" },
];

const BOOKABLE_BRANCH_NAMES = [
  "มาสด้า ช.เอราวัณ นครปฐม",
  "มาสด้า ช.เอราวัณ ศาลายา",
  "Deepal ช.เอราวัณ ศาลายา",
  "ฟอร์ด ช.เอราวัณ อ้อมใหญ่",
  "มิตซูบิชิ ช.เอราวัณ นครปฐม",
  "GWM ช.เอราวัณ นครปฐม",
  "Kia ช.เอราวัณ นครปฐม",
  "Lepas ช.เอราวัณ นครปฐม",
  "GEELY ช.เอราวัณ รัชดา",
  "GAC ช.เอราวัณ นครปฐม",
];

// Each bookable branch paired with its brand's logo, for the radio-card picker.
const branches = BOOKABLE_BRANCH_NAMES.map((name) => {
  const branch = branchDirectory.find((b) => b.name === name);
  const brand = branch ? BRANDS.find((b) => b.notionBrand === branch.brand) : undefined;
  return { name, brand };
});

// Bookings must be at least 2 days out ("วันมะรืน" — the day after tomorrow) —
// same-day/next-day doesn't give staff enough lead time to prepare.
function toDateInputValue(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function getMinBookableDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  return toDateInputValue(d);
}

const timeSlots = ["08:00", "09:00", "10:00", "11:00", "13:00", "14:00", "15:00", "16:00", "17:00"];

// Service bookings use 2-hour windows instead of per-hour slots — matches
// the aggregation /api/slots does over SPS's own hourly availability.
const serviceTimeSlots = ["08:00-10:00", "10:00-12:00", "13:00-15:00", "15:00-17:00"];

const spsServiceTypes = [
  { value: "เช็คระยะ", label: "เช็คระยะ" },
  { value: "ซ่อมทั่วไป", label: "ซ่อมทั่วไป" },
  { value: "เช็คระยะ+ซ่อมทั่วไป", label: "เช็คระยะ+ซ่อมทั่วไป" },
  { value: "นัดแจ้งเคลม", label: "นัดแจ้งเคลม" },
  { value: "นัดจอดซ่อม", label: "นัดจอดซ่อม" },
  { value: "นัดรับรถซ่อมเสร็จ", label: "นัดรับรถซ่อมเสร็จ" },
  { value: "อื่นๆ", label: "อื่นๆ" },
];

interface SlotInfo {
  time: string;
  available: boolean;
}

interface UploadedFile { name: string; size: number; type: string; url?: string; uploading?: boolean; }

async function uploadBookingFile(file: File, kind: "damage" | "insurance"): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("kind", kind);
  const res = await fetch("/api/upload/booking", { method: "POST", body: fd });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "อัปโหลดไม่สำเร็จ");
  return json.url as string;
}

const emptyForm = {
  customerName: "", customerPhone: "", customerEmail: "", carModel: "",
  branch: "", preferredDate: "", preferredTime: "", notes: "",
  damageDescription: "", insuranceCompany: "", vehicleRegistration: "", coverageType: "",
  serviceType: "", mileage: "", repairDetails: "",
};

function BookingForm() {
  const router = useRouter();
  // Read query params from window.location instead of next/navigation's
  // useSearchParams() — that hook forces this whole (heavy) form behind a
  // Suspense boundary, and the fallback→real-content swap on mobile was
  // showing up as a Real Experience Score CLS of ~1 (near-total layout
  // shift) in Vercel Speed Insights. Starting from empty params (matching
  // SSR) and correcting once mounted is a much smaller, faster shift.
  const [searchParams, setSearchParams] = useState<URLSearchParams>(() => new URLSearchParams());
  useEffect(() => { setSearchParams(new URLSearchParams(window.location.search)); }, []);
  const typeParam = searchParams.get("type") as BookingType | null;
  const carParam = searchParams.get("car") ?? "";
  // ?branch=<branch id or name> wins; else ?brand=<Notion brand> preselects only when that
  // brand has exactly one bookable branch (Mazda has two, so it stays unselected).
  const branchParam = searchParams.get("branch") ?? "";
  const brandParam = searchParams.get("brand") ?? "";
  const presetBranch = (() => {
    if (branchParam) {
      const wanted = canonicalBranchId(branchParam);
      const hit = branchDirectory.find((b) => b.id === wanted || b.name === branchParam);
      return hit && BOOKABLE_BRANCH_NAMES.includes(hit.name) && (!isRepairType(typeParam) || isRepairBookable(hit.name)) ? hit.name : "";
    }
    if (brandParam) {
      const names = branches.filter((b) => b.brand?.notionBrand === brandParam).map((b) => b.name);
      return names.length === 1 && (!isRepairType(typeParam) || isRepairBookable(names[0])) ? names[0] : "";
    }
    return "";
  })();

  const [selectedType, setSelectedType] = useState<BookingType>(typeParam ?? "test_drive");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [damagePhotos, setDamagePhotos] = useState<UploadedFile[]>([]);
  const [insuranceDocs, setInsuranceDocs] = useState<UploadedFile[]>([]);
  const [form, setForm] = useState({ ...emptyForm, carModel: carParam });
  const formRef = useRef<HTMLDivElement>(null);
  const [slots, setSlots] = useState<SlotInfo[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState(false);

  // /booking is statically prerendered, so a plain getMinBookableDate() call in
  // JSX bakes whatever "today" was at the last build/deploy into the static
  // HTML forever — it doesn't advance with real time between deploys, which
  // silently lets people book dates that are now in the past. Same fix as
  // searchParams above: best-effort value for the initial paint, corrected
  // to the browser's real clock once mounted.
  const [minDate, setMinDate] = useState<string>(() => getMinBookableDate());
  useEffect(() => { setMinDate(getMinBookableDate()); }, []);

  useEffect(() => { if (typeParam) setSelectedType(typeParam); }, [typeParam]);
  useEffect(() => { if (carParam) setForm(f => ({ ...f, carModel: carParam })); }, [carParam]);
  useEffect(() => { if (presetBranch) setForm(f => (f.branch ? f : { ...f, branch: presetBranch })); }, [presetBranch]);

  // Test-drive bookings use the 3-field lead form (name, phone, date/time) for every brand
  // (mstack form-friction rule): email is dropped; the sales advisor asks the rest over phone/LINE.
  const hideEmail = selectedType === "test_drive";

  // On mobile the type cards are tall enough that the form below (which
  // changes per type) sits off-screen — tapping a card gave no visible sign
  // anything happened. Tied to the selectedType commit itself (not a guessed
  // setTimeout in the click handler) so it always fires after React has
  // actually painted the new type's fields, and skipped on the initial
  // mount/URL-driven sync so the page doesn't jump on first load.
  const hasUserSelectedType = useRef(false);
  useEffect(() => {
    if (!hasUserSelectedType.current) return;
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selectedType]);

  // The success view replaces the long form with a short confirmation card —
  // without this, the page stays scrolled to wherever the user was in the
  // form (often near the bottom) and they land looking at the footer.
  useEffect(() => {
    if (submitted) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [submitted]);

  useEffect(() => {
    if (selectedType !== "service" || !form.branch || !form.preferredDate) {
      setSlots([]);
      return;
    }
    setSlotsLoading(true);
    setSlotsError(false);
    fetch(`/api/slots?branch=${encodeURIComponent(form.branch)}&date=${form.preferredDate}`)
      .then(r => r.json())
      .then(data => {
        if (data.slots) setSlots(data.slots);
        else setSlotsError(true);
      })
      .catch(() => setSlotsError(true))
      .finally(() => setSlotsLoading(false));
  }, [selectedType, form.branch, form.preferredDate]);

  const handleTypeChange = (type: BookingType) => {
    hasUserSelectedType.current = true;
    setSelectedType(type);
    // Sales-only branches (Geely) take no repair/service bookings — drop one that can't.
    if (isRepairType(type)) setForm(f => (f.branch && !isRepairBookable(f.branch) ? { ...f, branch: "" } : f));
    const params = new URLSearchParams(searchParams.toString());
    params.set("type", type);
    router.replace(`/booking?${params.toString()}`, { scroll: false });
  };

  const handleFileUpload = async (files: FileList | null, type: "damage" | "insurance") => {
    if (!files) return;
    const fileArr = Array.from(files);
    const setter = type === "damage" ? setDamagePhotos : setInsuranceDocs;
    const placeholders: UploadedFile[] = fileArr.map((f) => ({
      name: f.name,
      size: f.size,
      type: f.type,
      uploading: true,
    }));
    setter((prev) => [...prev, ...placeholders]);

    for (const file of fileArr) {
      try {
        const url = await uploadBookingFile(file, type);
        setter((prev) =>
          prev.map((f) =>
            f.name === file.name && f.uploading ? { ...f, uploading: false, url } : f
          )
        );
      } catch (err) {
        setter((prev) => prev.filter((f) => !(f.name === file.name && f.uploading)));
        toast.error(err instanceof Error ? err.message : "อัปโหลดไม่สำเร็จ");
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.customerName || !form.customerPhone) { toast.error("กรุณากรอกชื่อและเบอร์โทรศัพท์"); return; }
    if (!/^\d{9,10}$/.test(form.customerPhone)) { toast.error("กรุณากรอกเบอร์โทรศัพท์ 9-10 หลัก (ตัวเลขเท่านั้น)"); return; }
    if (form.customerEmail && !isValidEmail(form.customerEmail)) { toast.error(EMAIL_ERROR); return; }
    if (selectedType === "service" && (!form.branch || !form.preferredDate || !form.preferredTime)) {
      toast.error("กรุณาเลือกสาขา วันที่ และเวลา");
      return;
    }
    if (selectedType === "service" && new Date(form.preferredDate).getDay() === 0) {
      toast.error("ไม่สามารถจองวันอาทิตย์ได้ ศูนย์บริการปิดทำการ");
      return;
    }
    if (form.preferredDate && form.preferredDate < getMinBookableDate()) {
      toast.error("กรุณาเลือกวันนัดหมายล่วงหน้าอย่างน้อย 2 วัน");
      return;
    }
    if (damagePhotos.some((f) => f.uploading) || insuranceDocs.some((f) => f.uploading)) {
      toast.error("กรุณารอการอัปโหลดไฟล์ให้เสร็จ");
      return;
    }
    setLoading(true);
    try {
      const endpoint = selectedType === "service" ? "/api/submit/service-booking" : "/api/submit/booking";
      const payload = selectedType === "service"
        ? {
            customerName: form.customerName,
            customerPhone: form.customerPhone,
            customerEmail: form.customerEmail,
            carModel: form.carModel,
            branch: form.branch,
            preferredDate: form.preferredDate,
            preferredTime: form.preferredTime,
            notes: form.notes,
            vehicleRegistration: form.vehicleRegistration,
            serviceType: form.serviceType,
            mileage: form.mileage,
            repairDetails: form.repairDetails,
          }
        : {
            ...form,
            type: selectedType,
            damagePhotoUrls: damagePhotos.map((f) => f.url).filter(Boolean),
            insuranceDocUrls: insuranceDocs.map((f) => f.url).filter(Boolean),
          };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await res.json();
      if (!res.ok) { toast.error(result.error || "ส่งไม่สำเร็จ"); return; }
      if (selectedType === "service" && result.spsSuccess === false && !result.manual) {
        toast.warning("บันทึกข้อมูลแล้ว แต่ระบบ SPS ยังไม่ได้รับข้อมูล ทีมงานจะติดต่อกลับ");
      }
      trackGenerateLead({
        inquiryType: selectedType === "insurance_quote" ? "contact" : selectedType,
        branch: form.branch || undefined,
        carModel: form.carModel || undefined,
      });
      setSubmitted(true);
    } catch {
      toast.error("เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง");
    } finally {
      setLoading(false);
    }
  };

  // Fallback prevents a crash when an unsupported type (e.g. insurance_quote,
  // which has its own /insurance page) is passed via the URL.
  const currentType = bookingTypes.find(t => t.id === selectedType) ?? bookingTypes[0];
  // Contact shown in the "urgent" block follows the selected branch (HQ fallback).
  const branchContact = getBranchContact(form.branch);

  if (submitted) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] pt-[68px] flex items-center justify-center">
        <div className="text-center max-w-md mx-auto px-4">
          <div className="w-20 h-20 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-10 h-10 text-emerald-500" />
          </div>
          <h2 className="text-2xl font-bold text-[#0F172A] mb-3">ส่งคำขอสำเร็จ!</h2>
          <p className="text-gray-500 mb-6 leading-relaxed">
            {selectedType === "service"
              ? "การจองของคุณเป็นการจอง slot เบื้องต้น เจ้าหน้าที่จะติดต่อกลับเพื่อยืนยันการนัดหมาย กรุณารอการยืนยันก่อนเข้ารับบริการ"
              : "เราได้รับการนัดหมายของคุณแล้ว ทีมงานจะติดต่อกลับภายใน 24 ชั่วโมง"}
            {selectedType === "body_paint" && " เจ้าหน้าที่จะตรวจสอบรูปภาพและเอกสารเพื่อประสานงานกับประกันภัย"}
          </p>
          <div className="bg-white rounded-2xl border border-gray-100 p-5 mb-6 text-left">
            <div className="text-sm space-y-3">
              <div className="flex justify-between"><span className="text-gray-400">ประเภท</span><span className="font-medium text-[#0F172A]">{currentType.title}</span></div>
              <div className="flex justify-between"><span className="text-gray-400">ชื่อ</span><span className="font-medium text-[#0F172A]">{form.customerName}</span></div>
              <div className="flex justify-between"><span className="text-gray-400">โทรศัพท์</span><span className="font-medium text-[#0F172A]">{form.customerPhone}</span></div>
              {form.preferredDate && (
                <div className="flex justify-between">
                  <span className="text-gray-400">วันที่</span>
                  <span className="font-medium text-[#0F172A]">{new Date(form.preferredDate).toLocaleDateString("th-TH")}</span>
                </div>
              )}
            </div>
          </div>
          <Button
            onClick={() => { setSubmitted(false); setDamagePhotos([]); setInsuranceDocs([]); setForm({ ...emptyForm }); }}
            className="bg-[#0F172A] hover:bg-[#1E293B] text-white"
          >
            จองนัดหมายใหม่
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] pt-[68px]">
      {/* Header */}
      <div className="bg-[#0F172A] text-white py-16 lg:py-20">
        <div className="container">
          <div className="max-w-2xl">
            <p className="text-white/65 text-sm font-medium tracking-wider uppercase mb-3">Appointment</p>
            <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4">จองนัดหมาย</h1>
            <p className="text-white/50 text-base lg:text-lg">เลือกบริการที่ต้องการและกรอกข้อมูลเพื่อจองนัดหมาย</p>
          </div>
        </div>
      </div>

      <div className="container py-10 lg:py-14">
        {/* Type Selection — compact 3-across on mobile so all options are visible
            without scrolling; the fuller left-aligned card with description
            returns from sm: up where there's room for it. */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-10">
          {bookingTypes.map((type) => (
            <button
              key={type.id}
              onClick={() => handleTypeChange(type.id)}
              className={`p-2.5 sm:p-5 rounded-xl sm:rounded-2xl border-2 text-center sm:text-left transition-all duration-200 ${
                selectedType === type.id
                  ? "border-[#0F172A] bg-[#0F172A] text-white shadow-lg shadow-[#0F172A]/20"
                  : "border-gray-100 bg-white hover:border-gray-300"
              }`}
            >
              <type.icon className={`w-5 h-5 sm:w-7 sm:h-7 mb-1 sm:mb-3 mx-auto sm:mx-0 ${selectedType === type.id ? "text-white/70" : "text-[#0F172A]"}`} />
              <div className={`font-semibold text-[11px] sm:text-sm leading-tight sm:mb-1 ${selectedType === type.id ? "text-white" : "text-[#0F172A]"}`}>{type.title}</div>
              <div className={`hidden sm:block text-xs leading-relaxed ${selectedType === type.id ? "text-white/60" : "text-gray-400"}`}>{type.desc}</div>
            </button>
          ))}
        </div>

        {/* Form */}
        <div className="max-w-2xl mx-auto">
          <div ref={formRef} className="bg-white rounded-2xl border border-gray-100 p-6 lg:p-8 shadow-sm scroll-mt-20">
            <div className="flex items-center gap-3 mb-6 pb-5 border-b border-gray-50">
              <div className="w-10 h-10 rounded-xl bg-[#0F172A] flex items-center justify-center">
                <currentType.icon className="w-5 h-5 text-white/70" />
              </div>
              <div>
                <h2 className="font-bold text-[#0F172A]">{currentType.title}</h2>
                <p className="text-sm text-gray-400">{currentType.desc}</p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="name" className="text-gray-600 text-sm">ชื่อ-นามสกุล *</Label>
                  <Input id="name" value={form.customerName} onChange={e => setForm(f => ({ ...f, customerName: e.target.value }))} placeholder="กรอกชื่อ-นามสกุล" className="mt-1.5 border-gray-200 focus:border-[#0F172A]" required />
                </div>
                <div>
                  <Label htmlFor="phone" className="text-gray-600 text-sm">เบอร์โทรศัพท์ *</Label>
                  <Input id="phone" type="tel" inputMode="numeric" maxLength={10} value={form.customerPhone} onChange={e => setForm(f => ({ ...f, customerPhone: e.target.value.replace(/\D/g, "").slice(0, 10) }))} placeholder="0xx-xxx-xxxx" className="mt-1.5 border-gray-200 focus:border-[#0F172A]" required />
                </div>
              </div>

              {!hideEmail && (
              <div>
                <Label htmlFor="email" className="text-gray-600 text-sm">อีเมล (ไม่บังคับ)</Label>
                <Input id="email" type="email" value={form.customerEmail} onChange={e => setForm(f => ({ ...f, customerEmail: e.target.value }))} placeholder="email@example.com" className="mt-1.5 border-gray-200 focus:border-[#0F172A]" />
              </div>
              )}

              <div>
                <Label htmlFor="car" className="text-gray-600 text-sm">
                  {selectedType === "service" ? "รุ่นรถที่นำเข้าใช้บริการ" : "รุ่นรถที่สนใจ"}
                </Label>
                <Input id="car" value={form.carModel} onChange={e => setForm(f => ({ ...f, carModel: e.target.value }))} placeholder={selectedType === "service" ? "เช่น Mazda 3, GWM ORA Good Cat" : "เช่น Mazda CX-5, Ford Ranger"} className="mt-1.5 border-gray-200 focus:border-[#0F172A]" />
              </div>

              <div>
                <Label className="text-gray-600 text-sm">สาขา {selectedType === "service" ? "*" : ""}</Label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-1.5">
                  {branches.filter(({ name }) => !isRepairType(selectedType) || isRepairBookable(name)).map(({ name, brand }) => {
                    const isSelected = form.branch === name;
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => setForm(f => ({ ...f, branch: name }))}
                        className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 text-center transition-all ${
                          isSelected
                            ? "border-[#0F172A] bg-[#0F172A] text-white"
                            : "border-gray-200 bg-white hover:border-gray-300"
                        }`}
                      >
                        {brand && (
                          <BrandLogo
                            // Dark-background brands ship a dedicated light-variant asset
                            // (e.g. Deepal) — same swap BrandHero uses, so the wordmark
                            // stays visible instead of rendering its light-bg colors here.
                            src={isSelected ? (brand.logoLightPath ?? brand.logoPath) : brand.logoPath}
                            alt={brand.displayName}
                            brandSlug={brand.slug}
                            size="xs"
                            bare
                            white={isSelected && brand.logoOnDark !== "native"}
                            nativeOnDark={isSelected && brand.logoOnDark === "native"}
                          />
                        )}
                        <span className="text-xs font-medium leading-snug">{name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <Label htmlFor="date" className="text-gray-600 text-sm">วันที่ต้องการ {selectedType === "service" ? "*" : ""}</Label>
                <Input
                  id="date" type="date" value={form.preferredDate}
                  onChange={e => {
                    const value = e.target.value;
                    if (selectedType === "service" && value && new Date(value).getDay() === 0) {
                      toast.error("ศูนย์บริการปิดทำการวันอาทิตย์ กรุณาเลือกวันอื่น");
                      return;
                    }
                    setForm(f => ({ ...f, preferredDate: value }));
                  }}
                  className="mt-1.5 border-gray-200 focus:border-[#0F172A] max-w-xs" min={minDate}
                />
                <p className="text-xs text-gray-400 mt-1">
                  {selectedType === "service" ? "จองล่วงหน้าอย่างน้อย 2 วัน — ศูนย์บริการปิดทำการทุกวันอาทิตย์" : "จองล่วงหน้าอย่างน้อย 2 วัน"}
                </p>
              </div>

              {form.preferredDate && selectedType !== "service" && (
                <div>
                  <Label className="text-gray-600 text-sm">เวลาที่ต้องการ</Label>
                  <div className="flex flex-wrap gap-2 mt-1.5">
                    {timeSlots.map(t => (
                      <button
                        key={t} type="button"
                        onClick={() => setForm(f => ({ ...f, preferredTime: t }))}
                        className={`px-3.5 py-2 rounded-lg text-sm font-medium border transition-all ${form.preferredTime === t ? "bg-[#0F172A] text-white border-[#0F172A]" : "border-gray-200 text-gray-500 hover:border-gray-300"}`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Service slot availability picker */}
              {selectedType === "service" && form.branch && form.preferredDate && (
                <div className="space-y-3">
                  <div className="bg-blue-50 border border-blue-100 rounded-xl p-3.5">
                    <p className="text-blue-800 text-sm leading-relaxed">
                      <span className="font-semibold">การจองผ่านออนไลน์เป็นการจอง slot เบื้องต้นเท่านั้น</span> — การจองจะสมบูรณ์ต่อเมื่อเจ้าหน้าที่ติดต่อกลับเพื่อยืนยัน กรุณารอการยืนยันก่อนเข้ารับบริการ
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <Label className="text-gray-600 text-sm">เลือกเวลานัดหมาย *</Label>
                      {slotsLoading && (
                        <span className="text-xs text-gray-400 flex items-center gap-1.5">
                          <span className="w-3 h-3 border-2 border-gray-300 border-t-transparent rounded-full animate-spin" />
                          กำลังตรวจสอบ...
                        </span>
                      )}
                    </div>

                    {slotsError ? (
                      <div className="text-sm text-gray-500 bg-gray-50 rounded-xl p-4 text-center">
                        ไม่สามารถตรวจสอบช่องว่างได้ กรุณาเลือกเวลาด้านล่าง
                        <div className="flex flex-wrap gap-2 mt-3 justify-center">
                          {serviceTimeSlots.map(t => (
                            <button
                              key={t} type="button"
                              onClick={() => setForm(f => ({ ...f, preferredTime: t }))}
                              className={`px-3.5 py-2 rounded-lg text-sm font-medium border transition-all ${form.preferredTime === t ? "bg-[#0F172A] text-white border-[#0F172A]" : "border-gray-200 text-gray-500 hover:border-gray-300"}`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : slots.length > 0 ? (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {slots.map(slot => {
                            const isSelected = form.preferredTime === slot.time;
                            if (!slot.available) {
                              return (
                                <button key={slot.time} type="button" disabled
                                  className="py-2.5 px-1 rounded-lg border border-gray-100 bg-gray-50 text-center opacity-50 cursor-not-allowed"
                                >
                                  <div className="text-sm font-medium text-gray-400 line-through">{slot.time}</div>
                                  <div className="text-[10px] text-gray-400 mt-0.5">เต็ม</div>
                                </button>
                              );
                            }
                            return (
                              <button key={slot.time} type="button"
                                onClick={() => setForm(f => ({ ...f, preferredTime: slot.time }))}
                                className={`py-2.5 px-1 rounded-lg border text-center transition-all ${
                                  isSelected
                                    ? "border-[#0F172A] bg-[#0F172A] text-white shadow-md"
                                    : "border-gray-200 hover:border-[#0F172A]/40 hover:bg-blue-50/50"
                                }`}
                              >
                                <div className={`text-sm font-semibold ${isSelected ? "text-white" : "text-[#0F172A]"}`}>{slot.time}</div>
                                <div className={`text-[10px] mt-0.5 ${isSelected ? "text-white/70" : "text-emerald-600"}`}>ว่าง</div>
                              </button>
                            );
                          })}
                        </div>

                        {form.preferredTime && (
                          <div className="mt-2 bg-blue-50 rounded-lg px-3.5 py-2.5">
                            <div className="flex items-center gap-2">
                              <CheckCircle className="w-4 h-4 text-blue-600 shrink-0" />
                              <span className="text-sm text-blue-700 font-medium">
                                เลือกเวลา {form.preferredTime} น. — {new Date(form.preferredDate).toLocaleDateString("th-TH", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                              </span>
                            </div>
                            <p className="text-xs text-blue-600/70 mt-1 ml-6">* การจองจะสมบูรณ์เมื่อเจ้าหน้าที่ติดต่อกลับเพื่อยืนยัน</p>
                          </div>
                        )}
                      </>
                    ) : !slotsLoading ? (
                      <div className="flex flex-wrap gap-2 mt-1.5">
                        {serviceTimeSlots.map(t => (
                          <button
                            key={t} type="button"
                            onClick={() => setForm(f => ({ ...f, preferredTime: t }))}
                            className={`px-3.5 py-2 rounded-lg text-sm font-medium border transition-all ${form.preferredTime === t ? "bg-[#0F172A] text-white border-[#0F172A]" : "border-gray-200 text-gray-500 hover:border-gray-300"}`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  <div className="bg-gray-50 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                    <p className="text-xs text-gray-500 flex-1">ต้องการเข้าใช้บริการเร่งด่วน? ติดต่อเจ้าหน้าที่โดยตรง</p>
                    <div className="flex items-center gap-2 shrink-0">
                      <a href={`tel:${branchContact.phone.replace(/[^0-9]/g, "")}`} className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#0F172A] text-white text-xs font-semibold rounded-lg hover:bg-[#1E293B] transition-colors">
                        <Phone className="w-3.5 h-3.5" /> {branchContact.phone}
                      </a>
                      {branchContact.lineUrl ? (
                        <a href={branchContact.lineUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#06C755] text-white text-xs font-semibold rounded-lg hover:bg-[#05a847] transition-colors">
                        <MessageCircle className="w-3.5 h-3.5" /> LINE
                      </a>
                      ) : (
                        <span aria-disabled="true" title="LINE OA กำลังจัดทำ" className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-gray-200 text-gray-400 text-xs font-semibold rounded-lg cursor-not-allowed select-none">
                          <MessageCircle className="w-3.5 h-3.5" /> LINE
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Service fields */}
              {selectedType === "service" && (
                <div className="space-y-4 pt-5 border-t border-gray-50">
                  <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
                    <p className="text-blue-800 text-sm font-semibold mb-1">จองคิวเข้าศูนย์บริการ</p>
                    <p className="text-blue-700 text-xs">ข้อมูลจะถูกส่งเข้าระบบศูนย์บริการโดยตรง กรุณากรอกให้ครบถ้วน</p>
                  </div>

                  <div>
                    <Label htmlFor="vehicleReg" className="text-gray-600 text-sm">ทะเบียนรถ</Label>
                    <Input id="vehicleReg" value={form.vehicleRegistration} onChange={e => setForm(f => ({ ...f, vehicleRegistration: e.target.value }))} placeholder="เช่น กก 1234 นครปฐม" className="mt-1.5 border-gray-200 focus:border-[#0F172A]" />
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <Label className="text-gray-600 text-sm">ประเภทบริการ</Label>
                      <Select value={form.serviceType} onValueChange={v => setForm(f => ({ ...f, serviceType: v }))}>
                        <SelectTrigger className="mt-1.5 border-gray-200"><SelectValue placeholder="เลือกประเภท" /></SelectTrigger>
                        <SelectContent>{spsServiceTypes.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    {(form.serviceType === "เช็คระยะ" || form.serviceType === "เช็คระยะ+ซ่อมทั่วไป") && (
                      <div>
                        <Label className="text-gray-600 text-sm">ระยะทาง (กม.)</Label>
                        <Select value={form.mileage} onValueChange={v => setForm(f => ({ ...f, mileage: v }))}>
                          <SelectTrigger className="mt-1.5 border-gray-200"><SelectValue placeholder="เลือกระยะ" /></SelectTrigger>
                          <SelectContent>
                            {Array.from({ length: 20 }, (_, i) => (i + 1) * 10000).map(km => (
                              <SelectItem key={km} value={String(km)}>{km.toLocaleString()} กม.</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>

                  <div>
                    <Label htmlFor="repairDetails" className="text-gray-600 text-sm">รายละเอียดการซ่อม / อาการ</Label>
                    <Textarea id="repairDetails" value={form.repairDetails} onChange={e => setForm(f => ({ ...f, repairDetails: e.target.value }))} placeholder="อธิบายอาการหรือรายละเอียดที่ต้องการซ่อม" className="mt-1.5 border-gray-200 focus:border-[#0F172A]" rows={3} />
                  </div>
                </div>
              )}

              {/* Body Paint fields */}
              {selectedType === "body_paint" && (
                <div className="space-y-5 pt-5 border-t border-gray-50">
                  <div className="bg-amber-50 border border-amber-100 rounded-xl p-4">
                    <p className="text-amber-800 text-sm font-semibold mb-1.5">ขั้นตอนการแจ้งซ่อมออนไลน์</p>
                    <ol className="text-amber-700 text-xs leading-relaxed space-y-1 list-decimal list-inside">
                      <li>กรอกข้อมูลและอัปโหลดรูปภาพความเสียหาย</li>
                      <li>อัปโหลดเอกสารประกันภัย (กรมธรรม์, บัตรประชาชน)</li>
                      <li>ทีมงานจะส่งข้อมูลให้ประกันภัยอนุมัติงานซ่อมก่อน</li>
                      <li>เมื่อได้รับการอนุมัติ จึงนำรถเข้าซ่อม</li>
                    </ol>
                  </div>

                  <div>
                    <Label htmlFor="damage" className="text-gray-600 text-sm">รายละเอียดความเสียหาย</Label>
                    <Textarea id="damage" value={form.damageDescription} onChange={e => setForm(f => ({ ...f, damageDescription: e.target.value }))} placeholder="อธิบายตำแหน่งและลักษณะความเสียหาย" className="mt-1.5 border-gray-200 focus:border-[#0F172A]" rows={3} />
                  </div>

                  <div>
                    <Label className="text-gray-600 text-sm">รูปภาพความเสียหาย</Label>
                    <div className="mt-1.5 border-2 border-dashed border-gray-200 rounded-xl p-6 hover:border-[#0F172A]/30 transition-colors bg-gray-50/50">
                      <label className="cursor-pointer flex flex-col items-center gap-2">
                        <ImageIcon className="w-8 h-8 text-gray-300" />
                        <span className="text-sm text-gray-500 font-medium">คลิกเพื่ออัปโหลดรูปภาพ</span>
                        <span className="text-xs text-gray-400">JPG, PNG ขนาดไม่เกิน 10MB</span>
                        <input type="file" multiple accept="image/*" className="hidden" onChange={e => handleFileUpload(e.target.files, "damage")} />
                      </label>
                    </div>
                    {damagePhotos.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {damagePhotos.map((f, i) => (
                          <div key={i} className="flex items-center gap-2 text-sm bg-gray-50 rounded-lg px-3 py-2">
                            {f.uploading ? <div className="w-3.5 h-3.5 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" /> : <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />}
                            <span className="truncate flex-1 text-gray-600">{f.name}</span>
                            <button type="button" onClick={() => setDamagePhotos(prev => prev.filter((_, j) => j !== i))} className="text-gray-400 hover:text-red-500"><X className="w-3.5 h-3.5" /></button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <Label className="text-gray-600 text-sm">เอกสารประกันภัย</Label>
                    <div className="mt-1.5 border-2 border-dashed border-gray-200 rounded-xl p-6 hover:border-[#0F172A]/30 transition-colors bg-gray-50/50">
                      <label className="cursor-pointer flex flex-col items-center gap-2">
                        <FileText className="w-8 h-8 text-gray-300" />
                        <span className="text-sm text-gray-500 font-medium">คลิกเพื่ออัปโหลดเอกสาร</span>
                        <span className="text-xs text-gray-400">PDF, JPG, PNG ขนาดไม่เกิน 10MB</span>
                        <input type="file" multiple accept=".pdf,image/*" className="hidden" onChange={e => handleFileUpload(e.target.files, "insurance")} />
                      </label>
                    </div>
                    {insuranceDocs.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {insuranceDocs.map((f, i) => (
                          <div key={i} className="flex items-center gap-2 text-sm bg-gray-50 rounded-lg px-3 py-2">
                            {f.uploading ? <div className="w-3.5 h-3.5 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" /> : <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />}
                            <span className="truncate flex-1 text-gray-600">{f.name}</span>
                            <button type="button" onClick={() => setInsuranceDocs(prev => prev.filter((_, j) => j !== i))} className="text-gray-400 hover:text-red-500"><X className="w-3.5 h-3.5" /></button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <Label htmlFor="insurance" className="text-gray-600 text-sm">บริษัทประกันภัย</Label>
                    <Input id="insurance" value={form.insuranceCompany} onChange={e => setForm(f => ({ ...f, insuranceCompany: e.target.value }))} placeholder="เช่น เมืองไทยประกันภัย" className="mt-1.5 border-gray-200 focus:border-[#0F172A]" />
                  </div>
                </div>
              )}

              <div>
                <Label htmlFor="notes" className="text-gray-600 text-sm">หมายเหตุเพิ่มเติม</Label>
                <Textarea id="notes" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="ข้อมูลเพิ่มเติมที่ต้องการแจ้ง" className="mt-1.5 border-gray-200 focus:border-[#0F172A]" rows={3} />
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-[#0F172A] hover:bg-[#1E293B] text-white font-semibold py-3 text-base h-12"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    กำลังส่งข้อมูล...
                  </span>
                ) : "ยืนยันการนัดหมาย"}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BookingForm;
