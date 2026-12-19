import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { StudioProject } from '../src/types/studio';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const MEDIA_DIR = path.resolve(DATA_DIR, 'media');
export const PROJECTS_FILE = path.resolve(DATA_DIR, 'projects.json');

export function ensureStorageDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
}

/** Strict path traversal protection inside MEDIA_DIR */
export function resolveMediaFilePath(filename: string): string | null {
  if (!filename || typeof filename !== 'string') return null;
  // Allow only safe basename characters
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) return null;
  const resolved = path.resolve(MEDIA_DIR, filename);
  if (!resolved.startsWith(MEDIA_DIR + path.sep)) return null;
  return resolved;
}

export function saveMediaBuffer(buffer: Buffer, ext: string, prefix = 'asset'): {
  filename: string;
  url: string;
  fullPath: string;
} {
  ensureStorageDirs();
  const safeExt = ext.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'bin';
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'asset';
  const filename = `${safePrefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${safeExt}`;
  const fullPath = path.resolve(MEDIA_DIR, filename);
  if (!fullPath.startsWith(MEDIA_DIR + path.sep)) {
    throw new Error('Invalid media output path.');
  }
  fs.writeFileSync(fullPath, buffer);
  return {
    filename,
    url: `/api/media/${filename}`,
    fullPath,
  };
}

export function loadProjects(): StudioProject[] {
  ensureStorageDirs();
  if (!fs.existsSync(PROJECTS_FILE)) return [];
  try {
    const raw = fs.readFileSync(PROJECTS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveProjects(projects: StudioProject[]): void {
  ensureStorageDirs();
  const tmp = PROJECTS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(projects, null, 2), 'utf-8');
  fs.renameSync(tmp, PROJECTS_FILE);
}

export function upsertProject(project: StudioProject): StudioProject {
  const all = loadProjects();
  const idx = all.findIndex((p) => p.id === project.id);
  const updated: StudioProject = {
    ...project,
    updatedAt: new Date().toISOString(),
  };
  if (idx >= 0) {
    all[idx] = updated;
  } else {
    all.unshift(updated);
  }
  saveProjects(all);
  return updated;
}

export function deleteProject(id: string): boolean {
  const all = loadProjects();
  const next = all.filter((p) => p.id !== id);
  if (next.length === all.length) return false;
  saveProjects(next);
  return true;
}

/** Resolve either a /api/media/... file or a bundled /src/assets/images/... file safely */
export function resolveReadableAssetPath(assetUrl?: string): string | null {
  if (!assetUrl || typeof assetUrl !== 'string') return null;

  if (assetUrl.startsWith('/api/media/')) {
    const name = assetUrl.slice('/api/media/'.length);
    const full = resolveMediaFilePath(name);
    if (full && fs.existsSync(full)) return full;
    return null;
  }

  if (assetUrl.startsWith('/src/assets/images/')) {
    const baseDir = path.resolve(process.cwd(), 'src', 'assets', 'images');
    const name = assetUrl.slice('/src/assets/images/'.length);
    if (!/^[a-zA-Z0-9._-]+$/.test(name)) return null;
    const full = path.resolve(baseDir, name);
    if (full.startsWith(baseDir + path.sep) && fs.existsSync(full)) return full;
    return null;
  }

  return null;
}
