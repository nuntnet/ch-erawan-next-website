import { BRANCH_ID_ALIASES, branches, type Branch } from "@/lib/branchData";

/**
 * Branch keys for job postings come from ONE place: `lib/branchData.ts`.
 * A branch added there is accepted by the CATS sync API and shows up on /career
 * (filter chips, job location, JSON-LD) with no other change.
 *
 * Accepted codes from CATS (`careerSiteCode` in CATS → Settings → Brand & Showroom):
 *   - a branchData id, e.g. "gac-nakhonpathom" (preferred; underscores also accepted)
 *   - "hq" for head-office roles
 *   - legacy codes from the first version of the API (kept so existing CATS config keeps working)
 * Everything is stored and rendered as the canonical branchData id (or "hq").
 */

export const HQ_BRANCH_KEY = "hq";

const LEGACY_BRANCH_CODES: Record<string, string> = {
  mazda_npt: "mazda-nakhonpathom",
  mazda_salaya: "mazda-salaya",
  deepal_salaya: "deepal-salaya",
  ford_omnoi: "ford-omyai",
  mitsubishi_npt: "mitsubishi-nakhonpathom",
  gwm_npt: "gwm-nakhonpathom",
  kia_sampran: "kia-nakhonpathom",
};

/** Resolve any accepted branch code to its canonical key, or null if unknown. */
export function resolveJobBranch(code: string): string | null {
  const c = code.trim().toLowerCase();
  if (!c) return null;
  if (c === HQ_BRANCH_KEY) return HQ_BRANCH_KEY;
  if (LEGACY_BRANCH_CODES[c]) return LEGACY_BRANCH_CODES[c];
  const dashed = c.replace(/_/g, "-");
  const asId = BRANCH_ID_ALIASES[dashed] ?? dashed;
  return branches.some((b) => b.id === asId) ? asId : null;
}

/** All canonical keys, in branchData order, HQ last. */
export function jobBranchKeys(): string[] {
  return [...branches.map((b) => b.id), HQ_BRANCH_KEY];
}

export interface JobBranchInfo {
  key: string;
  label: string;
  brand: Branch["brand"] | null;
  address: string;
  locality: string;
  postalCode: string | null;
  lat: number;
  lng: number;
}

function hqBranch(): Branch {
  return branches.find((b) => b.isHQ) ?? branches[0];
}

function postalCodeOf(address: string): string | null {
  return address.match(/\b(\d{5})\b/)?.[1] ?? null;
}

/** Display + location info for a canonical key (unknown keys get a bare label so nothing crashes). */
export function jobBranchInfo(key: string): JobBranchInfo {
  if (key === HQ_BRANCH_KEY) {
    const hq = hqBranch();
    return {
      key,
      label: "สำนักงานใหญ่",
      brand: null,
      address: hq.address,
      locality: hq.locality ?? "นครปฐม",
      postalCode: postalCodeOf(hq.address),
      lat: hq.lat,
      lng: hq.lng,
    };
  }
  const b = branches.find((x) => x.id === key);
  if (!b) {
    return { key, label: key, brand: null, address: "", locality: "นครปฐม", postalCode: null, lat: 0, lng: 0 };
  }
  return {
    key,
    label: b.shortName,
    brand: b.brand,
    address: b.address,
    locality: b.locality ?? "นครปฐม",
    postalCode: postalCodeOf(b.address),
    lat: b.lat,
    lng: b.lng,
  };
}

/** Every branch as a filter option (label from branchData.shortName). */
export function jobBranchOptions(): { key: string; label: string }[] {
  return jobBranchKeys().map((key) => ({ key, label: jobBranchInfo(key).label }));
}
