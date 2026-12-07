import { createContext } from "react";
import type { Credit } from "../types/trip";

/** The trip's photo credits, provided once in App so every photo can name its author. */
export const CreditsContext = createContext<Credit[]>([]);
