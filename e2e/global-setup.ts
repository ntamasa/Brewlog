import { request } from "@playwright/test";

export default async function globalSetup(): Promise<void> {
  if (process.env.E2E_RESET !== "1")
    throw new Error(
      "Set E2E_RESET=1 to let the e2e run delete every brew on http://localhost:8081",
    );
  const api = await request.newContext({
    baseURL: "http://localhost:8081",
    timeout: 10000,
  });

  // one helper for both calls; the status check stays OUTSIDE the try,
  // so "answered <status>" is never wrapped into "got no answer"
  async function send(
    method: "GET" | "DELETE",
    path: string,
    expected: number,
  ) {
    let response;
    try {
      response =
        method === "GET" ? await api.get(path) : await api.delete(path);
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

  try {
    for (;;) {
      const body = await (await send("GET", "/api/brews?page=1", 200)).json();
      if (body.totalCount === 0) break;
      for (const item of body.items)
        await send("DELETE", `/api/brews/${item.id}`, 204);
    }
  } finally {
    await api.dispose();
  }
}
