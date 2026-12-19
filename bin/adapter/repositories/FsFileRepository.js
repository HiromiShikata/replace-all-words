"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.FsFileRepository = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
class FsFileRepository {
    constructor() {
        this.entryExistsSync = (path) => {
            try {
                fs.lstatSync(path);
                return true;
            }
            catch (error) {
                if (typeof error === 'object' &&
                    error !== null &&
                    'code' in error &&
                    error.code === 'ENOENT') {
                    return false;
                }
                throw error;
            }
        };
        this.isSameEntrySync = (pathA, pathB) => {
            const statA = fs.lstatSync(pathA);
            const statB = fs.lstatSync(pathB);
            return statA.dev === statB.dev && statA.ino === statB.ino;
        };
        this.isSymbolicLinkSync = (path) => fs.lstatSync(path).isSymbolicLink();
        this.isUtf8TextFileSync = (path) => {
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
            if (bytes.includes(0) ||
                signatures.some((signature) => signature.every((byte, index) => bytes[index] === byte))) {
                return false;
            }
            try {
                const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
                return !/[\x01-\x07\x0e-\x1a\x1c-\x1f]/.test(text);
            }
            catch {
                return false;
            }
        };
        this.lstatSync = (path) => fs.lstatSync(path);
        this.statSync = (path) => fs.statSync(path);
        this.readFileSync = (path) => fs.readFileSync(path, 'utf-8');
        this.writeFileSync = (path, content) => fs.writeFileSync(path, content, 'utf-8'); // use utf8 as default
        this.readdirSync = (path) => fs.readdirSync(path);
        this.hardLinkCountSync = (path) => fs.lstatSync(path).nlink;
        this.renameSync = (oldPath, newPath) => {
            if (fs.lstatSync(oldPath).isDirectory()) {
                this.assertSubtreeWritableSync(oldPath);
            }
            try {
                this.moveEntrySync(oldPath, newPath);
            }
            catch (error) {
                if (error instanceof Error &&
                    'code' in error &&
                    error.code === 'EEXIST' &&
                    this.isSameEntrySync(oldPath, newPath)) {
                    fs.renameSync(oldPath, newPath);
                    return;
                }
                throw error;
            }
        };
        this.assertSubtreeWritableSync = (directory) => {
            fs.accessSync(directory, fs.constants.R_OK | fs.constants.W_OK | fs.constants.X_OK);
            for (const name of fs.readdirSync(directory)) {
                const childPath = path.join(directory, name);
                if (fs.lstatSync(childPath).isDirectory()) {
                    this.assertSubtreeWritableSync(childPath);
                }
            }
        };
        this.moveEntrySync = (oldPath, newPath) => {
            const source = fs.lstatSync(oldPath);
            let created;
            if (source.isDirectory()) {
                fs.mkdirSync(newPath);
                created = fs.lstatSync(newPath);
                const moved = [];
                try {
                    for (const name of fs.readdirSync(oldPath)) {
                        this.moveEntrySync(path.join(oldPath, name), path.join(newPath, name));
                        moved.push(name);
                    }
                }
                catch (error) {
                    const undoMessages = [];
                    for (const name of moved.slice().reverse()) {
                        try {
                            this.moveEntrySync(path.join(newPath, name), path.join(oldPath, name));
                        }
                        catch (undoError) {
                            undoMessages.push(undoError instanceof Error
                                ? undoError.message
                                : String(undoError));
                        }
                    }
                    try {
                        const current = fs.lstatSync(newPath);
                        if (current.dev === created.dev && current.ino === created.ino) {
                            fs.rmdirSync(newPath);
                        }
                    }
                    catch (removalError) {
                        if (!(removalError instanceof Error &&
                            'code' in removalError &&
                            removalError.code === 'ENOENT')) {
                            undoMessages.push(removalError instanceof Error
                                ? removalError.message
                                : String(removalError));
                        }
                    }
                    if (undoMessages.length > 0) {
                        const originalMessage = error instanceof Error ? error.message : String(error);
                        throw new Error(`${originalMessage}; undo of ${oldPath} also failed: ${undoMessages.join('; ')}`);
                    }
                    throw error;
                }
                const current = fs.lstatSync(oldPath);
                if (current.dev !== source.dev || current.ino !== source.ino) {
                    throw new Error(`Cannot move ${oldPath}: the source directory changed during the move`);
                }
                fs.rmdirSync(oldPath);
                fs.chmodSync(newPath, source.mode & 0o7777);
                fs.utimesSync(newPath, source.atime, source.mtime);
                return;
            }
            if (source.isSymbolicLink()) {
                fs.symlinkSync(fs.readlinkSync(oldPath), newPath);
            }
            else {
                try {
                    fs.linkSync(oldPath, newPath);
                }
                catch (error) {
                    if (error instanceof Error &&
                        'code' in error &&
                        (error.code === 'EPERM' ||
                            error.code === 'ENOTSUP' ||
                            error.code === 'EOPNOTSUPP')) {
                        try {
                            fs.copyFileSync(oldPath, newPath, fs.constants.COPYFILE_EXCL);
                            fs.chmodSync(newPath, source.mode & 0o7777);
                        }
                        catch (copyError) {
                            if (typeof copyError === 'object' &&
                                copyError !== null &&
                                'code' in copyError &&
                                copyError.code === 'EEXIST') {
                                throw copyError;
                            }
                            try {
                                fs.lstatSync(newPath);
                                fs.unlinkSync(newPath);
                            }
                            catch (removalError) {
                                if (removalError instanceof Error &&
                                    'code' in removalError &&
                                    removalError.code === 'ENOENT') {
                                    throw copyError;
                                }
                                const originalMessage = copyError instanceof Error
                                    ? copyError.message
                                    : String(copyError);
                                const removalMessage = removalError instanceof Error
                                    ? removalError.message
                                    : String(removalError);
                                throw new Error(`${originalMessage}; removal of ${newPath} also failed: ${removalMessage}`);
                            }
                            throw copyError;
                        }
                    }
                    else {
                        throw error;
                    }
                }
            }
            created = fs.lstatSync(newPath);
            try {
                const current = fs.lstatSync(oldPath);
                if (current.dev !== source.dev ||
                    current.ino !== source.ino ||
                    current.size !== source.size ||
                    current.mtimeMs !== source.mtimeMs) {
                    throw new Error(`Cannot move ${oldPath}: the source changed during the move`);
                }
                fs.unlinkSync(oldPath);
            }
            catch (error) {
                try {
                    const currentSource = fs.lstatSync(oldPath);
                    if (currentSource.dev === source.dev &&
                        currentSource.ino === source.ino &&
                        currentSource.size === source.size &&
                        currentSource.mtimeMs === source.mtimeMs) {
                        try {
                            const currentDestination = fs.lstatSync(newPath);
                            if (currentDestination.dev === created.dev &&
                                currentDestination.ino === created.ino) {
                                fs.unlinkSync(newPath);
                            }
                        }
                        catch (removalError) {
                            if (removalError instanceof Error &&
                                'code' in removalError &&
                                removalError.code === 'ENOENT') {
                                throw error;
                            }
                            const originalMessage = error instanceof Error ? error.message : String(error);
                            const removalMessage = removalError instanceof Error
                                ? removalError.message
                                : String(removalError);
                            throw new Error(`${originalMessage}; removal of ${newPath} also failed: ${removalMessage}`);
                        }
                    }
                }
                catch {
                    throw error;
                }
                throw error;
            }
        };
    }
}
exports.FsFileRepository = FsFileRepository;
//# sourceMappingURL=FsFileRepository.js.map