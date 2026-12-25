// Why an AI empire took or turned down your Alliance offer: one plain line, and its score part by part. The AI saves its
// scoring with the reply (`AllianceExplanation::finish` and `explain_response`, crates/ai/src/diplomacy.rs).
// Each line and name must be true for every way its part of the score can count.
import { t } from './l10n';
import type { Breakdown, PeaceProposal } from './types';

type Reply = { proposal: Pick<PeaceProposal, 'explanation'>; accepted: boolean };

/** A refusal with a reason of its own, whatever the score. Engine English stays the lookup key. */
const REFUSED: Record<string, string> = {
  'The proposer is too close to victory': 'tooClose',
  'They broke an alliance with us': 'broke',
  'Our plans or treasury prevent this agreement': 'plans',
  'The deal terms prevent this agreement': 'terms',
};

/** Each part of the AI's score: its catalog key, and what it says when it counted for the offer or against it. */
export const SCORE_LINES: Record<string, { name: string; up?: string; down?: string }> = {
  'Base score': { name: 'base', down: 'baseDown' },
  'Shared enemy': { name: 'enemy', up: 'enemyUp' },
  'Wars joined by either side': { name: 'wars', up: 'warsUp', down: 'warsDown' },
  'We both fight the leader': { name: 'leader', up: 'leaderUp' },
  'We face the same coalition target': { name: 'coalition', up: 'coalitionUp' },
  'Shared threat': { name: 'threat', up: 'threatUp' },
  'We are in danger': { name: 'danger', up: 'dangerUp' },
  'Security after the exit discount': { name: 'security', up: 'securityUp' },
  'Wars we give up': { name: 'giveUp', down: 'giveUpDown' },
  'Shared vision': { name: 'vision', down: 'visionDown' },
  'Military passage': { name: 'passage', down: 'passageDown' },
  'Alliance with the leader': { name: 'allyLeader', down: 'allyLeaderDown' },
  'Upkeep cost': { name: 'upkeep', down: 'upkeepDown' },
  'Alliances held or committed': { name: 'held', down: 'heldDown' },
  'Alliance size': { name: 'size', down: 'sizeDown' },
  'Ally against a runaway leader': { name: 'runaway', up: 'runawayUp' },
  'Coalition against a runaway leader': { name: 'worry', up: 'worryUp' },
  'Unprepared for war': { name: 'unprepared', down: 'unpreparedDown' },
  'The Iron Guard needs this border': { name: 'iron', down: 'ironDown' },
  'Deal terms': { name: 'deal', up: 'dealUp', down: 'dealDown' },
  'Deal terms force refusal': { name: 'deal', down: 'dealForce' },
};

const replyText = (key: string) => t(`ui.diplo.replies.${key}`);

/** A scored part as the AI saves it, "Wars we give up: -35". Its other notes carry no signed number. */
const SCORED = /^(.+): ([+-]\d+)$/;

/** The one line under a reply, or null when the AI saved no scoring or its answer doesn't follow from the score. */
export function replyReason(reply: Reply): string | null {
  const { score, reasons } = reply.proposal.explanation ?? { score: null, reasons: [] };
  const refused = reply.accepted ? undefined : reasons.find((r) => r in REFUSED);
  if (refused) return replyText(REFUSED[refused]!);
  // Declined on a passing score: something else stopped it, so no part of the score is the reason.
  if (score === null || reply.accepted !== score >= 0) return null;
  let best: { size: number; line: string } | null = null;
  for (const reason of reasons) {
    const [, label, value] = SCORED.exec(reason) ?? [];
    const lineKey = label && SCORE_LINES[label]?.[reply.accepted ? 'up' : 'down'];
    const size = reply.accepted ? Number(value) : -Number(value);
    // "Base score" is on every Alliance: it is the reason only when nothing else counted against the offer.
    const weight = label === 'Base score' ? 0.5 : size;
    if (lineKey && size > 0 && weight > (best?.size ?? 0)) best = { size: weight, line: replyText(lineKey) };
  }
  // A long scoring folds its last parts into one sum. When that outweighs the best listed part, name none.
  const rest = Number(reasons.map((r) => /^Other factors: ([+-]\d+)$/.exec(r)?.[1]).find(Boolean) ?? 0);
  return best && (reply.accepted ? rest : -rest) <= best.size ? best.line : null;
}

/** The AI's score part by part, or null when it saved none, or an older game's parts don't add up. `note` says how the total settled the answer; it is null when it didn't and the line above already says what did. */
export function replyScore(reply: Reply): { table: Breakdown; note: string | null } | null {
  const { score, reasons } = reply.proposal.explanation ?? { score: null, reasons: [] };
  if (score === null) return null;
  const parts = reasons.flatMap((reason): Breakdown['parts'] => {
    const [, label, value] = SCORED.exec(reason) ?? [];
    return label ? [[SCORE_LINES[label]?.name ? replyText(SCORE_LINES[label]!.name) : replyText('everything'), Number(value)]] : [];
  });
  if (parts.reduce((sum, [, value]) => sum + value, 0) !== score) return null;
  const note = reply.accepted === score >= 0 ? replyText('acceptAt') : replyReason(reply) ? null : replyText('something');
  return { table: { parts, total: score }, note };
}
