export declare const QUERY_CANONICAL_REDIRECT_STATUS: number;
export declare const QUERY_CANONICAL_REDIRECT_HEADERS: Readonly<{
  'Cache-Control': string;
}>;
export declare const DEFAULT_CSV_LIST_KEYS: ReadonlySet<string>;

export interface QueryGuardRequestInput {
  method?: string;
  originalUrl?: string;
  url?: string;
}

export interface QueryGuardResponse {
  setHeader(name: string, value: string): unknown;
  status(code: number): { end(): unknown };
}

export interface CanonicalizeQueryResult {
  redirectTo: string;
}

export interface SanitizeSearchParamsOptions {
  csvListKeys?: ReadonlySet<string>;
}

export interface CanonicalizeQueryOptions {
  skipSingleFetchData?: boolean;
  normalizeSingleFetch?: boolean;
}

export declare function stripLeadingAmpPrefix(key: string): string;
export declare function isSingleFetchDataPath(pathname: string): boolean;
export declare function normalizeSingleFetchPathname(pathname: string): string;

export declare function sanitizeSearchParams(
  input: string | URLSearchParams,
  options?: SanitizeSearchParamsOptions,
): URLSearchParams;

export declare function canonicalizeQueryUrl(
  input: Request | QueryGuardRequestInput,
  options?: CanonicalizeQueryOptions,
): CanonicalizeQueryResult | null;

export declare function createQueryGuardMiddleware(): (
  req: QueryGuardRequestInput,
  res: QueryGuardResponse,
  next: () => void,
) => void;
