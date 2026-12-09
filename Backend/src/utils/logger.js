function write(level, message, fields = {}) {
  const record = {
    timestamp: new Date().toISOString(),
    level,
    service: "stagepass-api",
    message,
    ...fields,
  };
  const output = JSON.stringify(record);
  if (level === "error") {
    console.error(output);
    return;
  }
  console.info(output);
}

function safeErrorFields(error) {
  if (!error || typeof error !== "object") {
    return {};
  }
  if (error instanceof Error) {
    return {
      error: {
        name: error.name,
        ...(typeof error.code === "string" ? { code: error.code } : {}),
        ...(typeof error.errno === "number" ? { errno: error.errno } : {}),
        ...(typeof error.sqlState === "string" ? { sqlState: error.sqlState } : {}),
      },
    };
  }
  const safeFields = {};
  for (const key of ["name", "code", "status", "orderId", "refundId", "serverKeyConfigured", "clientKeyConfigured"]) {
    if (typeof error[key] === "string" || typeof error[key] === "number" || typeof error[key] === "boolean") {
      safeFields[key] = error[key];
    }
  }
  return safeFields;
}

export const logger = {
  info(message, fields) {
    write("info", message, fields);
  },
  error(message, error) {
    write("error", message, safeErrorFields(error));
  },
};

