import { describe, it, expect } from "vitest";
import { getBranchById } from "@/lib/branchData";
import { resolveBrandFromBranch } from "@/lib/email";

describe("branchData — GAC/Lepas", () => {
  it("adds GAC Nakhon Pathom co-located with Mitsubishi, open since 14 Nov 2026", () => {
    const gac = getBranchById("gac-nakhonpathom");
    const mitsu = getBranchById("mitsubishi-nakhonpathom");
    expect(gac).toBeDefined();
    expect(gac!.brand).toBe("GAC");
    expect(gac!.companyName).toBe("บริษัท ช.เอราวัณ เนกซ์ จำกัด");
    expect(gac!.phone).toBe("034-300-334");
    expect(gac!.openingDate).toBeUndefined();
    expect(gac!.lat).toBe(mitsu!.lat);
    expect(gac!.lng).toBe(mitsu!.lng);
    expect(gac!.address).toBe(mitsu!.address);
  });

  it("adds Lepas Nakhon Pathom co-located with Mitsubishi, service open", () => {
    const lepas = getBranchById("lepas-nakhonpathom");
    const mitsu = getBranchById("mitsubishi-nakhonpathom");
    expect(lepas).toBeDefined();
    expect(lepas!.brand).toBe("Lepas");
    expect(lepas!.companyName).toBe("บริษัท ช.เอราวัณ เนกซ์ จำกัด");
    expect(lepas!.phone).toBe("034-300-340");
    expect(lepas!.openingDate).toBeUndefined();
    expect(lepas!.lat).toBe(mitsu!.lat);
    expect(lepas!.lng).toBe(mitsu!.lng);
  });

  it("existing branches have no openingDate (still-open stores)", () => {
    const mazda = getBranchById("mazda-nakhonpathom");
    expect(mazda!.openingDate).toBeUndefined();
  });
});

describe("branchData — Geely Ratchada", () => {
  it("adds Geely Ratchada as an already-open Bangkok branch", () => {
    const geely = getBranchById("geely-ratchada");
    expect(geely).toBeDefined();
    expect(geely!.brand).toBe("Geely");
    expect(geely!.companyName).toBe("บริษัท ช.เอราวัณ ออโตเทค จำกัด");
    expect(geely!.address).toContain("161 ถนนรัชดาภิเษก");
    expect(geely!.openingDate).toBeUndefined();
    expect(geely!.locality).toBe("กรุงเทพมหานคร");
    expect(geely!.hours).toBe("จ–ส 08:30–17:30 · อาทิตย์และวันหยุดนักขัตฤกษ์ 09:00–17:00");
  });

  it("maps the Geely branch to the geely brand for notification routing", () => {
    expect(resolveBrandFromBranch("GEELY ช.เอราวัณ รัชดา")).toBe("geely");
  });

  it("maps the Lepas branch to the lepas brand so test-drive bookings route to Lepas", () => {
    expect(resolveBrandFromBranch("Lepas ช.เอราวัณ นครปฐม")).toBe("lepas");
    expect(getBranchById("lepas-nakhonpathom")!.name).toBe("Lepas ช.เอราวัณ นครปฐม");
  });

  it("Geely is sales-only: service not open; GAC service is SPS-backed (branch 12)", () => {
    expect(getBranchById("geely-ratchada")!.serviceOpen).toBe(false);
    expect(getBranchById("gac-nakhonpathom")!.serviceOpen).not.toBe(false);
  });

  it("uses the confirmed per-branch phone numbers", () => {
    expect(getBranchById("lepas-nakhonpathom")!.phone).toBe("034-300-340");
    expect(getBranchById("kia-nakhonpathom")!.phone).toBe("02-431-1565");
    expect(getBranchById("deepal-salaya")!.phone).toBe("02-482-2288");
  });
});
