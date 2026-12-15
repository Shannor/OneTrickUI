import type { PassThrough } from 'node:stream';
import type { RenderToPipeableStreamOptions } from 'react-dom/server';
import { renderToPipeableStream } from 'react-dom/server';
import {
  type EntryContext,
  type LoaderFunctionArgs,
  RouterContextProvider,
} from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerCloudRunApiInterceptor } from '~/.server/cloud-run-auth';
import { getRequestLogger, logServerError } from '~/.server/logger';
import { scheduleOgRendererWarmup } from '~/.server/og-image';

import { handleError, handleRequest, streamTimeout } from './entry.server';

const mockRenderToPipeableStream = vi.hoisted(() => vi.fn());
const mockLogError = vi.hoisted(() => vi.fn());

vi.mock('react-dom/server', () => ({
  renderToPipeableStream: mockRenderToPipeableStream,
}));

vi.mock('~/.server/cloud-run-auth', () => ({
  registerCloudRunApiInterceptor: vi.fn(),
}));

vi.mock('~/.server/og-image', () => ({
  scheduleOgRendererWarmup: vi.fn(),
}));

vi.mock('~/.server/logger', () => ({
  getRequestLogger: vi.fn(() => ({ error: mockLogError })),
  logServerError: vi.fn(),
}));

function makeEntryContext(overrides: Partial<EntryContext> = {}): EntryContext {
  return {
    isSpaMode: false,
    ...overrides,
  } as EntryContext;
}

