import { randomUUID } from "node:crypto";
import { logger } from "../../utils/logger.js";
import type { EmailMessage, EmailTransport } from "./index.js";

export function consoleTransport(from: string): EmailTransport {
  return {
    name: "console",
    async send(msg: EmailMessage) {
      const id = randomUUID();
      logger.info(
        { id, from, ...msg },
        "[email/console] would have sent email"
      );
      return { id };
    },
  };
}
