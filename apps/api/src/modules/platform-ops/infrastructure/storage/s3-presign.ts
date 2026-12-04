import { createHash, createHmac } from 'node:crypto';

export type S3Credentials = {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
};

export type S3PresignRequest = {
  method: 'GET' | 'PUT' | 'DELETE';
  origin: string;
  encodedPath: string;
  region: string;
  credentials: S3Credentials;
  expiresInSeconds: number;
  now?: Date;
};

const ALGORITHM = 'AWS4-HMAC-SHA256';
const SERVICE = 's3';
const MAX_EXPIRY_SECONDS = 7 * 24 * 60 * 60;

export function encodeS3PathSegment(segment: string) {
  return encodeURIComponent(segment).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function hmac(key: Buffer | string, value: string) {
  return createHmac('sha256', key).update(value, 'utf8').digest();
}

function amzTimestamp(now: Date) {
  return now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export function presignS3Url(request: S3PresignRequest): string {
  if (!Number.isInteger(request.expiresInSeconds) || request.expiresInSeconds < 1 || request.expiresInSeconds > MAX_EXPIRY_SECONDS) {
    throw new Error(`S3 presigned URL expiry must be between 1 and ${MAX_EXPIRY_SECONDS} seconds`);
  }
  const origin = new URL(request.origin);
  const amzDate = amzTimestamp(request.now ?? new Date());
  const shortDate = amzDate.slice(0, 8);
  const scope = `${shortDate}/${request.region}/${SERVICE}/aws4_request`;

  const query: Array<[string, string]> = [
    ['X-Amz-Algorithm', ALGORITHM],
    ['X-Amz-Credential', `${request.credentials.accessKeyId}/${scope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(request.expiresInSeconds)],
    ['X-Amz-SignedHeaders', 'host'],
  ];
  if (request.credentials.sessionToken) query.push(['X-Amz-Security-Token', request.credentials.sessionToken]);
  const canonicalQuery = query
    .map(([key, value]) => [encodeS3PathSegment(key), encodeS3PathSegment(value)] as const)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('&');

  const canonicalRequest = [
    request.method,
    request.encodedPath,
    canonicalQuery,
    `host:${origin.host}\n`,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');
  const stringToSign = [ALGORITHM, amzDate, scope, createHash('sha256').update(canonicalRequest, 'utf8').digest('hex')].join('\n');
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${request.credentials.secretAccessKey}`, shortDate), request.region), SERVICE), 'aws4_request');
  const signature = createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');

  return `${origin.protocol}//${origin.host}${request.encodedPath}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}
