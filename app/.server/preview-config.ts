export function isLocalDevLogin() {
  return (
    process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test'
  );
}

export function getPreviewConfig() {
  const branch = process.env.PREVIEW_BRANCH?.trim();
  const databaseId = process.env.FIRESTORE_DATABASE_ID?.trim();
  const apiUrl = process.env.API_URL?.trim();
  const token = process.env.PREVIEW_LOGIN_TOKEN;
  const sessionSecret = process.env.PREVIEW_SESSION_SECRET;

  if (
    !branch ||
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(branch) ||
    !apiUrl ||
    !URL.canParse(apiUrl) ||
    !token?.trim() ||
    !sessionSecret?.trim() ||
    sessionSecret === token
  ) {
    return undefined;
  }

  const api = new URL(apiUrl);
  const service =
    databaseId === 'sandbox' ? 'onetrick-sandbox' : `onetrick-${branch}`;
  if (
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

  return { branch, databaseId, apiUrl: api.origin, token, sessionSecret };
}
