import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import type { DriveInfo, StorageFolderNode } from '../shared/types.ts';

const SKIP_DIRS = new Set(['$Recycle.Bin', 'System Volume Information', 'node_modules']);

export class DiskScanner {
  private scanPath: string;
  private folders: StorageFolderNode[] = [];
  private drive: DriveInfo = {
    rootPath: os.homedir(),
    totalBytes: 512 * 1024 ** 3,
    usedBytes: 256 * 1024 ** 3,
    freeBytes: 256 * 1024 ** 3,
  };
  private isScanning = false;
  private scanToken = 0;

  constructor(initialPath?: string) {
    this.scanPath = initialPath || os.homedir();
  }

  public getState(): {
    scanPath: string;
    isDiskScanning: boolean;
    drive: DriveInfo;
    folders: StorageFolderNode[];
  } {
    return {
      scanPath: this.scanPath,
      isDiskScanning: this.isScanning,
      drive: this.drive,
      folders: this.folders,
    };
  }

  public async setScanPath(nextPath: string): Promise<boolean> {
    try {
      const resolved = path.resolve(nextPath);
      const stat = await fs.stat(resolved);
      if (!stat.isDirectory()) return false;
      this.scanPath = resolved;
      void this.startScan();
      return true;
    } catch {
      return false;
    }
  }

  private async refreshDriveInfo(): Promise<void> {
    try {
      const stats = await fs.statfs(this.scanPath);
      const totalBytes = Number(stats.blocks) * Number(stats.bsize);
      const freeBytes = Number(stats.bfree) * Number(stats.bsize);
      const usedBytes = Math.max(0, totalBytes - freeBytes);
      const parsed = path.parse(this.scanPath);
      this.drive = {
        rootPath: parsed.root || this.scanPath,
        totalBytes,
        usedBytes,
        freeBytes,
      };
    } catch {
      // Keep previous drive metrics
    }
  }

  private async measureDirectory(
    dirPath: string,
    maxDepth: number,
    deadlineMs: number,
    token: number,
  ): Promise<{ bytes: number; files: number }> {
    let bytes = 0;
    let files = 0;

    const walk = async (current: string, depth: number): Promise<void> => {
      if (token !== this.scanToken || Date.now() > deadlineMs) return;
      let entries;
      try {
        entries = await fs.readdir(current, { withFileTypes: true });
      } catch {
        return;
      }

      for (const entry of entries) {
        if (token !== this.scanToken || Date.now() > deadlineMs) return;
        const full = path.join(current, entry.name);
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          if (depth < maxDepth && !SKIP_DIRS.has(entry.name)) {
            await walk(full, depth + 1);
          }
        } else if (entry.isFile()) {
          files += 1;
          try {
            const st = await fs.stat(full);
            bytes += st.size;
          } catch {
            // ignore inaccessible file
          }
        }
      }
    };

    await walk(dirPath, 0);
    return { bytes, files };
  }

  public async startScan(): Promise<void> {
    const token = ++this.scanToken;
    this.isScanning = true;
    await this.refreshDriveInfo();

    let entries;
    try {
      entries = await fs.readdir(this.scanPath, { withFileTypes: true });
    } catch {
      this.isScanning = false;
      return;
    }

    const dirs = entries
      .filter((e) => e.isDirectory() && !e.isSymbolicLink() && !SKIP_DIRS.has(e.name))
      .slice(0, 18);

    // Seed immediately so UI renders storage towers right away while sizes fill in
    const working = new Map<string, StorageFolderNode>();
    for (const d of dirs) {
      const fullPath = path.join(this.scanPath, d.name);
      const id = `disk-${d.name.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`;
      working.set(id, {
        id,
        name: d.name,
        fullPath,
        sizeBytes: 1024 * 1024,
        fileCount: 0,
        sharePercent: 0,
        category: 'storage',
        isScanning: true,
      });
    }
    this.commitWorking(working);

    // Measure each top-level folder with a bounded time budget per folder (650ms max)
    for (const d of dirs) {
      if (token !== this.scanToken) return;
      const fullPath = path.join(this.scanPath, d.name);
      const id = `disk-${d.name.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`;
      const res = await this.measureDirectory(fullPath, 4, Date.now() + 650, token);
      if (token !== this.scanToken) return;

      const node = working.get(id);
      if (node) {
        node.sizeBytes = Math.max(res.bytes, 4096);
        node.fileCount = res.files;
        node.isScanning = false;
      }
      this.commitWorking(working);
    }

    if (token === this.scanToken) {
      this.isScanning = false;
    }
  }

  private commitWorking(map: Map<string, StorageFolderNode>): void {
    const list = Array.from(map.values())
      .sort((a, b) => b.sizeBytes - a.sizeBytes)
      .slice(0, 12);
    const total = list.reduce((sum, item) => sum + item.sizeBytes, 0) || 1;
    for (const item of list) {
      item.sharePercent = Math.round((item.sizeBytes / total) * 1000) / 10;
    }
    this.folders = list;
  }
}
