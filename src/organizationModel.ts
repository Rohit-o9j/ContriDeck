import { active, archived, asleep, assess, outcomes } from './engine'
import type { Item, Prefs } from './types'

export const ownerKey = (name: string) => name.trim().toLowerCase()
export const validOwner = (name: string) => /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(name)

// GitHub repository owners can be organizations or individual accounts. All metrics
// are derived from the current user's imported snapshot, never platform-wide rates.
export function organizationSummaries(items: Item[], prefs: Prefs) {
  const groups = new Map<string, { name: string; repositories: Map<string, string>; items: Item[] }>()
  function group(name: string) {
    const key = ownerKey(name)
    if (!validOwner(key)) return undefined
    if (!groups.has(key)) groups.set(key, { name, repositories: new Map(), items: [] })
    return groups.get(key)!
  }
  function addRepo(repo: string) {
    const [owner, name, extra] = repo.split('/')
    if (!name || extra !== undefined || !/^[\w.-]+$/.test(name) || name === '.' || name === '..') return
    const entry = group(owner)
    entry?.repositories.set(repo.toLowerCase(), repo)
    return entry
  }
  const seen = new Set<string>()
  for (const item of items) {
    if (seen.has(item.id)) continue
    const entry = addRepo(item.repo)
    if (!entry) continue
    seen.add(item.id)
    entry.items.push(item)
  }
  for (const repo of prefs.follow ?? []) addRepo(repo)
  const watchlist = new Set((prefs.organizationWatchlist ?? []).map(ownerKey))
  for (const name of watchlist) group(name)
  return [...groups.entries()].map(([key, entry]) => {
    const rows = [...entry.items].sort((a, b) => b.updated.localeCompare(a.updated))
    const prs = rows.filter((i) => i.type === 'pr')
    const actionable = rows.filter((i) => {
      const m = prefs.meta?.[i.id]
      return active(i) && !archived(i, m) && !asleep(m) && assess(i, m).owner === 'USER'
    })
    const waiting = prs.filter((i) => active(i) && assess(i, prefs.meta?.[i.id]).owner === 'MAINTAINER')
    const repositories = [...entry.repositories.values()].sort((a, b) => a.localeCompare(b))
    return {
      key, name: entry.name, repositories, items: rows, prs: prs.length,
      openPrs: prs.filter(active).length, openIssues: rows.filter((i) => i.type === 'issue' && active(i)).length,
      actionable, waiting: waiting.length, ...outcomes(rows), latest: rows[0]?.updated,
      watched: watchlist.has(key),
    }
  })
}

export type OrganizationSummary = ReturnType<typeof organizationSummaries>[number]
