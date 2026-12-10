import {
  BedDouble,
  Camera,
  Compass,
  MapPin,
  PlaneLanding,
  PlaneTakeoff,
  TrainFront,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import type { StopKind } from "../lib/category";

/** Icon of each kind of stop. White on the category's gradient tile. */
export const KIND_ICON: Record<StopKind, LucideIcon> = {
  takeoff: PlaneTakeoff,
  landing: PlaneLanding,
  stay: BedDouble,
  train: TrainFront,
  meal: UtensilsCrossed,
  tour: Compass,
  sight: Camera,
  other: MapPin,
};

/** Lucide icons take the font size of the box they sit in (the CSS sizes the boxes). */
export const EM = "1em";
