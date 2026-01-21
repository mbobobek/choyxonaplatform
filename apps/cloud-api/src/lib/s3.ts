import { S3Client } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import type { Readable } from 'stream';

const normalizeBaseUrl = (value: string) =>
  value.endsWith('/') ? value.slice(0, -1) : value;

const buildPublicPrefix = () => {
  const base = process.env.S3_PUBLIC_BASE_URL ?? '';
  const bucket = process.env.S3_BUCKET ?? '';
  if (!base || !bucket) {
    return '';
  }
  return `${normalizeBaseUrl(base)}/${bucket}`;
};

export const resolveS3PublicUrl = (key: string) => {
  const prefix = buildPublicPrefix();
  if (!prefix) {
    return '';
  }
  const normalizedKey = key.startsWith('/') ? key.slice(1) : key;
  return `${prefix}/${normalizedKey}`;
};

export const extractKeyFromPublicUrl = (url: string) => {
  const prefix = buildPublicPrefix();
  if (!prefix) {
    return null;
  }
  const normalizedPrefix = `${prefix}/`;
  if (!url.startsWith(normalizedPrefix)) {
    return null;
  }
  return url.slice(normalizedPrefix.length);
};

const getS3Client = (() => {
  let client: S3Client | null = null;
  return () => {
    if (client) {
      return client;
    }
    const accessKey = process.env.S3_ACCESS_KEY;
    const secretKey = process.env.S3_SECRET_KEY;
    if (!accessKey || !secretKey) {
      throw new Error('S3 credentials are not configured.');
    }
    const region = process.env.S3_REGION ?? 'us-east-1';
    const endpoint = process.env.S3_ENDPOINT;
    const forcePathStyle =
      process.env.S3_FORCE_PATH_STYLE === 'true' || !!endpoint;
    client = new S3Client({
      region,
      endpoint,
      forcePathStyle,
      credentials: {
        accessKeyId: accessKey,
        secretAccessKey: secretKey,
      },
    });
    return client;
  };
})();

export const uploadObjectToS3 = async (input: {
  key: string;
  body: Readable;
  contentType: string;
}) => {
  const bucket = process.env.S3_BUCKET;
  const publicBaseUrl = process.env.S3_PUBLIC_BASE_URL;
  if (!bucket || !publicBaseUrl) {
    throw new Error('S3 bucket or public base URL is not configured.');
  }
  const client = getS3Client();
  const upload = new Upload({
    client,
    params: {
      Bucket: bucket,
      Key: input.key,
      Body: input.body,
      ContentType: input.contentType,
    },
  });
  await upload.done();
  return resolveS3PublicUrl(input.key);
};
