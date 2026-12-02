import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';

export function showcaseStorage(env) {
  const provider = env.PRISM_STORAGE_PROVIDER?.trim().toLowerCase();
  if (provider === 'supabase') {
    const url = env.PRISM_STORAGE_SUPABASE_URL?.trim();
    const key = env.PRISM_STORAGE_SUPABASE_SERVICE_ROLE_KEY?.trim();
    const bucket = env.PRISM_STORAGE_SUPABASE_BUCKET?.trim();
    if (!url || !key || !bucket) throw new Error('Set PRISM_STORAGE_SUPABASE_URL, PRISM_STORAGE_SUPABASE_SERVICE_ROLE_KEY and PRISM_STORAGE_SUPABASE_BUCKET in the env file, as the API has them.');
    return supabaseStorage(url, key, bucket);
  }
  if (provider === 'local') {
    const directory = env.PRISM_STORAGE_LOCAL_DIRECTORY?.trim();
    if (!directory) throw new Error('Set PRISM_STORAGE_LOCAL_DIRECTORY in the env file, as the API has it.');
    return localStorage(resolve(directory));
  }
  throw new Error('The showcase stores real files (proposals, statements, contracts), so the env file needs the storage settings the API uses: PRISM_STORAGE_PROVIDER and its PRISM_STORAGE_* values.');
}

const objectPath = (key) => key.split('/').map((segment) => encodeURIComponent(segment)).join('/');

function supabaseStorage(projectUrl, serviceRoleKey, bucket) {
  const base = `${projectUrl.replace(/\/+$/, '')}/storage/v1`;
  const request = async (path, init) => {
    const response = await fetch(`${base}${path}`, { ...init, headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}`, ...init.headers } });
    if (!response.ok) throw new Error(`Storage ${init.method} ${path.split('?')[0]} failed (${response.status}).`);
    await response.arrayBuffer();
  };
  return {
    providerName: 'supabase-storage',
    put: (key, bytes, contentType) => request(`/object/${encodeURIComponent(bucket)}/${objectPath(key)}`, { method: 'POST', headers: { 'Content-Type': contentType, 'x-upsert': 'true' }, body: new Blob([bytes], { type: contentType }) }),
    remove: async (keys) => {
      for (let index = 0; index < keys.length; index += 100) {
        await request(`/object/${encodeURIComponent(bucket)}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: keys.slice(index, index + 100).map(objectPath) }) });
      }
    },
  };
}

function localStorage(root) {
  const pathOf = (key) => {
    const path = resolve(join(root, key));
    if (isAbsolute(key) || !path.startsWith(`${root}${sep}`)) throw new Error('Invalid storage object key.');
    return path;
  };
  return {
    providerName: 'local-filesystem-development',
    put: async (key, bytes) => { const path = pathOf(key); await mkdir(dirname(path), { recursive: true }); await writeFile(path, bytes); },
    remove: async (keys) => { for (const key of keys) await rm(pathOf(key), { force: true }); },
  };
}
