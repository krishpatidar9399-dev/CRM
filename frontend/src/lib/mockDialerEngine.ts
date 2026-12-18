/** Offline simulation only. This module never contacts a telephony provider. */
export type MockOutcome = 'answered' | 'busy' | 'no_answer' | 'failed';
export type ExpertOutcome = 'answered' | 'busy' | 'timeout';
export type MockDigit = '1' | '2' | '3' | '9' | 'unknown' | 'none';
export type CampaignState = 'draft' | 'running' | 'paused' | 'stopped' | 'completed';

export interface MockContact {
  id: string;
  outcome: MockOutcome;
  digit: MockDigit;
  suppressed?: boolean;
}

export interface MockExpert {
  id: string;
  departmentIds: string[];
  available: boolean;
  outcome: ExpertOutcome;
}

export interface SimulationConfig {
  departmentId: string;
  concurrency: number;
  callDurationMs: number;
  ringTimeoutMs: number;
}

export interface SimulationEvent {
  atMs: number;
  contactId: string;
  kind: 'dialing' | 'answered' | 'busy' | 'no_answer' | 'failed' | 'digit' |
    'expert_attempt' | 'expert_busy' | 'expert_timeout' | 'connected' |
    'callback' | 'opted_out' | 'no_expert' | 'completed' | 'skipped';
  expertId?: string;
  digit?: MockDigit;
}

interface ActiveCall {
  contact: MockContact;
  finishesAt: number;
}

/** A deterministic, virtual-time model for exercising campaign controls locally. */
export class MockCampaignEngine {
  private state: CampaignState = 'draft';
  private now = 0;
  private next = 0;
  private readonly contacts: MockContact[];
  private readonly experts: MockExpert[];
  private readonly config: SimulationConfig;
  private active: ActiveCall[] = [];
  private events: SimulationEvent[] = [];

  constructor(contacts: MockContact[], experts: MockExpert[], config: SimulationConfig) {
    if (!Number.isInteger(config.concurrency) || config.concurrency < 1 ||
        !Number.isFinite(config.callDurationMs) || config.callDurationMs <= 0 ||
        !Number.isFinite(config.ringTimeoutMs) || config.ringTimeoutMs <= 0) {
      throw new Error('Concurrency and durations must be positive.');
    }
    if (new Set(contacts.map((contact) => contact.id)).size !== contacts.length ||
        new Set(experts.map((expert) => expert.id)).size !== experts.length) {
      throw new Error('Contact and expert IDs must be unique.');
    }
    this.contacts = contacts.map((contact) => ({ ...contact }));
    this.experts = experts.map((expert) => ({ ...expert, departmentIds: [...expert.departmentIds] }));
    this.config = { ...config };
  }

  start(): void {
    if (this.state !== 'draft') throw new Error('Only a draft campaign can start.');
    this.state = 'running';
    this.dispatch();
  }

  pause(): void {
    if (this.state !== 'running') throw new Error('Only a running campaign can pause.');
    this.state = 'paused';
  }

  resume(): void {
    if (this.state !== 'paused') throw new Error('Only a paused campaign can resume.');
    this.state = 'running';
    this.dispatch();
  }

  stop(): void {
    if (this.state !== 'running' && this.state !== 'paused') throw new Error('Campaign is not active.');
    this.state = 'stopped';
  }

  /** Advance to each completion in order, dispatching only while running. */
  advance(milliseconds: number): void {
    if (!Number.isFinite(milliseconds) || milliseconds < 0) throw new Error('Invalid time interval.');
    const end = this.now + milliseconds;
    while (this.active.length) {
      const nextTime = Math.min(...this.active.map((call) => call.finishesAt));
      if (nextTime > end) break;
      this.now = nextTime;
      const finished = this.active.filter((call) => call.finishesAt === nextTime);
      this.active = this.active.filter((call) => call.finishesAt !== nextTime);
      for (const call of finished) this.finish(call.contact);
      this.dispatch();
    }
    this.now = end;
  }

  snapshot() {
    return {
      state: this.state,
      elapsedMs: this.now,
      pending: this.contacts.length - this.next,
      active: this.active.length,
      events: this.events.map((event) => ({ ...event })),
    };
  }

  private emit(contactId: string, kind: SimulationEvent['kind'], extra: Partial<SimulationEvent> = {}) {
    this.events.push({ ...extra, atMs: this.now, contactId, kind });
  }

  private dispatch() {
    while (this.state === 'running' && this.active.length < this.config.concurrency && this.next < this.contacts.length) {
      const contact = this.contacts[this.next++];
      if (contact.suppressed) {
        this.emit(contact.id, 'skipped');
        continue;
      }
      this.emit(contact.id, 'dialing');
      this.active.push({ contact, finishesAt: this.now + this.config.callDurationMs });
    }
    if (this.state === 'running' && this.next === this.contacts.length && this.active.length === 0) {
      this.state = 'completed';
    }
  }

  private finish(contact: MockContact) {
    if (contact.outcome !== 'answered') {
      this.emit(contact.id, contact.outcome);
      return;
    }
    this.emit(contact.id, 'answered');
    this.emit(contact.id, 'digit', { digit: contact.digit });
    if (contact.digit === '9') this.emit(contact.id, 'opted_out');
    else if (contact.digit === '2') this.emit(contact.id, 'callback');
    else if (contact.digit === '1') {
      const eligible = this.experts.filter((expert) => expert.available && expert.departmentIds.includes(this.config.departmentId));
      let connected = false;
      for (const expert of eligible) {
        this.emit(contact.id, 'expert_attempt', { expertId: expert.id });
        if (expert.outcome === 'answered') {
          this.emit(contact.id, 'connected', { expertId: expert.id });
          connected = true;
          break;
        }
        this.emit(contact.id, expert.outcome === 'busy' ? 'expert_busy' : 'expert_timeout', { expertId: expert.id });
      }
      if (!connected) this.emit(contact.id, 'no_expert');
    }
    this.emit(contact.id, 'completed');
  }
}
