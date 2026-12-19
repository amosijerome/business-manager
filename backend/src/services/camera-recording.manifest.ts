import path from 'node:path';

export interface RecordingManifestSegment {
  absolutePath: string;
  startedAt: Date;
  endedAt: Date;
}

export function parseRecordingManifestLine(line: string, root: string): RecordingManifestSegment | null {
  const fields = parseCsv(line);
  if (fields.length < 3) return null;
  const absolutePath = path.resolve(fields[0]);
  const relativePath = path.relative(root, absolutePath);
  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) return null;
  const match = fields[0].match(/(\d{4}-\d{2}-\d{2})[\\/](\d{2}-\d{2}-\d{2})\.mp4$/);
  const durationSeconds = Number(fields[2]) - Number(fields[1]);
  if (!match || !Number.isFinite(durationSeconds) || durationSeconds <= 0) return null;
  const startedAt = new Date(`${match[1]}T${match[2].replace(/-/g, ':')}.000Z`);
  if (!Number.isFinite(startedAt.getTime())) return null;
  return {
    absolutePath,
    startedAt,
    endedAt: new Date(startedAt.getTime() + durationSeconds * 1000),
  };
}

function parseCsv(line: string): string[] {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"' && quoted && line[index + 1] === '"') {
      field += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === ',' && !quoted) {
      fields.push(field);
      field = '';
    } else {
      field += character;
    }
  }
  fields.push(field);
  return fields;
}
