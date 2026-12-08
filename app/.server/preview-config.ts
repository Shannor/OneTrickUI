export function isLocalDevLogin() {
  return (
    process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test'
  );
}

export type PreviewConfig = {
  branch: string;
  databaseId: string;
  apiUrl: string;
  audience: string;
  reviewerEmail: string;
  userId: string;
  sessionSecret: string;
};

export function getPreviewConfig(): PreviewConfig | undefined {
  const branch = process.env.PREVIEW_BRANCH?.trim();
  const databaseId = process.env.FIRESTORE_DATABASE_ID?.trim();
  const apiUrl = process.env.API_URL?.trim();
  const audience = process.env.PREVIEW_IAP_AUDIENCE?.trim();
  const reviewerEmail =
    process.env.PREVIEW_IAP_REVIEWER_EMAIL?.trim().toLowerCase();
  const userId = process.env.DEV_USER_ID?.trim();
  const iapService = audience?.match(
    /^\/projects\/[0-9]+\/locations\/[a-z0-9-]+\/services\/(onetrickui-[a-z0-9-]+)$/,
  )?.[1];
  const sessionSecret = process.env.PREVIEW_SESSION_SECRET;

  if (
    !branch ||
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(branch) ||
    !apiUrl ||
    !URL.canParse(apiUrl) ||
    !audience ||
    iapService !== `onetrickui-${branch}` ||
    process.env.K_SERVICE !== iapService ||
    !reviewerEmail ||
    !userId ||
    !sessionSecret?.trim()
  ) {
    return undefined;
  }

  const api = new URL(apiUrl);
  const service =
    databaseId === 'sandbox' ? 'onetrick-sandbox' : `onetrick-${branch}`;
  if (
    !databaseId ||
    (databaseId !== 'sandbox' && databaseId !== `sbx-${branch}`) ||
    api.protocol !== 'https:' ||
    api.username ||
    api.password ||
    api.port ||
    api.pathname !== '/' ||
    api.search ||
    api.hash ||
    !api.hostname.startsWith(`${service}-`) ||
    !api.hostname.endsWith('.run.app')
  ) {
    return undefined;
  }

  return {
    branch,
    databaseId,
    apiUrl: api.origin,
    audience,
    reviewerEmail,
    userId,
    sessionSecret,
  };
}