describe('entry.server', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('registers the Cloud Run interceptor on module load and skips OG warmup outside production', async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'test');

    await import('./entry.server');

    expect(registerCloudRunApiInterceptor).toHaveBeenCalledTimes(1);
    expect(scheduleOgRendererWarmup).not.toHaveBeenCalled();
  });

  it('schedules OG renderer warmup on module load when NODE_ENV is production', async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'production');

    await import('./entry.server');

    expect(registerCloudRunApiInterceptor).toHaveBeenCalledTimes(1);
    expect(scheduleOgRendererWarmup).toHaveBeenCalledTimes(1);
  });

  it('delegates handleError to logServerError with request, params, and context', () => {
    const request = new Request('https://d2onetrick.com/profile/u1');
    const context = new RouterContextProvider();
    const error = new Error('loader failed');

    handleError(error, {
      request,
      params: { id: 'u1' },
      context,
      url: new URL(request.url),
      pattern: '/profile/:id',
    } as unknown as LoaderFunctionArgs);

    expect(logServerError).toHaveBeenCalledWith(error, {
      request,
      params: { id: 'u1' },
      context,
    });
  });

  it('short-circuits HEAD requests without invoking renderToPipeableStream', async () => {
    const headers = new Headers({ 'X-Custom': 'yes' });
    const response = (await handleRequest(
      new Request('https://d2onetrick.com/', { method: 'HEAD' }),
      200,
      headers,
      makeEntryContext(),
      new RouterContextProvider(),
    )) as Response;

    expect(mockRenderToPipeableStream).not.toHaveBeenCalled();
    expect(response.status).toBe(200);
    expect(response.headers.get('X-Custom')).toBe('yes');
    expect(response.body).toBeNull();
  });

  it('streams browser responses via onShellReady with Content-Type text/html and clears timeout on completion', async () => {
    vi.useFakeTimers();
    const abort = vi.fn();

    mockRenderToPipeableStream.mockImplementationOnce(
      (_element: unknown, options: RenderToPipeableStreamOptions) => {
        expect(options.onShellReady).toBeTypeOf('function');
        expect(options.onAllReady).toBeUndefined();

        queueMicrotask(() => options.onShellReady?.());
        return {
          pipe: (destination: PassThrough) => {
            destination.end('<!doctype html><html><body>OK</body></html>');
            return destination;
          },
          abort,
        };
      },
    );

    const headers = new Headers({ 'Cache-Control': 'public, max-age=60' });
    const response = (await handleRequest(
      new Request('https://d2onetrick.com/', {
        headers: {
          'user-agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
        },
      }),
      200,
      headers,
      makeEntryContext(),
      new RouterContextProvider(),
    )) as Response;

    expect(renderToPipeableStream).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/html');
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=60');
    await expect(response.text()).resolves.toBe(
      '<!doctype html><html><body>OK</body></html>',
    );

    await vi.advanceTimersByTimeAsync(streamTimeout + 2_000);
    expect(abort).not.toHaveBeenCalled();
  });

  it.each([
    [
      'bot user-agent',
      'Googlebot/2.1 (+http://www.google.com/bot.html)',
      false,
    ],
    [
      'SPA mode for a normal browser',
      'Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36',
      true,
    ],
  ])('waits for onAllReady for %s', async (_label, userAgent, isSpaMode) => {
    mockRenderToPipeableStream.mockImplementationOnce(
      (_element: unknown, options: RenderToPipeableStreamOptions) => {
        expect(options.onAllReady).toBeTypeOf('function');
        expect(options.onShellReady).toBeUndefined();

        queueMicrotask(() => options.onAllReady?.());
        return {
          pipe: (destination: PassThrough) => {
            destination.end('<html>full</html>');
            return destination;
          },
          abort: vi.fn(),
        };
      },
    );

    const response = (await handleRequest(
      new Request('https://d2onetrick.com/profile/u1', {
        headers: { 'user-agent': userAgent },
      }),
      200,
      new Headers(),
      makeEntryContext({ isSpaMode }),
      new RouterContextProvider(),
    )) as Response;

    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe('<html>full</html>');
  });

  it('rejects when onShellError fires', async () => {
    const shellError = new Error('shell render failed');
    mockRenderToPipeableStream.mockImplementationOnce(
      (_element: unknown, options: RenderToPipeableStreamOptions) => {
        queueMicrotask(() => options.onShellError?.(shellError));
        return { pipe: vi.fn(), abort: vi.fn() };
      },
    );

    await expect(
      handleRequest(
        new Request('https://d2onetrick.com/'),
        200,
        new Headers(),
        makeEntryContext(),
        new RouterContextProvider(),
      ),
    ).rejects.toBe(shellError);
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it('sets status 500 on pre-shell onError without duplicate logging, and logs post-shell stream errors', async () => {
    const loadContext = new RouterContextProvider();
    let capturedOptions: RenderToPipeableStreamOptions | undefined;

    mockRenderToPipeableStream.mockImplementationOnce(
      (_element: unknown, options: RenderToPipeableStreamOptions) => {
        capturedOptions = options;
        queueMicrotask(() => {
          options.onError?.(new Error('pre-shell error'), {});
          options.onShellReady?.();
        });
        return {
          pipe: (destination: PassThrough) => {
            destination.end('<html>fallback</html>');
            return destination;
          },
          abort: vi.fn(),
        };
      },
    );

    const response = (await handleRequest(
      new Request('https://d2onetrick.com/'),
      200,
      new Headers(),
      makeEntryContext(),
      loadContext,
    )) as Response;

    expect(response.status).toBe(500);
    expect(mockLogError).not.toHaveBeenCalled();

    const postShellErr = new Error('deferred chunk failed');
    capturedOptions?.onError?.(postShellErr, {});
    expect(getRequestLogger).toHaveBeenCalledWith(loadContext);
    expect(mockLogError).toHaveBeenCalledWith(postShellErr, {
      step: 'stream_render',
    });

    capturedOptions?.onError?.('non-error string failure', {});
    expect(mockLogError).toHaveBeenLastCalledWith(
      expect.objectContaining({ message: 'non-error string failure' }),
      { step: 'stream_render' },
    );
  });

  it('aborts stalled streams after streamTimeout + 1000ms', async () => {
    vi.useFakeTimers();
    const abort = vi.fn();

    mockRenderToPipeableStream.mockImplementationOnce(
      (_element: unknown, options: RenderToPipeableStreamOptions) => {
        queueMicrotask(() => options.onShellReady?.());
        return {
          pipe: (destination: PassThrough) => destination,
          abort,
        };
      },
    );

    await handleRequest(
      new Request('https://d2onetrick.com/'),
      200,
      new Headers(),
      makeEntryContext(),
      new RouterContextProvider(),
    );

    await vi.advanceTimersByTimeAsync(streamTimeout);
    expect(abort).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1_000);
    expect(abort).toHaveBeenCalledTimes(1);
  });
});
