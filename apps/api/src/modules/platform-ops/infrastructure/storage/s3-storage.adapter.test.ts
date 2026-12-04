import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { presignS3Url } from './s3-presign';
import { S3StorageAdapter, s3StorageAdapterFromEnv } from './s3-storage.adapter';

afterEach(() => vi.unstubAllGlobals());

const request = {
  objectId: 'obj_1', eventId: 'evt_1', usage: 'client_document' as const, contentType: 'application/pdf', byteSize: 100,
  checksumSha256: 'a'.repeat(64), providerObjectKey: 'events/evt_1/objects/client_document/obj 1.pdf',
};

function adapter(endpoint = 'https://storage.example.test') {
  return new S3StorageAdapter({
    endpoint,
    region: 'auto',
    bucket: 'prism-private',
    credentials: { accessKeyId: 'AKID', secretAccessKey: 'secret' },
  });
}

describe('presignS3Url', () => {
  it('matches the AWS Signature Version 4 reference presigned GET', () => {
    const url = presignS3Url({
      method: 'GET',
      origin: 'https://examplebucket.s3.amazonaws.com',
      encodedPath: '/test.txt',
      region: 'us-east-1',
      credentials: { accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY' },
      expiresInSeconds: 86400,
      now: new Date('2013-05-24T00:00:00Z'),
    });

    expect(url).toBe('https://examplebucket.s3.amazonaws.com/test.txt'
      + '?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request'
      + '&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host'
      + '&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404');
  });
});

describe('S3StorageAdapter', () => {
  it('issues a two-hour presigned PUT and a fifteen-minute presigned GET for the exact private object path', async () => {
    const startedAt = Date.now();
    const upload = await adapter('https://project.supabase.co/storage/v1/s3/').requestUploadLocation(request);
    const download = await adapter().issueDownloadAuthorization(request);

    const uploadUrl = new URL(upload.uploadUrl);
    expect(uploadUrl.origin + uploadUrl.pathname).toBe('https://project.supabase.co/storage/v1/s3/prism-private/events/evt_1/objects/client_document/obj%201.pdf');
    expect(uploadUrl.searchParams.get('X-Amz-Expires')).toBe('7200');
    expect(uploadUrl.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
    expect(upload.expiresAt.getTime() - startedAt).toBeGreaterThan(2 * 60 * 60 * 1000 - 2_000);
    expect(new URL(download.downloadUrl).searchParams.get('X-Amz-Expires')).toBe('900');
  });

  it('writes server-held bytes, then reads back the stored bytes to compute their content hash', async () => {
    const bytes = Buffer.from('%PDF-1.7\nprovider bytes');
    const fetchMock = vi.fn<typeof fetch>(async (_input, init) => new Response(init?.method === 'GET' ? bytes : null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await adapter().confirmUpload({ ...request, bytes: new Uint8Array(bytes) });

    expect(fetchMock.mock.calls.map(([, init]) => init?.method)).toEqual(['PUT', 'GET']);
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('Content-Type')).toBe('application/pdf');
    expect(result).toMatchObject({ providerName: 's3', byteSize: bytes.byteLength, checksumSha256: createHash('sha256').update(bytes).digest('hex') });
  });

  it('fails confirmation when the provider has no object, and treats deleting a missing object as done', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response('<Error><Code>NoSuchKey</Code></Error>', { status: 404 })));

    await expect(adapter().confirmUpload(request)).rejects.toThrow('S3 storage GET request failed (404)');
    await expect(adapter().deleteObject(request)).resolves.toBeUndefined();
  });

  it.each([
    ['credentials in the endpoint', 'https://user:pass@storage.example.test'],
    ['a non-HTTP endpoint', 'ftp://storage.example.test'],
  ])('refuses %s', (_caseName, endpoint) => {
    expect(() => adapter(endpoint)).toThrow('S3 storage endpoint');
  });

  it('names every missing S3 setting instead of starting without a bucket', () => {
    const env: Record<string, string> = { PRISM_STORAGE_S3_ENDPOINT: 'https://storage.example.test', PRISM_STORAGE_S3_REGION: 'auto' };
    expect(() => s3StorageAdapterFromEnv((name) => env[name]))
      .toThrow('PRISM_STORAGE_S3_BUCKET, PRISM_STORAGE_S3_ACCESS_KEY_ID, PRISM_STORAGE_S3_SECRET_ACCESS_KEY required when PRISM_STORAGE_PROVIDER=s3');
  });
});
