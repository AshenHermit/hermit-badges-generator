import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from './helpers/create-app';

const GIF_MAGIC = Buffer.from('GIF89a', 'ascii');
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const BASE = '/api/v1/generate?template=mglaroute-badge&left=Hello&right=World&format=gif';

describe('animated gif generation', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (url: string) => request(app.getHttpServer()).get(url);

  it('serves an animated 48-frame gif with correct headers and dimensions', async () => {
    const res = await get(`${BASE}&animation=hue&height=80`).expect(200);
    const body = res.body as Buffer;

    expect(res.headers['content-type']).toContain('image/gif');
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(body.subarray(0, 6).toString('ascii')).toBe('GIF89a');
    expect(body.subarray(0, 6).equals(GIF_MAGIC)).toBe(true);

    const meta = await sharp(body).metadata();
    expect(meta.format).toBe('gif');
    expect(meta.height).toBe(80);
    expect(meta.pages).toBeGreaterThan(1);
    expect(meta.pages).toBe(48);
  }, 60000);

  it('produces visually distinct frames for the hue animation', async () => {
    const res = await get(`${BASE}&animation=hue&height=80`).expect(200);
    const body = res.body as Buffer;
    const meta = await sharp(body).metadata();
    const pages = await sharp(body, { animated: true })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const perFrame = pages.info.size / (meta.pages ?? 1);
    const unique = new Set<string>();
    const { createHash } = await import('node:crypto');
    for (let i = 0; i < (meta.pages ?? 1); i += 1) {
      unique.add(
        createHash('sha256')
          .update(pages.data.subarray(i * perFrame, (i + 1) * perFrame))
          .digest('hex'),
      );
    }
    expect(unique.size).toBeGreaterThan(1);
  }, 60000);

  it('rejects an unknown animation slug with 400', async () => {
    await get(`${BASE}&animation=bogus`).expect(400);
  });

  it('serves a single-frame gif for animation=none on the garrison template', async () => {
    const res = await get('/api/v1/generate?template=garrison-cat-badge&left=Hello&right=World&format=gif&animation=none').expect(200);
    const body = res.body as Buffer;
    expect(body.subarray(0, 6).equals(GIF_MAGIC)).toBe(true);
    expect((await sharp(body).metadata()).pages).toBe(1);
  }, 30000);

  it('serves a distinct-frame jitter gif for the garrison template', async () => {
    const res = await get('/api/v1/generate?template=garrison-cat-badge&left=Hello&right=World&format=gif&animation=jitter&height=80').expect(200);
    const body = res.body as Buffer;
    expect(body.subarray(0, 6).equals(GIF_MAGIC)).toBe(true);

    const meta = await sharp(body).metadata();
    expect(meta.height).toBe(80);
    expect(meta.pages).toBe(8);

    const pages = await sharp(body, { animated: true })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const perFrame = pages.info.size / (meta.pages ?? 1);
    const unique = new Set<string>();
    const { createHash } = await import('node:crypto');
    for (let i = 0; i < (meta.pages ?? 1); i += 1) {
      unique.add(
        createHash('sha256')
          .update(pages.data.subarray(i * perFrame, (i + 1) * perFrame))
          .digest('hex'),
      );
    }
    expect(unique.size).toBeGreaterThan(1);
  }, 90000);

  it('keeps the jitter badge layout close to the static badge', async () => {
    const left = encodeURIComponent('Howooeased asdasd asd');
    const base = `/api/v1/generate?template=garrison-cat-badge&left=${left}&right=Wov&height=80`;
    const staticBody = (await get(`${base}&format=png&animation=none`).expect(200)).body as Buffer;
    const gifBody = (await get(`${base}&format=gif&animation=jitter`).expect(200)).body as Buffer;

    const normalize = (input: Buffer, page?: number) =>
      sharp(input, page === undefined ? {} : { page })
        .resize(240, 60)
        .greyscale()
        .raw()
        .toBuffer();
    const [staticRaw, jitterRaw] = await Promise.all([
      normalize(staticBody),
      normalize(gifBody, 0),
    ]);
    let diff = 0;
    for (let i = 0; i < staticRaw.length; i += 1) {
      diff += Math.abs(staticRaw[i] - jitterRaw[i]);
    }

    // The shader shifts pixels by ~1px; a wrapped second text line or a
    // cropped frame (the old SVG rasterization bug) moves this above 50.
    expect(diff / staticRaw.length).toBeLessThan(35);
  }, 90000);

  it('serves a single-frame gif for animation=none on the demo template', async () => {
    const res = await get(`${BASE}&animation=none`).expect(200);
    const body = res.body as Buffer;
    expect(body.subarray(0, 6).equals(GIF_MAGIC)).toBe(true);
    expect((await sharp(body).metadata()).pages).toBe(1);
  }, 30000);

  it('advances the crab badge GIF frame for the idle animation', async () => {
    const res = await get(
      '/api/v1/generate?animation=idle&color=%237EC17E&format=gif&height=60&left=Hawoo&right=Wovd&template=crab-badge&textColor=%23a64604',
    ).expect(200);
    const body = res.body as Buffer;
    const meta = await sharp(body).metadata();
    expect(meta.pages).toBe(50);
    const totalDelay = (meta.delay ?? []).reduce((sum, delay) => sum + delay, 0);
    expect(totalDelay / 50).toBeGreaterThan(41);
    expect(totalDelay / 50).toBeLessThan(42);

    const pages = await sharp(body, { animated: true })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const perFrame = pages.info.size / (meta.pages ?? 1);
    const { createHash } = await import('node:crypto');
    const unique = new Set<string>();
    for (let i = 0; i < (meta.pages ?? 1); i += 1) {
      unique.add(
        createHash('sha256')
          .update(pages.data.subarray(i * perFrame, (i + 1) * perFrame))
          .digest('hex'),
      );
    }

    expect(unique.size).toBeGreaterThan(1);
  }, 90000);

  it('validates animation but ignores it for the default png format', async () => {
    const res = await get('/api/v1/generate?template=mglaroute-badge&left=Hello&right=World&animation=hue').expect(200);
    const body = res.body as Buffer;
    expect(body.subarray(0, 8).equals(PNG_MAGIC)).toBe(true);
  });
});

describe('deterministic animated gif generation (cache disabled)', () => {
  const originalCacheDisabled = process.env.CACHE_DISABLED;
  let app: INestApplication;

  beforeAll(async () => {
    process.env.CACHE_DISABLED = '1';
    app = await createApp();
  });

  afterAll(async () => {
    await app.close();
    if (originalCacheDisabled === undefined) delete process.env.CACHE_DISABLED;
    else process.env.CACHE_DISABLED = originalCacheDisabled;
  });

  const get = (url: string) => request(app.getHttpServer()).get(url);

  it('returns byte-identical bytes for identical and reordered queries', async () => {
    const a = (await get(`${BASE}&animation=hue`).expect(200)).body as Buffer;
    const b = (await get(`${BASE}&animation=hue`).expect(200)).body as Buffer;
    const c = (await get('/api/v1/generate?right=World&animation=hue&format=gif&left=Hello&height=60&template=mglaroute-badge').expect(200)).body as Buffer;

    expect(a.equals(b)).toBe(true);
    expect(a.equals(c)).toBe(true);
  }, 60000);
});
