export function normalizeMoneyInput(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return "";

  // Keep digits and a single dot; strip currency symbols/spaces.
  const cleaned = s.replace(/[^\d.]/g, "");
  if (!cleaned) return "";

  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num)) return "";

  return num.toFixed(2);
}

