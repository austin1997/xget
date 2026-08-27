import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import worker from '../../src/index.js';

/** @type {ExecutionContext} */
const executionContext = {
  waitUntil() {},
  passThroughOnException() {}
};

describe('Authentication Header Forwarding', () => {
  /** @type {{ match: ReturnType<typeof vi.fn>, put: ReturnType<typeof vi.fn> }} */
  let cacheDefault;

  beforeEach(() => {
    cacheDefault = {
      match: vi.fn(async () => null),
      put: vi.fn(async () => undefined)
    };

    vi.stubGlobal('caches', { default: cacheDefault });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('forwards Authorization for authenticated file requests and disables caching', async () => {
    const authToken = 'Bearer ghp_test_token_12345';
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, {
        status: 200,
        headers: { 'Content-Type': 'text/plain' }
      })
    );

    const response = await worker.fetch(
      new Request('https://example.com/gh/test/private-repo/README.md', {
        method: 'HEAD',
        headers: {
          Authorization: authToken
        }
      }),
      {},
      executionContext
    );

    expect(response.status).toBe(200);
    expect(new Headers(fetchSpy.mock.calls[0][1]?.headers).get('Authorization')).toBe(authToken);
    expect(cacheDefault.match).not.toHaveBeenCalled();
    expect(cacheDefault.put).not.toHaveBeenCalled();
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('forwards Authorization for Hugging Face API passthrough requests', async () => {
    const authToken = 'Bearer hf_test_token_12345';
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('{}', {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    );

    const response = await worker.fetch(
      new Request('https://example.com/hf/api/models/test-private-model', {
        method: 'GET',
        headers: {
          Authorization: authToken
        }
      }),
      {},
      executionContext
    );

    expect(response.status).toBe(200);
    expect(new Headers(fetchSpy.mock.calls[0][1]?.headers).get('Authorization')).toBe(authToken);
    expect(cacheDefault.match).not.toHaveBeenCalled();
    expect(cacheDefault.put).not.toHaveBeenCalled();
  });

  it('forwards Authorization for authenticated PyPI index requests', async () => {
    const authToken = 'Basic dGVzdDp0ZXN0MTIzNDU=';
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
      })
    );

    const response = await worker.fetch(
      new Request('https://example.com/pypi/simple/private-package/', {
        method: 'HEAD',
        headers: {
          Authorization: authToken
        }
      }),
      {},
      executionContext
    );

    expect(response.status).toBe(200);
    expect(new Headers(fetchSpy.mock.calls[0][1]?.headers).get('Authorization')).toBe(authToken);
    expect(cacheDefault.match).not.toHaveBeenCalled();
    expect(cacheDefault.put).not.toHaveBeenCalled();
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('forwards Authorization for gated Hugging Face model downloads', async () => {
    const authToken = 'Bearer hf_authenticated_token';
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    );

    const response = await worker.fetch(
      new Request('https://example.com/hf/meta-llama/Llama-2-7b/resolve/main/config.json', {
        headers: {
          Authorization: authToken
        }
      }),
      {},
      executionContext
    );

    expect(response.status).toBe(200);
    expect(new Headers(fetchSpy.mock.calls[0][1]?.headers).get('Authorization')).toBe(authToken);
    expect(cacheDefault.match).not.toHaveBeenCalled();
    expect(cacheDefault.put).not.toHaveBeenCalled();
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('treats API key headers as sensitive and disables shared caching', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('ok', {
        status: 200,
        headers: { 'Content-Type': 'text/plain' }
      })
    );

    const response = await worker.fetch(
      new Request('https://example.com/gh/test/private-repo/README.md', {
        headers: {
          'X-API-Key': 'private-api-key'
        }
      }),
      {},
      executionContext
    );

    expect(response.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(cacheDefault.match).not.toHaveBeenCalled();
    expect(cacheDefault.put).not.toHaveBeenCalled();
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('strips credentials and API keys when an authenticated redirect crosses origins', async () => {
    const authToken = 'Bearer hf_private_token';
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { Location: 'https://cdn.example.net/private/model.bin' }
        })
      )
      .mockResolvedValueOnce(
        new Response('model', {
          status: 200,
          headers: { 'Content-Type': 'application/octet-stream' }
        })
      );

    const response = await worker.fetch(
      new Request('https://example.com/hf/api/models/private-model', {
        headers: {
          Authorization: authToken,
          Cookie: 'session=secret',
          'X-API-Key': 'api-secret',
          'X-Goog-API-Key': 'google-secret'
        }
      }),
      {},
      executionContext
    );

    expect(response.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    const firstHeaders = new Headers(fetchSpy.mock.calls[0][1]?.headers);
    expect(firstHeaders.get('Authorization')).toBe(authToken);
    expect(firstHeaders.get('Cookie')).toBe('session=secret');
    expect(firstHeaders.get('X-API-Key')).toBe('api-secret');
    expect(fetchSpy.mock.calls[0][1]?.redirect).toBe('manual');

    expect(String(fetchSpy.mock.calls[1][0])).toBe('https://cdn.example.net/private/model.bin');
    const redirectedHeaders = new Headers(fetchSpy.mock.calls[1][1]?.headers);
    expect(redirectedHeaders.get('Authorization')).toBeNull();
    expect(redirectedHeaders.get('Cookie')).toBeNull();
    expect(redirectedHeaders.get('Proxy-Authorization')).toBeNull();
    expect(redirectedHeaders.get('X-API-Key')).toBeNull();
    expect(redirectedHeaders.get('API-Key')).toBeNull();
    expect(redirectedHeaders.get('X-Goog-API-Key')).toBeNull();
  });

  it('preserves credentials across same-origin redirects', async () => {
    const authToken = 'Bearer hf_private_token';
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { Location: '/api/models/private-model-final' }
        })
      )
      .mockResolvedValueOnce(
        new Response('{}', {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      );

    const response = await worker.fetch(
      new Request('https://example.com/hf/api/models/private-model', {
        headers: {
          Authorization: authToken
        }
      }),
      {},
      executionContext
    );

    expect(response.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(String(fetchSpy.mock.calls[1][0])).toBe(
      'https://huggingface.co/api/models/private-model-final'
    );
    expect(new Headers(fetchSpy.mock.calls[1][1]?.headers).get('Authorization')).toBe(authToken);
  });

  it('refuses to replay authenticated request bodies on body-preserving redirects', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, {
        status: 307,
        headers: { Location: 'https://other.example.net/v1/messages' }
      })
    );

    const response = await worker.fetch(
      new Request('https://example.com/ip/anthropic/v1/messages', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer private-token',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ model: 'test', messages: [] })
      }),
      {},
      executionContext
    );

    expect(response.status).toBe(409);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
