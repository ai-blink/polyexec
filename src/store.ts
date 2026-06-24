import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export interface SearchHit {
  source: string;
  url: string;
  snippet: string;
  rank: number;
}

/**
 * FTS5 지식 베이스 — fetch한 문서를 청크 단위로 저장하고 BM25로 검색.
 * 원문 바이트는 이 DB에만 남고 대화 컨텍스트엔 들어가지 않는다.
 */
export class Store {
  private db: DatabaseSync;

  constructor(dbPath: string) {
    mkdirSync(dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec(
      "CREATE VIRTUAL TABLE IF NOT EXISTS docs USING fts5(source, url, body)",
    );
  }

  insert(source: string, url: string, chunks: string[]): number {
    const stmt = this.db.prepare(
      "INSERT INTO docs(source, url, body) VALUES (?, ?, ?)",
    );
    for (const c of chunks) stmt.run(source, url, c);
    return chunks.length;
  }

  search(query: string, limit = 5, source?: string): SearchHit[] {
    const snip = "snippet(docs, 2, '«', '»', ' … ', 24) AS snippet";
    const sql = source
      ? `SELECT source, url, ${snip}, rank FROM docs WHERE docs MATCH ? AND source = ? ORDER BY rank LIMIT ?`
      : `SELECT source, url, ${snip}, rank FROM docs WHERE docs MATCH ? ORDER BY rank LIMIT ?`;
    const stmt = this.db.prepare(sql);
    const rows = source
      ? stmt.all(query, source, limit)
      : stmt.all(query, limit);
    return rows as unknown as SearchHit[];
  }

  /** 인덱싱된 source별 청크 수 통계. */
  stats(): { source: string; chunks: number }[] {
    const rows = this.db
      .prepare("SELECT source, COUNT(*) AS chunks FROM docs GROUP BY source")
      .all();
    return rows as unknown as { source: string; chunks: number }[];
  }

  purge(source?: string): number {
    const stmt = source
      ? this.db.prepare("DELETE FROM docs WHERE source = ?")
      : this.db.prepare("DELETE FROM docs");
    const info = source ? stmt.run(source) : stmt.run();
    return Number(info.changes);
  }

  close(): void {
    this.db.close();
  }
}
