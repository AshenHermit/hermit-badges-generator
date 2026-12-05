import {
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Res,
} from '@nestjs/common';
import * as nodeFs from 'node:fs';
import * as path from 'node:path';

type FsLike = Pick<typeof nodeFs, 'statSync' | 'createReadStream'>;
type Range = { start: number; end: number };

export type FileResponse = {
  status(code: number): unknown;
  setHeader(name: string, value: string | number): unknown;
  send(body: Buffer): unknown;
  end(): unknown;
};

const CONTENT_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
};

/** Parse a single HTTP byte range. `undefined` means no header is present. */
function parseByteRange(header: string | undefined, size: number): Range | null | undefined {
  if (!header) return undefined;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || match[1] === '' || match[2] === '') return null;
  const first = Number(match[1]);
  const last = match[2] === '' ? size - 1 : Number(match[2]);
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last)) return null;
  if (first >= size || last < first) return null;
  return { start: first, end: Math.min(last, size - 1) };
}

@Controller('v1/assets')
export class AssetsController {
  private readonly root = path.resolve(process.cwd(), 'assets');

  /** Injectable only for unit tests; keep a no-arg constructor for Nest DI. */
  fs: FsLike = nodeFs;

  @Get('*path')
  get(
    @Param() params: { path?: string | string[] },
    @Headers('range') rangeHeaderValue: string | string[] | undefined,
    @Res() res: FileResponse,
  ): void {
    const raw = params.path;
    const segments = Array.isArray(raw)
      ? raw
      : typeof raw === 'string'
        ? raw.split(/[\\/]/)
        : [];
    const target = path.resolve(this.root, ...segments);
    const insideRoot =
      target !== this.root && target.startsWith(this.root + path.sep);
    if (
      !segments.length ||
      !insideRoot ||
      !this.fs.statSync(target, { throwIfNoEntry: false })?.isFile()
    ) {
      throw new NotFoundException();
    }

    const size = this.fs.statSync(target).size;
    const rangeHeader = Array.isArray(rangeHeaderValue)
      ? rangeHeaderValue[0]
      : rangeHeaderValue;
    const range = parseByteRange(rangeHeader, size);
    if (range === null) {
      res.status(416);
      res.setHeader('Content-Range', `bytes */${size}`);
      res.end();
      return;
    }

    const start = range?.start ?? 0;
    const end = range?.end ?? size - 1;
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader(
      'Content-Type',
      CONTENT_TYPES[path.extname(target).toLowerCase()] ??
        'application/octet-stream',
    );
    res.setHeader('Content-Length', end - start + 1);
    if (range) {
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
    }
    const stream = this.fs.createReadStream(target, { start, end });
    stream.on('error', () => {
      res.end();
    });
    stream.pipe(res as never);
  }
}
