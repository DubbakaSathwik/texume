import { demoApi } from "@/lib/demo";
import type { Api } from "./types";

export * from "./types";

/** Phase 2 runs on sample data in the browser. Phase 3 replaces this line with the real client. */
export const api: Api = demoApi;
