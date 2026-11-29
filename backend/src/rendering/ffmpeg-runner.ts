import { Injectable } from '@nestjs/common';
import { spawn } from 'node:child_process';

export const FFMPEG_RUNNER = 'FFMPEG_RUNNER';

export interface FfmpegRunner {
  run(args: string[]): Promise<Buffer>;
}

@Injectable()
export class SpawnFfmpegRunner implements FfmpegRunner {
  run(args: string[]): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const child = spawn(process.env.FFMPEG_PATH || 'ffmpeg', args, {
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const stdout: Buffer[] = [];
      const stderr: Buffer[] = [];
      child.stdout?.on('data', (chunk: Buffer) => stdout.push(chunk));
      child.stderr?.on('data', (chunk: Buffer) => stderr.push(chunk));
      child.on('error', reject);
      child.on('close', (code) => {
        if (code === 0) {
          resolve(Buffer.concat(stdout));
          return;
        }
        reject(
          new Error(`ffmpeg failed: ${Buffer.concat(stderr).toString('utf8')}`),
        );
      });
    });
  }
}
