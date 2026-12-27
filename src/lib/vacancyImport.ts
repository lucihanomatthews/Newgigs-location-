export interface ImportableVacancy {
  externalId: string;
  source: string;
  title: string;
  organization: string;
  location: string;
  pay: string;
  description: string;
  applyUrl?: string;
  status?: 'open' | 'closed';
  createdAt?: string;
}

function sanitizeUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function pickString(obj: Record<string, any>, keys: string[]): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return '';
}

function normalizeObjectRow(raw: Record<string, any>, idx: number, source: string): ImportableVacancy | null {
  const lower: Record<string, any> = {};
  for (const [k, v] of Object.entries(raw || {})) {
    lower[k.trim().toLowerCase().replace(/[\s-]+/g, '_')] = v;
  }

  const title = pickString(lower, ['title', 'job_title', 'role', 'position', 'name']);
  if (!title) return null;

  const organization = pickString(lower, ['organization', 'company', 'company_name', 'employer']);
  const location = pickString(lower, ['location', 'city', 'area', 'candidate_required_location']);
  const pay = pickString(lower, ['pay', 'salary', 'rate', 'compensation', 'wage']);
  const description = pickString(lower, ['description', 'details', 'summary', 'notes']);
  const applyUrl = sanitizeUrl(
    pickString(lower, ['applyurl', 'apply_url', 'url', 'link', 'website'])
  );
  const rawStatus = pickString(lower, ['status']).toLowerCase();
  const status: 'open' | 'closed' =
    rawStatus === 'closed' || rawStatus === 'filled' ? 'closed' : 'open';
  const ext = pickString(lower, ['externalid', 'external_id', 'id']);

  return {
    externalId: ext || `file_${title.toLowerCase()}_${organization.toLowerCase()}_${idx}`,
    source,
    title: title.slice(0, 180),
    organization: organization.slice(0, 140),
    location: location.slice(0, 140),
    pay: pay.slice(0, 80),
    description: description.slice(0, 900),
    applyUrl,
    status,
  };
}

export function parseVacanciesText(rawText: string, fileLabel = 'File import'): ImportableVacancy[] {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];

  // Try JSON first
  if (cleaned.startsWith('[') || cleaned.startsWith('{')) {
    const parsed = JSON.parse(cleaned);
    const list: any[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.vacancies)
        ? parsed.vacancies
        : Array.isArray(parsed?.jobs)
          ? parsed.jobs
          : Array.isArray(parsed?.data)
            ? parsed.data
            : [parsed];
    const items: ImportableVacancy[] = [];
    list.forEach((entry, idx) => {
      if (entry && typeof entry === 'object') {
        const normalized = normalizeObjectRow(entry, idx, fileLabel);
        if (normalized) items.push(normalized);
      }
    });
    return items;
  }

  // Fallback to CSV
  const rows = parseCsvRows(cleaned);
  if (rows.length < 2) {
    throw new Error('CSV needs a header row (e.g. title,company,location,salary,description,url) and at least one vacancy row.');
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, '_'));
  const items: ImportableVacancy[] = [];
  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i];
    const record: Record<string, string> = {};
    headers.forEach((h, cIdx) => {
      record[h] = cols[cIdx] ?? '';
    });
    const normalized = normalizeObjectRow(record, i, fileLabel);
    if (normalized) items.push(normalized);
  }
  return items;
}

export function downloadVacancyCsvTemplate(): void {
  const csv = 'title,company,location,salary,description,url,status\n';
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'vacancies-template.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
