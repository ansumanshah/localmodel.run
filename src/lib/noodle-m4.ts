import catalog from "../data/models.json" with { type: "json" };
import records from "../data/noodle-m4.json" with { type: "json" };

export const NOODLE_M4_DEVICE = "apple-m4-16gb";
export const NOODLE_M4_PATH = `/best-llm-for/${NOODLE_M4_DEVICE}`;
export const NOODLE_M4_JSON = "/api/benchmarks/mac-mini-m4-16gb.json";
export const NOODLE_M4_CONTEXT = 4096;
export const NOODLE_M4_TASKS = 6;

export interface NoodleM4Row {
  date: string;
  model: string;
  engine: string;
  version: string;
  macos: string;
  quant: string;
  cache: string;
  context: number;
  weightBytes: number;
  decodeTps: number;
  peakFootprintMB: number;
  swapGrowthMiB: number;
  firstPass: number;
  solved: number;
  total: number;
  seconds: number;
  sources: string[];
}

const textFields = ["date", "model", "engine", "version", "macos", "quant", "cache"] as const;
const positiveFields = ["decodeTps", "peakFootprintMB", "seconds"] as const;
const keys = [
  ...textFields, ...positiveFields, "context", "weightBytes", "swapGrowthMiB",
  "firstPass", "solved", "total", "sources",
] satisfies (keyof NoodleM4Row)[];
const modelIds = new Set(catalog.map((model) => model.id));

function isDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
}

function isSource(value: unknown): boolean {
  if (typeof value !== "string" || !value.startsWith("https://") || value !== value.trim()) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function validNumber(value: unknown, minimum: number, integer = false): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= minimum &&
    (!integer || Number.isSafeInteger(value));
}

export function validateNoodleM4(data: unknown): NoodleM4Row[] {
  if (!Array.isArray(data)) throw new Error("noodle-m4.json must contain an array");
  const seen = new Set<string>();
  for (const [index, item] of data.entries()) {
    const error = (message: string) => new Error(`noodle-m4.json row ${index + 1}: ${message}`);
    if (item === null || typeof item !== "object" || Array.isArray(item) ||
      Object.keys(item).length !== keys.length || !keys.every((key) => Object.hasOwn(item, key))) {
      throw error("expected the exact benchmark fields");
    }
    const row = item as NoodleM4Row;
    for (const field of textFields) {
      const value = row[field];
      if (typeof value !== "string" || !value.trim() || value !== value.trim()) {
        throw error(`${field} must be a nonempty, trimmed string`);
      }
    }
    if (!isDate(row.date)) throw error("date must be a calendar date in YYYY-MM-DD format");
    if (!modelIds.has(row.model)) throw error("model must be a text catalog ID");
    if (row.context !== NOODLE_M4_CONTEXT) throw error(`context must be ${NOODLE_M4_CONTEXT}`);
    if (!validNumber(row.weightBytes, 1, true)) throw error("weightBytes must be a positive safe integer");
    for (const field of positiveFields) {
      if (!validNumber(row[field], 0) || row[field] === 0) throw error(`${field} must be a positive finite number`);
    }
    if (!validNumber(row.swapGrowthMiB, 0)) throw error("swapGrowthMiB must be nonnegative and finite");
    if (row.total !== NOODLE_M4_TASKS || !validNumber(row.firstPass, 0, true) ||
      !validNumber(row.solved, row.firstPass, true) || row.solved > row.total) {
      throw error(`expected 0 ≤ firstPass ≤ solved ≤ total, with total equal to ${NOODLE_M4_TASKS}`);
    }
    if (!Array.isArray(row.sources) || row.sources.length < 2 ||
      !row.sources.every(isSource) || new Set(row.sources).size !== row.sources.length) {
      throw error("sources must include distinct HTTPS links for the weights and engine");
    }
    const identity = JSON.stringify([row.date, row.model, row.engine, row.version, row.cache, row.quant]);
    if (seen.has(identity)) throw error("duplicate date, model, engine, version, cache and quant");
    seen.add(identity);
  }
  return data;
}

export function noodleM4Results(): NoodleM4Row[] {
  return validateNoodleM4(records);
}
