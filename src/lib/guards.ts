/** Type guards shared by the page and the Worker (worker/*.ts imports them too). */

export const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null;
