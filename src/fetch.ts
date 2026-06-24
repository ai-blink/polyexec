export interface FetchResult {
  text: string;
  bytes: number;
  contentType: string;
}

/** URL을 fetch해 HTML이면 plain text로 변환. 원문은 반환만 하고 컨텍스트엔 안 들어감. */
export async function fetchText(url: string, timeoutMs = 30_000): Promise<FetchResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: ctrl.signal,
      headers: { "User-Agent": "exec-server/1.0 (+context-isolation)" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    const raw = await res.text();
    const bytes = Buffer.byteLength(raw);
    const contentType = res.headers.get("content-type") ?? "";
    const text = /html|xml/i.test(contentType) ? htmlToText(raw) : raw;
    return { text, bytes, contentType };
  } finally {
    clearTimeout(timer);
  }
}

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** 텍스트를 고정 길이 청크로 분할 (검색 단위). */
export function chunk(text: string, size = 1500): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) {
    out.push(text.slice(i, i + size));
  }
  return out.length > 0 ? out : [""];
}

/** FTS5 MATCH 쿼리 안전화 — 특수문자 제거 후 각 단어를 phrase로 AND. */
export function sanitizeQuery(q: string): string {
  const words = q.replace(/["*()^:]/g, " ").split(/\s+/).filter(Boolean);
  return words.map((w) => `"${w}"`).join(" ");
}
