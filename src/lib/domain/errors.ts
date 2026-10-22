export class DomainError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = "DomainError";
  }
}
export const forbidden = (m = "No tienes permiso para hacer esto.") => new DomainError("FORBIDDEN", m);
export const notFound = (m = "No encontrado.") => new DomainError("NOT_FOUND", m);
export const invalid = (m: string) => new DomainError("INVALID", m);
export const conflict = (m: string) => new DomainError("CONFLICT", m);
