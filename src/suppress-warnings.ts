/**
 * Side-effect module: imported FIRST in index.ts, before anything pulls in
 * gramjs. gramjs references the browser `localStorage` global, which on newer
 * Node versions emits a noisy ExperimentalWarning. We use StringSession (no
 * localStorage), so the warning is meaningless here — filter just that one out
 * while leaving every other warning intact.
 */
const original = process.emitWarning.bind(process);

process.emitWarning = ((warning: unknown, ...args: unknown[]) => {
  const text =
    typeof warning === "string"
      ? warning
      : (warning as { message?: string })?.message ?? "";
  if (typeof text === "string" && text.includes("localStorage")) return;
  return (original as (...a: unknown[]) => void)(warning, ...args);
}) as typeof process.emitWarning;
