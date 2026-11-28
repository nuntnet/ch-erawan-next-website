import type { Car } from "@/lib/notion-types";

export interface CarLaunch {
  comingSoon: boolean;
  /** Free-text launch timing from the back office, e.g. "ปลายปี 2569" */
  label: string;
}

/**
 * "Coming soon" models are managed in the back office (/admin/cars → Specs), no code change needed:
 *   launch_status = coming_soon      (remove the key, or set anything else, once the car is on sale)
 *   launch_label  = ปลายปี 2569      (optional text shown next to the badge)
 * Leave Price Min at 0 until the price is announced.
 */
export function getCarLaunch(car: Pick<Car, "specs">): CarLaunch {
  const status = String(car.specs?.launch_status ?? "").trim().toLowerCase();
  const label = String(car.specs?.launch_label ?? "").trim();
  return { comingSoon: status === "coming_soon", label };
}

/** Spec keys that drive behaviour and must not show up in the public spec table. */
export const LAUNCH_SPEC_KEYS = ["launch_status", "launch_label"] as const;
