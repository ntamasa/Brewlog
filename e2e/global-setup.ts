import { request } from "@playwright/test";
import { deleteAllBrews } from "./cleanup";

export default async function globalSetup(): Promise<void> {
  if (process.env.E2E_RESET !== "1")
    throw new Error(
      "Set E2E_RESET=1 to let the e2e run delete every brew on http://localhost:8081",
    );
  const api = await request.newContext({
    baseURL: "http://localhost:8081",
    timeout: 10000,
  });
  try {
    await deleteAllBrews(api);
  } finally {
    await api.dispose();
  }
}
