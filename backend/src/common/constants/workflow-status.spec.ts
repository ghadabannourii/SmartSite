import { describe, expect, it } from 'vitest';

import {
  DELIVERY_STATUSES,
  EMPLOYEE_STATUSES,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
  INCIDENT_TRANSITIONS,
  MATERIAL_REQUEST_STATUSES,
  MATERIAL_REQUEST_TRANSITIONS,
  PROJECT_STATUSES,
  PURCHASE_ORDER_STATUSES,
  PURCHASE_ORDER_TRANSITIONS,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from './enums.js';

type TransitionMap = Readonly<Record<string, readonly string[]>>;

function asTransitionMap(map: object): TransitionMap {
  return map as unknown as TransitionMap;
}

function expectValidWorkflow(
  statuses: readonly string[],
  transitions: TransitionMap,
  terminalStatuses: readonly string[],
): void {
  const known = new Set(statuses);

  expect(Object.keys(transitions).sort()).toEqual([...known].sort());

  for (const [from, targets] of Object.entries(transitions)) {
    expect(known.has(from)).toBe(true);
    expect(new Set(targets).size).toBe(targets.length);
    for (const to of targets) {
      expect(known.has(to)).toBe(true);
      expect(to).not.toBe(from);
    }
  }

  for (const status of statuses) {
    if (terminalStatuses.includes(status)) {
      expect(transitions[status]).toEqual([]);
    } else {
      expect(transitions[status]?.length).toBeGreaterThan(0);
    }
  }
}

describe('workflow status constants', () => {
  it('material request transitions form a closed graph', () => {
    expectValidWorkflow(MATERIAL_REQUEST_STATUSES, asTransitionMap(MATERIAL_REQUEST_TRANSITIONS), [
      'CLOSED',
      'CANCELLED',
    ]);
  });

  it('purchase order transitions form a closed graph', () => {
    expectValidWorkflow(PURCHASE_ORDER_STATUSES, asTransitionMap(PURCHASE_ORDER_TRANSITIONS), [
      'CLOSED',
      'CANCELLED',
    ]);
  });

  it('incident transitions form a closed graph', () => {
    expectValidWorkflow(INCIDENT_STATUSES, asTransitionMap(INCIDENT_TRANSITIONS), ['closed']);
  });

  it('documents the key recovery and terminal paths', () => {
    expect(MATERIAL_REQUEST_TRANSITIONS.DRAFT).toContain('SUBMITTED');
    expect(MATERIAL_REQUEST_TRANSITIONS.REJECTED).toEqual(['DRAFT']);
    expect(MATERIAL_REQUEST_TRANSITIONS.CLOSED).toEqual([]);

    expect(PURCHASE_ORDER_TRANSITIONS.PENDING_APPROVAL).toEqual(
      expect.arrayContaining(['APPROVED', 'REJECTED', 'CANCELLED']),
    );
    expect(PURCHASE_ORDER_TRANSITIONS.DELIVERED).toEqual(['CLOSED']);

    expect(INCIDENT_TRANSITIONS.open).toContain('investigating');
    expect(INCIDENT_TRANSITIONS.resolved).toContain('closed');
    expect(INCIDENT_TRANSITIONS.closed).toEqual([]);
  });

  it('keeps status and priority vocabularies unique and well formed', () => {
    const vocabularies: readonly (readonly string[])[] = [
      PROJECT_STATUSES,
      EMPLOYEE_STATUSES,
      DELIVERY_STATUSES,
      MATERIAL_REQUEST_STATUSES,
      PURCHASE_ORDER_STATUSES,
      TASK_STATUSES,
      TASK_PRIORITIES,
      INCIDENT_STATUSES,
      INCIDENT_SEVERITIES,
    ];

    for (const values of vocabularies) {
      expect(values.length).toBeGreaterThan(0);
      expect(new Set(values).size).toBe(values.length);
      expect(values.every((value) => value.length > 0 && value === value.trim())).toBe(true);
    }
  });
});
