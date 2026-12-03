// Moves a request through its workflow and assigns it, reporting exactly what happened.
import { pickTransition, resolutionFor } from './routing-core';
import { assignIssue, doTransition, getStatus, getTransitions, getUserName } from './jira';
import { getSettings } from './settings';

export async function routeRequest(issueKey, purpose, { assignSenior = false } = {}) {
  const settings = await getSettings();
  const result = { purpose, assignedTo: null, assignNote: null, statusFrom: null, statusTo: null, statusNote: null };
  const current = await getStatus(issueKey);
  result.statusFrom = current.name;

  if (assignSenior) {
    if (!settings.seniorReviewerId) {
      result.assignNote = 'No senior reviewer is set on the settings page, so the request was not assigned.';
    } else {
      const name = (await getUserName(settings.seniorReviewerId)) || 'the senior reviewer';
      if (current.assigneeId === settings.seniorReviewerId) {
        result.assignedTo = name;
        result.assignNote = `Already assigned to ${name}.`;
      } else {
        try {
          await assignIssue(issueKey, settings.seniorReviewerId);
          result.assignedTo = name;
          result.assignNote = `Assigned to ${name}.`;
        } catch (e) {
          result.assignNote = `Could not assign to ${name}: ${e.message}`;
        }
      }
    }
  }

  if (!settings.moveStatus) {
    result.statusNote = 'Status changes are turned off on the settings page.';
    return result;
  }
  try {
    const pick = pickTransition(await getTransitions(issueKey), purpose, current.category, current.name);
    if (pick.skip) {
      result.statusNote = `Status left as ${current.name} (${pick.skip}).`;
    } else {
      const resolution = resolutionFor(pick.transition);
      await doTransition(issueKey, pick.transition.id, resolution ? { resolution } : undefined);
      result.statusTo = pick.transition.to.name;
      result.statusNote = `Moved from ${current.name} to ${pick.transition.to.name}.`;
    }
  } catch (e) {
    result.statusNote = `Status left as ${current.name}: ${e.message}`;
  }
  return result;
}

export function routingLine(r) {
  if (!r) return '';
  return [r.assignNote, r.statusNote].filter(Boolean).join(' ');
}
