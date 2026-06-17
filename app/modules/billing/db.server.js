/**
 * ─── Billing Module — DB client ───────────────────────────────────────────────
 * Re-exports the shared Prisma client so billing internals don't need to
 * resolve a relative path back up to app/db.server.js.
 *
 * All billing files import from here:
 *   import db from "../db.server.js";        // models/
 *   import db from "./db.server.js";          // billing root
 *   import db from "../../db.server.js";      // webhooks/handlers/gdpr/
 */
export { default } from "../../db.server.js";
