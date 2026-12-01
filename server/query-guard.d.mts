export declare const QUERY_CANONICAL_REDIRECT_STATUS: number;
export declare const QUERY_CANONICAL_REDIRECT_HEADERS: Readonly<{
  'Cache-Control': string;
}>;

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

export declare function stripLeadingAmpPrefix(key: string): string;

export declare function canonicalizeQueryUrl(
  input: Request | QueryGuardRequestInput,
): CanonicalizeQueryResult | null;

export declare function createQueryGuardMiddleware(): (
  req: QueryGuardRequestInput,
  res: QueryGuardResponse,
  next: () => void,
) => void;
