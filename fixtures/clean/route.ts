export async function GET() {
  return Response.json({ ok: true });
}

export function parseSettings(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw);
  } catch {
    // Corrupted settings are replaced with defaults on purpose.
    return {};
  }
}
