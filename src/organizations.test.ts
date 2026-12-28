import { describe, expect, it } from 'vitest'
import { organizationSummaries, validOwner } from './organizationModel'
import type { Item } from './types'

function item(id: string, repo: string, patch: Partial<Item> = {}): Item {
  return { id, repo, number: 1, url: '', title: id, type: 'pr',
    created: '2026-12-01T00:00:00Z', updated: '2026-12-05T00:00:00Z', state: 'OPEN', ...patch }
}

describe('organization summaries', () => {
  it('groups case-insensitive owners and repositories, deduplicates snapshots, and calculates completed outcomes', () => {
    const merged = item('merged', 'SugarLabs/musicblocks', { state: 'MERGED', mergedAt: '2026-12-05T00:00:00Z' })
    const result = organizationSummaries([merged, merged, item('closed', 'sugarlabs/MusicBlocks', { state: 'CLOSED' }),
      item('open', 'sugarlabs/another', { review: 'REVIEW_REQUIRED' }), item('issue', 'sugarlabs/another', { type: 'issue' })], {})
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ key: 'sugarlabs', prs: 3, openPrs: 1, openIssues: 1,
      merged: 1, terminal: 2, rate: 50, median: 4, n: 1, waiting: 1 })
    expect(result[0].repositories).toHaveLength(2)
  })

  it('keeps watchlist-only and followed owners with unknown rates rather than fake zero percentages', () => {
    const rows = organizationSummaries([], { follow: ['vercel/next.js'], organizationWatchlist: ['Vercel', 'JuliaLang', 'julialang', 'invalid/owner'] })
    expect(rows.map((r) => r.key)).toEqual(['vercel', 'julialang'])
    expect(rows.every((r) => r.watched && r.rate === null && r.median === null)).toBe(true)
  })

  it('excludes archived and sleeping work from the active attention count', () => {
    const a = item('a', 'org/project', { ci: 'FAILING' })
    const b = item('b', 'org/project', { review: 'CHANGES_REQUESTED' })
    const c = item('c', 'org/project', { merge: 'CONFLICTING' })
    const d = item('d', 'org/project', { state: 'MERGED', ci: 'FAILING' })
    const [summary] = organizationSummaries([a, b, c, d], { meta: { b: { archive: b.updated }, c: { snooze: '2099-01-01' } } })
    expect(summary.actionable.map((i) => i.id)).toEqual(['a'])
  })

  it('rejects invalid owner names', () => {
    expect(['', '../test', 'a/b', 'a-', '-a', 'a'.repeat(40)].every((x) => !validOwner(x))).toBe(true)
    expect(['a', 'rust-lang', 'SugarLabs'].every(validOwner)).toBe(true)
  })
})
