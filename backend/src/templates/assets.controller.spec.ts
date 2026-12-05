import * as fs from 'node:fs';
import * as path from 'node:path';
import { NotFoundException } from '@nestjs/common';
import { AssetsController, FileResponse } from './assets.controller';

type FsLike = Pick<typeof fs, 'statSync' | 'createReadStream'>;
type ResponseMock = {
  setHeader: jest.Mock;
  status: jest.Mock;
  send: jest.Mock;
  end: jest.Mock;
};

describe('AssetsController', () => {
  const root = path.resolve(process.cwd(), 'assets');
  const gifRelative = 'templates/crab-badge/frame_1/frame_left.gif';
  const gifPath = path.join(root, gifRelative);

  function fakeResponse(): ResponseMock {
    return {
      setHeader: jest.fn(),
      status: jest.fn(),
      send: jest.fn(),
      end: jest.fn(),
    };
  }

  function readStreamMock() {
    return { pipe: jest.fn(), on: jest.fn() };
  }

  function fsMock(createReadStream: jest.Mock): FsLike {
    return {
      statSync: fs.statSync,
      createReadStream: createReadStream as never,
    };
  }

  function createController(fsLike?: FsLike) {
    const controller = new AssetsController();
    if (fsLike) controller.fs = fsLike;
    return controller;
  }

  it('can be instantiated without constructor arguments by Nest', () => {
    expect(new AssetsController()).toBeInstanceOf(AssetsController);
  });

  it('streams GIF assets with image/gif content type', () => {
    const res = fakeResponse();
    const size = fs.statSync(gifPath).size;
    const stream = readStreamMock();
    const createReadStream = jest.fn().mockReturnValue(stream);

    createController(fsMock(createReadStream)).get(
      { path: gifRelative.split('/') }, undefined,
      res as never as FileResponse,
    );

    expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'image/gif');
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'public, max-age=3600');
    expect(res.setHeader).toHaveBeenCalledWith('Accept-Ranges', 'bytes');
    expect(res.setHeader).toHaveBeenCalledWith('Content-Length', size);
    expect(createReadStream).toHaveBeenCalledWith(gifPath, { start: 0, end: size - 1 });
    expect(stream.pipe).toHaveBeenCalledWith(res);
  });

  it('streams a byte range as 206 Partial Content', () => {
    const res = fakeResponse();
    const size = fs.statSync(gifPath).size;
    const stream = readStreamMock();
    const createReadStream = jest.fn().mockReturnValue(stream);

    createController(fsMock(createReadStream)).get(
      { path: gifRelative.split('/') },
      'bytes=2-5',
      res as never as FileResponse,
    );

    expect(res.status).toHaveBeenCalledWith(206);
    expect(res.setHeader).toHaveBeenCalledWith('Content-Range', `bytes 2-5/${size}`);
    expect(res.setHeader).toHaveBeenCalledWith('Content-Length', 4);
    expect(createReadStream).toHaveBeenCalledWith(gifPath, { start: 2, end: 5 });
    expect(stream.pipe).toHaveBeenCalledWith(res);
  });

  it('returns 416 for unsatisfiable ranges', () => {
    const res = fakeResponse();
    const size = fs.statSync(gifPath).size;
    const createReadStream = jest.fn();

    createController(fsMock(createReadStream)).get(
      { path: gifRelative.split('/') },
      'bytes=100000-',
      res as never as FileResponse,
    );

    expect(res.status).toHaveBeenCalledWith(416);
    expect(res.setHeader).toHaveBeenCalledWith('Content-Range', `bytes */${size}`);
    expect(createReadStream).not.toHaveBeenCalled();
  });

  it('rejects paths outside the assets directory', () => {
    const createReadStream = jest.fn();
    expect(() =>
      createController(fsMock(createReadStream)).get(
        { path: ['..', 'package.json'] },
        undefined,
        fakeResponse() as never,
      ),
    ).toThrow(NotFoundException);
    expect(createReadStream).not.toHaveBeenCalled();
  });

  it('serves font files with the ttf content type', () => {
    const res = fakeResponse();
    const file = path.join(root, 'fonts/Lipstick-Rage.ttf');
    const createReadStream = jest.fn().mockReturnValue(readStreamMock());

    createController(fsMock(createReadStream)).get(
      { path: ['fonts', 'Lipstick-Rage.ttf'] },
      undefined,
      res as never as FileResponse,
    );

    expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'font/ttf');
    expect(createReadStream).toHaveBeenCalledWith(file, {
      start: 0,
      end: fs.statSync(file).size - 1,
    });
  });

  it('serves template images with the png content type', () => {
    const res = fakeResponse();
    const relative = 'templates/garrison-cat-badge/garrison-cat-badge-frame.png';
    const createReadStream = jest.fn().mockReturnValue(readStreamMock());

    createController(fsMock(createReadStream)).get(
      { path: relative.split('/') },
      undefined,
      res as never as FileResponse,
    );

    expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'image/png');
    expect(createReadStream).toHaveBeenCalledWith(path.join(root, relative), {
      start: 0,
      end: fs.statSync(path.join(root, relative)).size - 1,
    });
  });

  it('rejects directories', () => {
    expect(() =>
      createController().get(
        { path: ['templates', 'garrison-cat-badge'] },
        undefined,
        fakeResponse() as never,
      ),
    ).toThrow(NotFoundException);
  });
});
