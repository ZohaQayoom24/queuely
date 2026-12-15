import "server-only";

export class RequestBodyError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "RequestBodyError";
    this.status = status;
  }
}

export async function readJsonBody(request, maxBytes = 4096) {
  const contentLength = request.headers.get("content-length");

  if (contentLength !== null) {
    const declaredLength = Number(contentLength);

    if (!Number.isSafeInteger(declaredLength) || declaredLength < 0) {
      throw new RequestBodyError("Invalid request.", 400);
    }

    if (declaredLength > maxBytes) {
      throw new RequestBodyError("Request too large.", 413);
    }
  }

  if (!request.body) {
    throw new RequestBodyError("Request body is required.", 400);
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });

  let totalBytes = 0;
  let text = "";

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      totalBytes += value.byteLength;

      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new RequestBodyError("Request too large.", 413);
      }

      text += decoder.decode(value, { stream: true });
    }

    text += decoder.decode();

    return JSON.parse(text);
  } catch (error) {
    if (error instanceof RequestBodyError) {
      throw error;
    }

    throw new RequestBodyError("Invalid JSON request.", 400);
  } finally {
    reader.releaseLock();
  }
}
