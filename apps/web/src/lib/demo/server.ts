// STAGED - the in-browser demo school arrives with sample mode, near the end of the course.

export interface DemoResponse {
  status: number;
  data: unknown;
  meta?: Record<string, unknown>;
}

export function resetDemoDb(): void {}

export async function demoRequest(
  _method: string,
  _path: string,
  _query: Record<string, string | number | boolean | undefined> | undefined,
  _rawBody: unknown
): Promise<DemoResponse> {
  throw new Error("Sample data arrives later in the course.");
}
