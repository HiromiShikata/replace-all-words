import { FileRepository } from '../../domain/usecases/adapter-interfaces/FileRepository';
import * as fs from 'fs';
import * as path from 'path';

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
  renameSync = (oldPath: string, newPath: string): void => {
    if (fs.lstatSync(oldPath).isDirectory()) {
      this.assertSubtreeWritableSync(oldPath);
    }
    try {
      this.moveEntrySync(oldPath, newPath);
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
      throw error;
    }
  };
  private assertSubtreeWritableSync = (directory: string): void => {
    fs.accessSync(
      directory,
      fs.constants.R_OK | fs.constants.W_OK | fs.constants.X_OK,
    );
    for (const name of fs.readdirSync(directory)) {
      const childPath = path.join(directory, name);
      if (fs.lstatSync(childPath).isDirectory()) {
        this.assertSubtreeWritableSync(childPath);
      }
    }
  };
  private moveEntrySync = (oldPath: string, newPath: string): void => {
    const source = fs.lstatSync(oldPath);
    let created: fs.Stats;

    if (source.isDirectory()) {
      fs.mkdirSync(newPath);
      created = fs.lstatSync(newPath);
      const moved: string[] = [];
      try {
        for (const name of fs.readdirSync(oldPath)) {
          this.moveEntrySync(
            path.join(oldPath, name),
            path.join(newPath, name),
          );
          moved.push(name);
        }
      } catch (error) {
        const undoMessages: string[] = [];
        for (const name of moved.slice().reverse()) {
          try {
            this.moveEntrySync(
              path.join(newPath, name),
              path.join(oldPath, name),
            );
          } catch (undoError) {
            undoMessages.push(
              undoError instanceof Error
                ? undoError.message
                : String(undoError),
            );
          }
        }
        try {
          const current = fs.lstatSync(newPath);
          if (current.dev === created.dev && current.ino === created.ino) {
            fs.rmdirSync(newPath);
          }
        } catch (removalError) {
          if (!(
            removalError instanceof Error &&
            'code' in removalError &&
            removalError.code === 'ENOENT'
          )) {
            undoMessages.push(
              removalError instanceof Error
                ? removalError.message
                : String(removalError),
            );
          }
        }
        if (undoMessages.length > 0) {
          const originalMessage =
            error instanceof Error ? error.message : String(error);
          throw new Error(
            `${originalMessage}; undo of ${oldPath} also failed: ${undoMessages.join(
              '; ',
            )}`,
          );
        }
        throw error;
      }
      const current = fs.lstatSync(oldPath);
      if (current.dev !== source.dev || current.ino !== source.ino) {
        throw new Error(
          `Cannot move ${oldPath}: the source directory changed during the move`,
        );
      }
      fs.rmdirSync(oldPath);
      fs.chmodSync(newPath, source.mode & 0o7777);
      fs.utimesSync(newPath, source.atime, source.mtime);
      return;
    }

    if (source.isSymbolicLink()) {
      fs.symlinkSync(fs.readlinkSync(oldPath), newPath);
    } else {
      try {
        fs.linkSync(oldPath, newPath);
      } catch (error) {
        if (
          error instanceof Error &&
          'code' in error &&
          (error.code === 'EPERM' ||
            error.code === 'ENOTSUP' ||
            error.code === 'EOPNOTSUPP')
        ) {
          try {
            fs.copyFileSync(oldPath, newPath, fs.constants.COPYFILE_EXCL);
            fs.chmodSync(newPath, source.mode & 0o7777);
          } catch (copyError) {
            if (
              typeof copyError === 'object' &&
              copyError !== null &&
              'code' in copyError &&
              copyError.code === 'EEXIST'
            ) {
              throw copyError;
            }
            try {
              fs.lstatSync(newPath);
              fs.unlinkSync(newPath);
            } catch (removalError) {
              if (
                removalError instanceof Error &&
                'code' in removalError &&
                removalError.code === 'ENOENT'
              ) {
                throw copyError;
              }
              const originalMessage =
                copyError instanceof Error
                  ? copyError.message
                  : String(copyError);
              const removalMessage =
                removalError instanceof Error
                  ? removalError.message
                  : String(removalError);
              throw new Error(
                `${originalMessage}; removal of ${newPath} also failed: ${removalMessage}`,
              );
            }
            throw copyError;
          }
        } else {
          throw error;
        }
      }
    }
    created = fs.lstatSync(newPath);

    try {
      const current = fs.lstatSync(oldPath);
      if (
        current.dev !== source.dev ||
        current.ino !== source.ino ||
        current.size !== source.size ||
        current.mtimeMs !== source.mtimeMs
      ) {
        throw new Error(
          `Cannot move ${oldPath}: the source changed during the move`,
        );
      }
      fs.unlinkSync(oldPath);
    } catch (error) {
      try {
        const currentSource = fs.lstatSync(oldPath);
        if (
          currentSource.dev === source.dev &&
          currentSource.ino === source.ino &&
          currentSource.size === source.size &&
          currentSource.mtimeMs === source.mtimeMs
        ) {
          try {
            const currentDestination = fs.lstatSync(newPath);
            if (
              currentDestination.dev === created.dev &&
              currentDestination.ino === created.ino
            ) {
              fs.unlinkSync(newPath);
            }
          } catch (removalError) {
            if (
              removalError instanceof Error &&
              'code' in removalError &&
              removalError.code === 'ENOENT'
            ) {
              throw error;
            }
            const originalMessage =
              error instanceof Error ? error.message : String(error);
            const removalMessage =
              removalError instanceof Error
                ? removalError.message
                : String(removalError);
            throw new Error(
              `${originalMessage}; removal of ${newPath} also failed: ${removalMessage}`,
            );
          }
        }
      } catch {
        throw error;
      }
      throw error;
    }
  };
}
