// Puts the changes of two devices together, when both changed the same account.
// base:   what this browser and the account last had in common (null if unknown, e.g. after a reload)
// local:  this browser's data now
// remote: the account's data now, saved by the other device
// Rule: what you changed here since "base" wins; everything else comes from the account.

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)

// Did you do something to this job? A refresh updates these fields by itself: they don't count.
const sameJob = (a, b) => {
  const yours = ({ seenAt, areas, description, ...rest }) => rest
  return a === b || same(yours(a), yours(b))
}

// preferLocal: used only when there is no base, so we can't tell which side changed
function mergeKeys(base, local = {}, remote = {}, preferLocal = false) {
  const out = {}
  for (const key of new Set([...Object.keys(remote), ...Object.keys(local)])) {
    let takeLocal
    if (base) takeLocal = !same(local[key], base[key])
    else takeLocal = !(key in remote) || (preferLocal && key in local)
    const from = takeLocal ? local : remote
    if (key in from) out[key] = from[key]
  }
  return out
}

function latestStep(job) {
  return Math.max(0, ...(job.history ?? []).map((h) => new Date(h.at).getTime() || 0))
}

function mergeJobs(base, local, remote, preferLocal) {
  const baseById = base ? new Map(base.map((j) => [j.id, j])) : null
  const localById = new Map(local.map((j) => [j.id, j]))
  const remoteById = new Map(remote.map((j) => [j.id, j]))
  const out = []

  for (const job of local) {
    const other = remoteById.get(job.id)
    const before = baseById?.get(job.id)
    if (!other) {
      // Not in the account: deleted on the other device (unless you changed it here), or new here
      if (!before || !sameJob(job, before)) out.push(job)
    } else if (baseById) {
      // Field by field: a note written here and a move made there are both kept
      out.push(before ? mergeKeys(before, job, other) : job)
    } else {
      // No base: the copy that moved last in the pipeline
      const gap = latestStep(job) - latestStep(other)
      out.push(gap > 0 || (gap === 0 && preferLocal) ? job : other)
    }
  }
  for (const job of remote) {
    if (localById.has(job.id)) continue
    const before = baseById?.get(job.id)
    // Deleted here: stays deleted, unless the other device changed it since
    if (!before || !sameJob(job, before)) out.push(job)
  }
  return out
}

// Both devices can find the same live job by themselves, under two different ids: keep the one you worked on
function removeTwins(jobs, letters) {
  const worth = (j) => (letters[j.id] ? 4 : 0) + (j.stage !== 'inbox' ? 2 : 0) + (j.notes ? 1 : 0)
  const best = new Map()
  for (const j of jobs) {
    if (!j.externalId) continue
    const kept = best.get(j.externalId)
    if (!kept || worth(j) > worth(kept)) best.set(j.externalId, j)
  }
  return jobs.filter((j) => !j.externalId || best.get(j.externalId) === j)
}

export function mergeData(base, local, remote, preferLocal = false) {
  const letters = mergeKeys(base && (base.letters ?? {}), local.letters, remote.letters, preferLocal)
  return {
    ...mergeKeys(base, local, remote, preferLocal),
    profile: mergeKeys(base && (base.profile ?? {}), local.profile, remote.profile, preferLocal),
    letters,
    jobs: removeTwins(mergeJobs(base?.jobs ?? null, local.jobs, remote.jobs, preferLocal), letters),
  }
}
