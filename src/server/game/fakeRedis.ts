import type { RedisLike, RedisTx } from './redisStore';

type Member = { member: string; score: number };

/**
 * An in-memory RedisLike for tests. It behaves the way Reddit's Redis was measured to on 2026-11-28:
 * `set nx` returns "OK" or "", missing keys read as undefined, and a transaction throws
 * "redis: transaction failed" if a watched key changed after `watch`.
 */
export class FakeRedis implements RedisLike {
  private readonly strings = new Map<string, string>();
  private readonly hashes = new Map<string, Map<string, string>>();
  private readonly sortedSets = new Map<string, Map<string, number>>();
  private readonly versions = new Map<string, number>();

  private touch(key: string): void {
    this.versions.set(key, this.version(key) + 1);
  }

  private version(key: string): number {
    return this.versions.get(key) ?? 0;
  }

  private hash(key: string): Map<string, string> {
    const existing = this.hashes.get(key);
    if (existing) return existing;
    const created = new Map<string, string>();
    this.hashes.set(key, created);
    return created;
  }

  private writeString(key: string, value: string): string {
    this.strings.set(key, value);
    this.touch(key);
    return 'OK';
  }

  private writeHash(key: string, fieldValues: Record<string, string>): number {
    const hash = this.hash(key);
    let added = 0;
    for (const [field, value] of Object.entries(fieldValues)) {
      if (!hash.has(field)) added++;
      hash.set(field, value);
    }
    this.touch(key);
    return added;
  }

  private incrementHash(key: string, field: string, value: number): number {
    const hash = this.hash(key);
    const next = Number(hash.get(field) ?? '0') + value;
    hash.set(field, String(next));
    this.touch(key);
    return next;
  }

  private addMembers(key: string, members: Member[]): number {
    const set = this.sortedSets.get(key) ?? new Map<string, number>();
    let added = 0;
    for (const { member, score } of members) {
      if (!set.has(member)) added++;
      set.set(member, score);
    }
    this.sortedSets.set(key, set);
    this.touch(key);
    return added;
  }

  async get(key: string): Promise<string | undefined> {
    return this.strings.get(key);
  }

  async set(key: string, value: string, options?: { nx?: boolean }): Promise<string> {
    if (options?.nx && this.strings.has(key)) return '';
    return this.writeString(key, value);
  }

  async del(...keys: string[]): Promise<void> {
    for (const key of keys) {
      this.strings.delete(key);
      this.hashes.delete(key);
      this.sortedSets.delete(key);
      this.touch(key);
    }
  }

  async hGet(key: string, field: string): Promise<string | undefined> {
    return this.hashes.get(key)?.get(field);
  }

  async hMGet(key: string, fields: string[]): Promise<(string | null)[]> {
    return fields.map(field => this.hashes.get(key)?.get(field) ?? null);
  }

  async hGetAll(key: string): Promise<Record<string, string>> {
    return Object.fromEntries(this.hashes.get(key) ?? []);
  }

  async hLen(key: string): Promise<number> {
    return this.hashes.get(key)?.size ?? 0;
  }

  async zRange(key: string, start: number, stop: number, options: { by: 'rank'; reverse?: boolean }): Promise<Member[]> {
    const ordered = [...(this.sortedSets.get(key) ?? [])]
      .map(([member, score]) => ({ member, score }))
      .sort((a, b) => a.score - b.score || (a.member < b.member ? -1 : a.member > b.member ? 1 : 0));
    if (options.reverse) ordered.reverse();
    return ordered.slice(start, stop < 0 ? ordered.length + stop + 1 : stop + 1);
  }

  async watch(...keys: string[]): Promise<RedisTx> {
    let watched = new Map(keys.map(key => [key, this.version(key)]));
    const queue: (() => unknown)[] = [];
    const enqueue = async (command: () => unknown): Promise<void> => {
      queue.push(command);
    };
    return {
      multi: async () => {
        queue.length = 0;
      },
      exec: async () => {
        const changed = [...watched].some(([key, version]) => this.version(key) !== version);
        watched = new Map();
        if (changed) {
          queue.length = 0;
          throw new Error('2 UNKNOWN: redis: transaction failed');
        }
        return queue.splice(0).map(command => command());
      },
      unwatch: async () => {
        watched = new Map();
      },
      set: (key, value) => enqueue(() => this.writeString(key, value)),
      hSet: (key, fieldValues) => enqueue(() => this.writeHash(key, fieldValues)),
      hIncrBy: (key, field, value) => enqueue(() => this.incrementHash(key, field, value)),
      zAdd: (key, ...members) => enqueue(() => this.addMembers(key, members)),
    };
  }
}
