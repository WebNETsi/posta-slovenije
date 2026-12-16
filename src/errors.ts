/** Response codes of ProviderResponse.Code. */
export const CODE_TEXT: Record<number, string> = {
  400: 'BadRequest',
  401: 'Unauthorized',
  403: 'Forbidden',
  408: 'TimeOut',
  412: 'InvalidArguments',
  500: 'InternalServerError',
  501: 'NotImplemented',
  550: 'ValidationError',
  560: 'NoData',
  600: 'TryAgain',
}

/** Anything Pošta's service (or the connection to it) answered that is not a success. `code` is ProviderResponse.Code or the HTTP status. */
export class PostaError extends Error {
  code?: number

  constructor(message: string, code?: number) {
    super(message)
    this.name = 'PostaError'
    this.code = code
  }
}
