import { describe, it, expect } from "vitest";
import { getCarLaunch } from "@/lib/carLaunch";

describe("getCarLaunch (back-office driven 'coming soon')", () => {
  it("is coming soon when Specs.launch_status = coming_soon, with the label", () => {
    expect(getCarLaunch({ specs: { launch_status: "coming_soon", launch_label: "ปลายปี 2569" } })).toEqual({
      comingSoon: true,
      label: "ปลายปี 2569",
    });
  });
  it("tolerates case/whitespace and a missing label", () => {
    expect(getCarLaunch({ specs: { launch_status: " Coming_Soon " } })).toEqual({ comingSoon: true, label: "" });
  });
  it("is on sale when the key is absent or anything else", () => {
    expect(getCarLaunch({ specs: {} }).comingSoon).toBe(false);
    expect(getCarLaunch({ specs: { launch_status: "on_sale" } }).comingSoon).toBe(false);
  });
});
