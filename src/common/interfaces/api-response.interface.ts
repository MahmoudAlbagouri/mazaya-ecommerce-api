/** Envelope returned by every successful endpoint (see TransformInterceptor). */
export interface ApiResponse<T> {
  success: true;
  statusCode: number;
  message: string;
  data: T;
}

/** Envelope returned by every failed request (see AllExceptionsFilter). */
export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  message: string;
  /** Per-field validation messages, when the failure is a validation error. */
  errors?: Record<string, string[]>;
  error: string;
  path: string;
  timestamp: string;
}

export interface PaginationMeta {
  totalItems: number;
  itemCount: number;
  itemsPerPage: number;
  totalPages: number;
  currentPage: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PaginationMeta;
}
