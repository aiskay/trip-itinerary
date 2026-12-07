import {
  Bus,
  CableCar,
  Car,
  CarTaxiFront,
  Footprints,
  Plane,
  Ship,
  TrainFront,
  type LucideIcon,
} from "lucide-react";
import type { TransportMode } from "../types/trip";

/** Icon and Japanese name of each way of moving. Shared by the timeline and the map legend. */
export const MODES: Record<TransportMode, { icon: LucideIcon; name: string }> = {
  walk: { icon: Footprints, name: "徒歩" },
  taxi: { icon: CarTaxiFront, name: "タクシー" },
  car: { icon: Car, name: "車" },
  bus: { icon: Bus, name: "バス" },
  train: { icon: TrainFront, name: "列車" },
  flight: { icon: Plane, name: "飛行機" },
  cablecar: { icon: CableCar, name: "ロープウェイ" },
  boat: { icon: Ship, name: "船" },
};
