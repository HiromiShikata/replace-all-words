import { FileRepository } from '../../domain/usecases/adapter-interfaces/FileRepository';
import * as fs from 'fs';

export class FsFileRepository implements FileRepository {
  entryExistsSync = (path: string): boolean => {
    try {
      fs.lstatSync(path);
      return true;
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'ENOENT'
      ) {
        return false;
      }
      throw error;
    }
  };
  isSameEntrySync = (pathA: string, pathB: string): boolean => {
    const statA = fs.lstatSync(pathA);
    const statB = fs.lstatSync(pathB);
    return statA.dev === statB.dev && statA.ino === statB.ino;
  };
  isSymbolicLinkSync = (path: string): boolean =>
    fs.lstatSync(path).isSymbolicLink();
  isUtf8TextFileSync = (path: string): boolean => {
    const bytes = fs.readFileSync(path);
    const signatures = [
      Buffer.from('%PDF-'),
      Buffer.from([0x1f, 0x8b]),
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from([0xff, 0xd8, 0xff]),
      Buffer.from('GIF87a'),
      Buffer.from('GIF89a'),
      Buffer.from([0x7f, 0x45, 0x4c, 0x46]),
      Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
    ];
    if (
      bytes.includes(0) ||
      signatures.some((signature) =>
        signature.every((byte, index) => bytes[index] === byte),
      )
    ) {
      return false;
    }
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      return !/[\x01-\x07\x0e-\x1a\x1c-\x1f]/.test(text);
    } catch {
      return false;
    }
  };
  lstatSync = (path: string) => fs.lstatSync(path);
  statSync = (path: string) => fs.statSync(path);
  readFileSync = (path: string): string => fs.readFileSync(path, 'utf-8');

  writeFileSync = (path: string, content: string) =>
    fs.writeFileSync(path, content, 'utf-8'); // use utf8 as default

  readdirSync = (path: string): string[] => fs.readdirSync(path);
  hardLinkCountSync = (path: string): number => fs.lstatSync(path).nlink;
  private isLinkFallbackError = (error: unknown): boolean =>
    error instanceof Error &&
    'code' in error &&
    (error.code === 'EPERM' ||
      error.code === 'ENOTSUP' ||
      error.code === 'EOPNOTSUPP');
  private renameWithPlaceholderSync = (
    oldPath: string,
    newPath: string,
    kind: 'directory' | 'file',
  ): void => {
    if (kind === 'directory') {
      fs.mkdirSync(newPath);
    } else {
      fs.closeSync(fs.openSync(newPath, 'wx'));
    }
    const claimed = fs.lstatSync(newPath);
    try {
      const current = fs.lstatSync(newPath);
      if (
        current.dev !== claimed.dev ||
        current.ino !== claimed.ino ||
        (kind === 'file' && current.size !== 0)
      ) {
        throw new Error(
          `Cannot rename ${oldPath} to ${newPath}: the destination was changed during the rename`,
        );
      }
      fs.renameSync(oldPath, newPath);
    } catch (error) {
      try {
        const current = fs.lstatSync(newPath);
        if (current.dev === claimed.dev && current.ino === claimed.ino) {
          if (kind === 'directory') {
            fs.rmdirSync(newPath);
          } else {
            fs.unlinkSync(newPath);
          }
        }
      } catch {
        throw error;
      }
      throw error;
    }
  };
  renameSync = (oldPath: string, newPath: string): void => {
    const source = fs.lstatSync(oldPath);
    try {
      if (source.isSymbolicLink()) {
        fs.symlinkSync(fs.readlinkSync(oldPath), newPath);
      } else if (source.isDirectory()) {
        this.renameWithPlaceholderSync(oldPath, newPath, 'directory');
        return;
      } else {
        fs.linkSync(oldPath, newPath);
      }
    } catch (error) {
      if (
        error instanceof Error &&
        'code' in error &&
        error.code === 'EEXIST' &&
        this.isSameEntrySync(oldPath, newPath)
      ) {
        fs.renameSync(oldPath, newPath);
        return;
      }
      if (
        !source.isSymbolicLink() &&
        !source.isDirectory() &&
        this.isLinkFallbackError(error)
      ) {
        this.renameWithPlaceholderSync(oldPath, newPath, 'file');
        return;
      }
      throw error;
    }

    try {
      fs.unlinkSync(oldPath);
    } catch (error) {
      fs.unlinkSync(newPath);
      throw error;
    }
  };
}
