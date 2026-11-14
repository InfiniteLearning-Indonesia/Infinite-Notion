import { env } from "@/lib/env";
import { createApiClient } from "./create-client";

/** Client API bersama untuk seluruh aplikasi. */
export const api = createApiClient(env.apiUrl);
