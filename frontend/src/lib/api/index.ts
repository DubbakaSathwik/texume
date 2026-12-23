import { client } from "./client";
import type { Api } from "./types";

export { watchWaking } from "./http";
export * from "./types";

export const api: Api = client;
