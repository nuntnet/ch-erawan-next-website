import { describe, it, expect } from "vitest";
import { branches } from "@/lib/branchData";
import { HQ_BRANCH_KEY, jobBranchInfo, jobBranchKeys, resolveJobBranch } from "@/lib/job-branches";

describe("job branch keys come from branchData", () => {
  it("accepts every branchData id, including brands added after v1 (Lepas, GAC, Geely)", () => {
    for (const b of branches) expect(resolveJobBranch(b.id)).toBe(b.id);
    expect(resolveJobBranch("gac-nakhonpathom")).toBe("gac-nakhonpathom");
    expect(resolveJobBranch("geely-ratchada")).toBe("geely-ratchada");
  });

  it("accepts underscores and case differences", () => {
    expect(resolveJobBranch("LEPAS_NAKHONPATHOM")).toBe("lepas-nakhonpathom");
  });

  it("maps the v1 legacy codes to branch ids", () => {
    expect(resolveJobBranch("mazda_npt")).toBe("mazda-nakhonpathom");
    expect(resolveJobBranch("kia_sampran")).toBe("kia-nakhonpathom");
    expect(resolveJobBranch("hq")).toBe(HQ_BRANCH_KEY);
  });

  it("rejects unknown codes", () => {
    expect(resolveJobBranch("nissan_npt")).toBeNull();
    expect(resolveJobBranch("")).toBeNull();
  });

  it("lists every branch plus hq, labelled with branchData.shortName", () => {
    expect(jobBranchKeys()).toEqual([...branches.map((b) => b.id), "hq"]);
    expect(jobBranchInfo("gac-nakhonpathom").label).toBe("GAC นครปฐม");
    expect(jobBranchInfo("geely-ratchada").locality).toBe("กรุงเทพมหานคร");
    expect(jobBranchInfo("hq").label).toBe("สำนักงานใหญ่");
  });
  it("uses ford-omyai for the Ford Om Yai branch and still maps the old misspelling", () => {
    expect(resolveJobBranch("ford-omyai")).toBe("ford-omyai");
    expect(resolveJobBranch("FORD_OMYAI")).toBe("ford-omyai");
    expect(resolveJobBranch("ford-omnoi")).toBe("ford-omyai");
    expect(resolveJobBranch("ford_omnoi")).toBe("ford-omyai");
  });
});
