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
    if (bytes.includes(0)) {
      return false;
    }
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      return true;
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
  renameSync = (oldPath: string, newPath: string): void =>
    fs.renameSync(oldPath, newPath);
}
