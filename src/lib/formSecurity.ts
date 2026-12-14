/**
 * Form security helpers for Registration and Sign-In forms (PRD Item 10):
 * - Honeypot trap detection
 * - String SQL injection detection
 */

const SQLI_PATTERNS: RegExp[] = [
  /(\bOR\b|\bAND\b)\s+(['"]?\d+['"]?\s*=\s*['"]?\d+['"]?|['"][a-z0-9_]+['"]\s*=\s*['"][a-z0-9_]+['"])/i,
  /'\s*(\bOR\b|\bAND\b)\s*'/i,
  /"\s*(\bOR\b|\bAND\b)\s*"/i,
  /\bUNION\b\s+(\bALL\b\s+)?\bSELECT\b/i,
  /;\s*(SELECT|INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|EXEC|EXECUTE|DECLARE|GRANT|REVOKE)\b/i,
  /\b(DROP|TRUNCATE|ALTER)\s+(TABLE|DATABASE|SCHEMA|USER)\b/i,
  /\b(SLEEP|BENCHMARK|LOAD_FILE|PG_SLEEP)\s*\(/i,
  /\bWAITFOR\s+DELAY\b/i,
  /\bINTO\s+(OUTFILE|DUMPFILE)\b/i,
  /\bINFORMATION_SCHEMA\b/i,
  /--\s+/,
  /;\s*--/,
  /\/\*[\s\S]*?\*\//,
  /\bxp_cmdshell\b/i,
  /\bCHAR\s*\(\s*\d+(\s*,\s*\d+)+\s*\)/i,
];

export function hasSqlInjection(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.includes("\0")) return true;
  return SQLI_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function isHoneypotFilled(honeypotValue: unknown): boolean {
  return typeof honeypotValue === "string" && honeypotValue.trim().length > 0;
}

export function validateFormSecurity(
  fields: Record<string, string>,
  honeypotValue = "",
): {
  safe: boolean;
  message?: string;
  fieldErrors: Record<string, string>;
} {
  if (isHoneypotFilled(honeypotValue)) {
    return {
      safe: false,
      message: "Suspicious automated submission blocked.",
      fieldErrors: { honeypot: "Suspicious automated submission blocked." },
    };
  }

  const fieldErrors: Record<string, string> = {};
  for (const [key, val] of Object.entries(fields)) {
    if (hasSqlInjection(val)) {
      fieldErrors[key] = `Invalid characters or SQL injection pattern detected in ${key}`;
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      safe: false,
      message: "Invalid input: SQL injection pattern detected.",
      fieldErrors,
    };
  }

  return { safe: true, fieldErrors: {} };
}
