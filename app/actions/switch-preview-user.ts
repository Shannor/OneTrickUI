import { data, redirectDocument } from 'react-router';
import { getAuth, signInToPreview } from '~/.server/auth';
import { getPreviewConfig, isLocalDevLogin } from '~/.server/preview-config';
import { previewFixtures } from '~/lib/preview-fixtures';

const headers = { 'Cache-Control': 'private, no-store' };

export async function action({ request }: { request: Request }) {
  const preview = getPreviewConfig();
  if (!preview || isLocalDevLogin()) {
    throw new Response('Not Found', { status: 404, headers });
  }
  if (request.method !== 'POST') {
    throw new Response('Method Not Allowed', { status: 405, headers });
  }
  if (
    request.headers.get('Origin') !== new URL(request.url).origin ||
    !(await getAuth(request))
  ) {
    throw new Response('Forbidden', { status: 403, headers });
  }
  const userId = await request.formData().then(
    (form) => form.get('userId'),
    () => null,
  );
  if (
    typeof userId !== 'string' ||
    !previewFixtures.some((fixture) => fixture.id === userId)
  ) {
    return data(
      { error: 'Choose a preview account.' },
      { status: 400, headers },
    );
  }

  try {
    const response = await signInToPreview(request, preview, userId);
    return redirectDocument(`/profile/${userId}`, {
      status: 303,
      headers: response.headers,
    });
  } catch (error) {
    if (error instanceof Response && error.status === 503) {
      return data(
        { error: 'This account is unavailable in this sandbox.' },
        { status: 503, headers },
      );
    }
    throw error;
  }
}
