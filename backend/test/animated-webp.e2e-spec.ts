import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from './helpers/create-app';

const BASE = '/api/v1/generate?template=mglaroute-badge&left=Hello&right=World&format=webp';

describe('animated webp generation', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (url: string) => request(app.getHttpServer()).get(url);

  it('serves an animated webp with alpha, correct headers and dimensions', async () => {
    const res = await get(`${BASE}&animation=hue&height=80`).expect(200);
    const body = res.body as Buffer;

    expect(res.headers['content-type']).toContain('image/webp');
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(body.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(body.subarray(8, 12).toString('ascii')).toBe('WEBP');

    const metadata = await sharp(body).metadata();
    expect(metadata.format).toBe('webp');
    expect(metadata.pages).toBeGreaterThan(1);
    expect(metadata.height).toBe(80);

    const raw = await sharp(body, { animated: true }).ensureAlpha().raw().toBuffer();
    const channels = 4;
    const alpha = [...raw.subarray(0, 80 * metadata.width! * channels)].filter(
      (_, index) => index % channels === 3,
    );
    expect(alpha.some((value) => value < 255)).toBe(true);
  }, 60000);

  it('keeps static webp output single-frame', async () => {
    const res = await get(`${BASE}&animation=none&height=80`).expect(200);
    const metadata = await sharp(res.body as Buffer).metadata();

    expect(res.headers['content-type']).toContain('image/webp');
    expect(metadata.format).toBe('webp');
    expect(metadata.pages ?? 1).toBe(1);
  }, 60000);

  it('rejects unknown animation slugs for webp', async () => {
    const res = await get(`${BASE}&animation=missing`).expect(400);

    expect(res.body.message).toContain('unknown animation slug');
  }, 60000);

  it('returns byte-identical bytes for identical animated requests', async () => {
    const a = (await get(`${BASE}&animation=hue`).expect(200)).body as Buffer;
    const b = (await get(`${BASE}&animation=hue`).expect(200)).body as Buffer;

    expect(a.equals(b)).toBe(true);
  }, 60000);
});
