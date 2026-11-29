import { loadEnv, type Plugin } from "vite";
import { createAiMiddleware } from "./aiMiddleware";
import type { AiEnvironment } from "./aiProvider";

export function aiPlugin(): Plugin {
  let env: AiEnvironment = {};
  return {
    name: "plaincad-local-ai",
    configResolved(config) {
      env = { ...loadEnv(config.mode, config.envDir, ""), ...process.env };
    },
    configureServer(server) {
      server.middlewares.use(createAiMiddleware(env));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createAiMiddleware(env));
    },
  };
}
