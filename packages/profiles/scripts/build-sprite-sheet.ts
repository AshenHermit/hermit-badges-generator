import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Jimp } from 'jimp';

const scriptsDir = dirname(fileURLToPath(import.meta.url));
export const packageRoot = resolve(scriptsDir, '..');

const FRAME_COUNT = 50;
const FRAME_WIDTH = 480;
const FRAME_HEIGHT = 198;
const FRAME_HALF_WIDTH = FRAME_WIDTH / 2;

export async function buildSpriteSheet(
  root: string = packageRoot,
): Promise<string> {
  const frameDir = resolve(root, 'src/crab-badge/assets/frame_1/frames');
  const outputPath = resolve(root, 'src/crab-badge/assets/frame_1/sprite.png');
  const frames: Awaited<ReturnType<typeof Jimp.read>>[] = [];

  for (let index = 1; index <= FRAME_COUNT; index += 1) {
    const framePath = resolve(
      frameDir,
      `frame${String(index).padStart(4, '0')}.png`,
    );
    let frame: (typeof frames)[number];
    try {
      frame = await Jimp.read(readFileSync(framePath));
    } catch (error) {
      throw new Error(
        `Cannot read authored frame ${index}: ${framePath}`,
        { cause: error },
      );
    }
    if (frame.width !== FRAME_WIDTH || frame.height !== FRAME_HEIGHT) {
      throw new Error(
        `Authored frame ${index} must be ${FRAME_WIDTH}x${FRAME_HEIGHT}, got ${frame.width}x${frame.height}`,
      );
    }
    frames.push(frame);
  }

  const sheet = new Jimp({
    width: FRAME_WIDTH,
    height: FRAME_HEIGHT * FRAME_COUNT,
    color: 0x00000000,
  });
  frames.forEach((frame, index) => {
    sheet.composite(frame, 0, index * FRAME_HEIGHT);
  });

  mkdirSync(dirname(outputPath), { recursive: true });
  const firstFrame = frames[0];
  if (!firstFrame) throw new Error('No authored frames were loaded');
  const outputs: Array<[string, Buffer]> = [
    [outputPath, await sheet.getBuffer('image/png')],
    [
      resolve(dirname(outputPath), 'frame_left.png'),
      await firstFrame
        .clone()
        .crop({ x: 0, y: 0, w: FRAME_HALF_WIDTH, h: FRAME_HEIGHT })
        .getBuffer('image/png'),
    ],
    [
      resolve(dirname(outputPath), 'frame_right.png'),
      await firstFrame
        .clone()
        .crop({ x: FRAME_HALF_WIDTH, y: 0, w: FRAME_HALF_WIDTH, h: FRAME_HEIGHT })
        .getBuffer('image/png'),
    ],
  ];
  for (const [target, buffer] of outputs) {
    const tmpPath = `${target}.tmp`;
    writeFileSync(tmpPath, buffer);
    renameSync(tmpPath, target);
  }
  return outputPath;
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (invokedPath === resolve(fileURLToPath(import.meta.url))) {
  await buildSpriteSheet();
}
