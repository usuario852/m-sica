/** Lectura acotada de cuerpos HTTP para endpoints que reciben contenido del usuario. */
export class RequestBodyTooLargeError extends Error {
  constructor() {
    super("El cuerpo de la solicitud supera el tamaño permitido.");
    this.name = "RequestBodyTooLargeError";
  }
}

export class InvalidRequestBodyError extends Error {
  constructor(message = "La solicitud no contiene un cuerpo válido.") {
    super(message);
    this.name = "InvalidRequestBodyError";
  }
}

export class InvalidJsonBodyError extends InvalidRequestBodyError {
  constructor() {
    super("La solicitud no contiene JSON válido.");
    this.name = "InvalidJsonBodyError";
  }
}

/** Lee el cuerpo en streaming, limitando bytes antes de almacenarlo entero en memoria. */
export async function readRequestBytesLimited(req: Request, maxBytes: number): Promise<Uint8Array> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new RangeError("maxBytes debe ser un entero positivo.");
  const declaredHeader = req.headers.get("content-length");
  if (declaredHeader !== null) {
    const declared = Number(declaredHeader);
    if (Number.isFinite(declared) && declared >= 0 && declared > maxBytes) throw new RequestBodyTooLargeError();
  }
  if (!req.body) throw new InvalidRequestBodyError();

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new RequestBodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function readJsonLimited<T>(req: Request, maxBytes: number): Promise<T> {
  let bytes: Uint8Array;
  try {
    bytes = await readRequestBytesLimited(req, maxBytes);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError || error instanceof InvalidRequestBodyError) throw error;
    throw new InvalidJsonBodyError();
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as T;
  } catch {
    throw new InvalidJsonBodyError();
  }
}
