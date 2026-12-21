import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from './helpers/create-app';

const BASE = '/api/v1/generate?template=mglaroute-badge&left=Hello&right=World&format=webp';

async function rawFrames(buffer: Buffer): Promise<Buffer[]> {
  const metadata = await sharp(buffer).metadata();
  const raw = await sharp(buffer, { animated: true }).ensureAlpha().raw().toBuffer();
  const frameSize = metadata.width! * metadata.height! * 4;
  const count = metadata.pages ?? 1;
  return Array.from({ length: count }, (_, index) =>
    raw.subarray(index * frameSize, (index + 1) * frameSize),
  );
}

function webpAnimation(buffer: Buffer): { frames: number; loopCount: number } {
  const chunks: Array<{ fourCC: string; data: Buffer }> = [];
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const fourCC = buffer.subarray(offset, offset + 4).toString('ascii');
    const size = buffer.readUInt32LE(offset + 4);
    const dataOffset = offset + 8;
    if (dataOffset + size > buffer.length) break;
    chunks.push({ fourCC, data: buffer.subarray(dataOffset, dataOffset + size) });
    offset = dataOffset + size + (size % 2);
  }
  const anim = chunks.find((chunk) => chunk.fourCC === 'ANIM');
  return {
    frames: chunks.filter((chunk) => chunk.fourCC === 'ANMF').length,
    loopCount: anim ? anim.data.readUInt16LE(4) : -1,
  };
}

function meanChannelDifference(a: Buffer, b: Buffer): number {
  let total = 0;
  for (let index = 0; index < a.length; index += 4) {
    for (let channel = 0; channel < 4; channel += 1) {
      total += Math.abs(a[index + channel] - b[index + channel]);
    }
  }
  return total / a.length;
}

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
    expect(metadata.pages).toBe(48);
    expect(metadata.height).toBe(80);
    expect(webpAnimation(body)).toEqual({ frames: 48, loopCount: 0 });

    const frames = await rawFrames(body);
    const alpha = [...frames[0]].filter((_, index) => index % 4 === 3);
    expect(alpha.some((value) => value < 255)).toBe(true);
  }, 60000);

  it('uses the same 48-frame sequence as the gif profile', async () => {
    const webp = (await get(`${BASE}&animation=hue&height=80`).expect(200)).body as Buffer;
    const gif = (
      await get(`${BASE.replace('format=webp', 'format=gif')}&animation=hue&height=80`).expect(200)
    ).body as Buffer;
    const webpFrames = await rawFrames(webp);
    const gifFrames = await rawFrames(gif);

    expect(webpFrames).toHaveLength(48);
    expect(gifFrames).toHaveLength(48);
    const worst = Math.max(
      ...webpFrames.map((frame, index) => meanChannelDifference(frame, gifFrames[index])),
    );
    expect(worst).toBeLessThan(20);
  }, 60000);

  it('keeps static webp output single-frame and byte-identical', async () => {
    const first = (await get(`${BASE}&animation=none&height=80`).expect(200)).body as Buffer;
    const second = (await get(`${BASE}&animation=none&height=80`).expect(200)).body as Buffer;
    const metadata = await sharp(first).metadata();

    expect(first.equals(second)).toBe(true);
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
