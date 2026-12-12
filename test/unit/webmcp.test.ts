import { describe, it, expect, vi } from "vitest";
import { buildWebMcpTools } from "@/lib/webmcp";

const tools = buildWebMcpTools("https://example.test");
const run = (name: string, input: Record<string, unknown> = {}) => {
  const out = tools.find((t) => t.name === name)!.execute(input) as { content: { text: string }[] };
  return JSON.parse(out.content[0].text);
};

describe("webmcp tools", () => {
  it("exposes the five read-only tools", () => {
    expect(tools.map((t) => t.name)).toEqual([
      "list_brands",
      "list_branches",
      "list_geely_models",
      "search_job_openings",
      "get_test_drive_booking_link",
    ]);
  });

  it("job search filters the public feed by keyword and location", async () => {
    const feed = {
      jobs: [
        { title: "ที่ปรึกษาการขาย", department: "ฝ่ายขาย", requirements: [], locations: [{ branch: "GAC นครปฐม", brand: "GAC" }] },
        { title: "ช่างสี", department: "ฝ่ายบริการ/ช่าง", requirements: [], locations: [{ branch: "Ford อ้อมใหญ่", brand: "Ford" }] },
      ],
    };
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(feed)));
    const out = (await tools.find((t) => t.name === "search_job_openings")!.execute({ location: "gac" })) as { content: { text: string }[] };
    const data = JSON.parse(out.content[0].text);
    expect(fetchMock).toHaveBeenCalledWith("/api/jobs");
    expect(data.count).toBe(1);
    expect(data.jobs[0].title).toBe("ที่ปรึกษาการขาย");
  });

  it("filters branches by brand", () => {
    const geely = run("list_branches", { brand: "geely" });
    expect(geely).toHaveLength(1);
    expect(geely[0].name).toContain("GEELY");
  });

  it("booking link is a prefilled URL, never a submission", () => {
    const { url } = run("get_test_drive_booking_link", { brand: "Geely", model: "EX5" });
    expect(url).toBe("https://example.test/booking?type=test_drive&brand=Geely&car=EX5");
  });

  it("rejects unknown brands", () => {
    expect(run("get_test_drive_booking_link", { brand: "Nope" }).error).toContain("Unknown brand");
  });
});
