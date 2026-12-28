import type { APIRequestContext, APIResponse } from "@playwright/test";

// one helper for both calls; the status check stays OUTSIDE the try,
// so "answered <status>" is never wrapped into "got no answer"
async function send(
  api: APIRequestContext,
  method: "GET" | "DELETE",
  path: string,
  expected: number,
): Promise<APIResponse> {
  let response;
  try {
    response = method === "GET" ? await api.get(path) : await api.delete(path);
  } catch (error) {
    throw new Error(
      `e2e cleanup failed: ${method} ${path} got no answer: ${(error as Error).message}`,
    );
  }
  if (response.status() !== expected)
    throw new Error(
      `e2e cleanup failed: ${method} ${path} answered ${response.status()}`,
    );
  return response;
}

export async function deleteAllBrews(api: APIRequestContext): Promise<void> {
  for (;;) {
    const body = await (
      await send(api, "GET", "/api/brews?page=1", 200)
    ).json();
    if (body.totalCount === 0) break;
    for (const item of body.items)
      await send(api, "DELETE", `/api/brews/${item.id}`, 204);
  }
}
