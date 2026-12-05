import { CLI_WORKERS } from './detect.mjs';

const CLI_SET = new Set(CLI_WORKERS);

/**
 * Infer orchestration mode from the user's task description when not explicitly given.
 */
export function inferMode(task = '') {
  const lower = String(task).toLowerCase();
  if (/\b(deploy|release|publish|ship to prod|push to prod)\b/.test(lower)) return 'deploy';
  if (/\b(review|audit|pr diff|code review|security check|inspect diff)\b/.test(lower)) return 'review';
  if (/\b(debate|compare|trade-?off|second opinion|architecture decision|pros and cons)\b/.test(lower)) return 'debate';
  if (/\b(plan|design|spec|roadmap|break down|breakdown)\b/.test(lower)) return 'plan';
  if (/\b(fix|debug|bug|error|crash|failing test|stack trace)\b/.test(lower)) return 'fix';
  return 'implement';
}

function pickAvailable(preferred, availableSet, excludeConductor, limit) {
  const chosen = [];
  for (const name of preferred) {
    if (name === excludeConductor) continue;
    if (!availableSet.has(name)) continue;
    if (!chosen.includes(name)) chosen.push(name);
    if (chosen.length >= limit) break;
  }
  return chosen;
}

/**
 * Deterministic, zero-token task router.
 * Guarantees the write-safety invariant: at most one write-capable worker on the primary tree,
 * or explicit worktree isolation when multiple writers are requested.
 */
export function routeTask(task, detected, config, options = {}) {
  const mode = options.mode && options.mode !== 'auto' ? options.mode : inferMode(task);
  const conductor = options.conductor || null;
  const availableWorkers = detected?.summary?.availableWorkers || [];
  const availableSet = new Set(availableWorkers);
  const availableDeploy = detected?.summary?.availableDeploy || [];

  if (mode === 'deploy') {
    return {
      mode: 'deploy',
      task,
      conductor,
      parallel: false,
      writeSafety: 'confirmation-gated',
      requiresConfirmation: config?.confirmDeploy !== false,
      deployTargets: availableDeploy,
      workers: [],
      rationale:
        availableDeploy.length > 0
          ? `Detected deploy CLIs (${availableDeploy.join(', ')}). Never execute deploy commands without explicit user confirmation.`
          : 'No deploy CLIs detected (vercel, wrangler, railway, flyctl, netlify, gh). Confirm target tool with user before proceeding.',
    };
  }

  const routeOrder = config?.routes?.[mode] || config?.routes?.implement || availableWorkers;
  const fallbackOrder = [...routeOrder, ...availableWorkers];

  if (mode === 'review' || mode === 'debate' || mode === 'plan') {
    const limit = mode === 'review' ? 3 : 2;
    const selected = pickAvailable(fallbackOrder, availableSet, conductor, limit);
    return {
      mode,
      task,
      conductor,
      parallel: selected.length > 1,
      writeSafety: 'read-only-parallel',
      requiresConfirmation: false,
      workers: selected.map((name) => ({
        name,
        mode: 'read-only',
        worktree: false,
      })),
      rationale:
        selected.length > 0
          ? `Selected ${selected.length} read-only worker(s) (${selected.join(', ')}) for parallel ${mode} without working-tree write conflicts.`
          : 'No external workers available; conductor should handle the task directly.',
    };
  }

  // Implement mode: single primary writer + optional read-only reviewer
  const cliAvailable = fallbackOrder.filter((w) => availableSet.has(w) && CLI_SET.has(w) && w !== conductor);
  const primaryWriter = cliAvailable[0] || null;
  const reviewerCandidates = fallbackOrder.filter(
    (w) => availableSet.has(w) && w !== conductor && w !== primaryWriter
  );
  const secondaryReviewer = reviewerCandidates[0] || null;

  const workers = [];
  if (primaryWriter) {
    workers.push({
      name: primaryWriter,
      mode: options.worktree ? 'write' : 'write',
      worktree: Boolean(options.worktree),
      role: 'implementer',
    });
  }
  if (secondaryReviewer) {
    workers.push({
      name: secondaryReviewer,
      mode: 'read-only',
      worktree: false,
      role: 'reviewer',
    });
  }

  return {
    mode: mode === 'fix' ? 'fix' : 'implement',
    task,
    conductor,
    parallel: false,
    writeSafety: options.worktree ? 'worktree-isolated' : 'single-writer',
    requiresConfirmation: false,
    workers,
    rationale: primaryWriter
      ? `Assigned single writer (${primaryWriter})${secondaryReviewer ? ` followed by read-only reviewer (${secondaryReviewer})` : ''} to prevent concurrent file conflicts.`
      : 'No external write-capable CLI workers detected; conductor should implement directly and optionally request read-only API review.',
  };
}
