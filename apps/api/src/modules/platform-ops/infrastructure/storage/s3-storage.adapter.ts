import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type {
  StorageAdapter,
  StorageAdapterConfirmRequest,
  StorageAdapterRequest,
  StorageConfirmation,
  StorageDownloadAuthorization,
  StorageUploadLocation,
} from '../../contracts/storage/storage.port';
import { encodeS3PathSegment, presignS3Url, type S3Credentials } from './s3-presign';

export type S3StorageConfig = {
  endpoint: string;
  region: string;
  bucket: string;
  credentials: S3Credentials;
};

const UPLOAD_EXPIRY_SECONDS = 2 * 60 * 60;
const DOWNLOAD_EXPIRY_SECONDS = 15 * 60;
const SERVER_REQUEST_EXPIRY_SECONDS = 5 * 60;

const S3_ENV = {
  endpoint: 'PRISM_STORAGE_S3_ENDPOINT',
  region: 'PRISM_STORAGE_S3_REGION',
  bucket: 'PRISM_STORAGE_S3_BUCKET',
  accessKeyId: 'PRISM_STORAGE_S3_ACCESS_KEY_ID',
  secretAccessKey: 'PRISM_STORAGE_S3_SECRET_ACCESS_KEY',
} as const;

export function s3StorageAdapterFromEnv(read: (name: string) => string | undefined) {
  const value = (key: keyof typeof S3_ENV) => read(S3_ENV[key])?.trim() ?? '';
  const missing = (Object.keys(S3_ENV) as Array<keyof typeof S3_ENV>).filter((key) => !value(key)).map((key) => S3_ENV[key]);
  if (missing.length > 0) throw new Error(`${missing.join(', ')} required when PRISM_STORAGE_PROVIDER=s3`);
  const sessionToken = read('PRISM_STORAGE_S3_SESSION_TOKEN')?.trim();
  return new S3StorageAdapter({
    endpoint: value('endpoint'),
    region: value('region'),
    bucket: value('bucket'),
    credentials: { accessKeyId: value('accessKeyId'), secretAccessKey: value('secretAccessKey'), ...(sessionToken ? { sessionToken } : {}) },
  });
}

function parseS3Endpoint(value: string) {
  const endpoint = new URL(value);
  if (endpoint.protocol !== 'https:' && endpoint.protocol !== 'http:') throw new Error('S3 storage endpoint must be an HTTP(S) URL');
  if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
    throw new Error('S3 storage endpoint must not carry credentials, a query or a fragment');
  }
  return endpoint;
}

@Injectable()
export class S3StorageAdapter implements StorageAdapter {
  readonly providerName = 's3';
  private readonly origin: string;
  private readonly basePath: string;

  constructor(private readonly config: S3StorageConfig) {
    const required = [config.endpoint, config.region, config.bucket, config.credentials.accessKeyId, config.credentials.secretAccessKey];
    if (required.some((value) => !value.trim())) {
      throw new Error('S3 storage endpoint, region, bucket, access key ID and secret access key are required');
    }
    const endpoint = parseS3Endpoint(config.endpoint);
    this.origin = endpoint.origin;
    this.basePath = endpoint.pathname.replace(/\/+$/, '');
  }

  async requestUploadLocation(input: StorageAdapterRequest): Promise<StorageUploadLocation> {
    return {
      providerName: this.providerName,
      providerObjectKey: input.providerObjectKey,
      uploadUrl: this.presign('PUT', input.providerObjectKey, UPLOAD_EXPIRY_SECONDS),
      expiresAt: new Date(Date.now() + UPLOAD_EXPIRY_SECONDS * 1000),
    };
  }

  async confirmUpload(input: StorageAdapterConfirmRequest): Promise<StorageConfirmation> {
    if (input.bytes) {
      await this.send('PUT', input.providerObjectKey, {
        body: Buffer.from(input.bytes),
        headers: { 'Content-Type': input.contentType },
      });
    }
    const response = await this.send('GET', input.providerObjectKey);
    const observedBytes = new Uint8Array(await response.arrayBuffer());
    return {
      providerName: this.providerName,
      providerObjectKey: input.providerObjectKey,
      byteSize: observedBytes.byteLength,
      checksumSha256: createHash('sha256').update(observedBytes).digest('hex'),
      observedBytes,
    };
  }

  async issueDownloadAuthorization(input: StorageAdapterRequest): Promise<StorageDownloadAuthorization> {
    return {
      providerName: this.providerName,
      providerObjectKey: input.providerObjectKey,
      downloadUrl: this.presign('GET', input.providerObjectKey, DOWNLOAD_EXPIRY_SECONDS),
      expiresAt: new Date(Date.now() + DOWNLOAD_EXPIRY_SECONDS * 1000),
    };
  }

  async deleteObject(input: { objectId: string; providerObjectKey: string }) {
    const response = await this.send('DELETE', input.providerObjectKey, {}, [404]);
    await response.arrayBuffer();
  }

  private presign(method: 'GET' | 'PUT' | 'DELETE', objectKey: string, expiresInSeconds: number) {
    return presignS3Url({
      method,
      origin: this.origin,
      encodedPath: this.objectPath(objectKey),
      region: this.config.region,
      credentials: this.config.credentials,
      expiresInSeconds,
    });
  }

  private async send(method: 'GET' | 'PUT' | 'DELETE', objectKey: string, init: RequestInit = {}, tolerated: number[] = []) {
    const response = await fetch(this.presign(method, objectKey, SERVER_REQUEST_EXPIRY_SECONDS), { ...init, method });
    if (!response.ok && !tolerated.includes(response.status)) {
      await response.arrayBuffer().catch(() => undefined);
      throw new Error(`S3 storage ${method} request failed (${response.status})`);
    }
    return response;
  }

  private objectPath(objectKey: string) {
    const segments = [this.config.bucket, ...objectKey.split('/')];
    return `${this.basePath}/${segments.map(encodeS3PathSegment).join('/')}`;
  }
}
