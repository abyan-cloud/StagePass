export const logger = {
  info(message) {
    console.info(`[stagepass-api] ${message}`);
  },
  error(message, error) {
    console.error(`[stagepass-api] ${message}`, error);
  },
};

