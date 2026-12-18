import { useEffect, useRef, useState } from 'react';
import { MockCampaignEngine, type MockContact, type MockExpert } from '@/lib/mockDialerEngine';

type Snapshot = ReturnType<MockCampaignEngine['snapshot']>;
type Expert = { id: string; name: string; department: string; available: boolean; outcome: MockExpert['outcome'] };

function parseNumbers(text: string) {
  const valid: string[] = [];
  let invalid = 0;
  let duplicates = 0;
  const seen = new Set<string>();
  for (const value of text.split(/[\n,;]+/).map((part) => part.trim().replace(/^"|"$/g, '')).filter(Boolean)) {
    const digits = value.replace(/[\s()+-]/g, '');
    const mobile = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
    if (!/^[6-9]\d{9}$/.test(mobile)) { invalid++; continue; }
    const number = `+91${mobile}`;
    if (seen.has(number)) { duplicates++; continue; }
    seen.add(number);
    valid.push(number);
  }
  return { valid, invalid, duplicates };
}

const fieldClass = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900';
const buttonClass = 'rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40';

export function AdminAutoDialerPage() {
  const [numbers, setNumbers] = useState('');
  const [department, setDepartment] = useState('');
  const [expertName, setExpertName] = useState('');
  const [experts, setExperts] = useState<Expert[]>([]);
  const [concurrency, setConcurrency] = useState(1);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [notice, setNotice] = useState('');
  const engine = useRef<MockCampaignEngine | null>(null);
  const parsed = parseNumbers(numbers);
  const active = snapshot?.state === 'running' || snapshot?.state === 'paused';

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = engine.current;
      if (!current) return;
      current.advance(250);
      setSnapshot(current.snapshot());
    }, 250);
    return () => window.clearInterval(timer);
  }, []);

  async function readFile(file: File | undefined) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) { setNotice('Please select a CSV file with one phone number per row.'); return; }
    if (file.size > 2 * 1024 * 1024) { setNotice('Simulation CSV must be 2 MB or smaller.'); return; }
    try {
      const text = await file.text();
      const rows = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((row) => row.split(',')[0].trim());
      if (/^(phone|mobile|number|phone number|mobile number)$/i.test(rows[0] ?? '')) rows.shift();
      setNumbers(rows.join('\n'));
      setNotice('CSV first column loaded. Review the validation counts below.');
    } catch { setNotice('Could not read the CSV file.'); }
  }

  function addExpert() {
    if (!expertName.trim() || !department.trim()) { setNotice('Enter a department and expert name first.'); return; }
    setExperts((items) => [...items, { id: crypto.randomUUID(), name: expertName.trim(), department: department.trim(), available: true, outcome: 'answered' }]);
    setExpertName('');
    setNotice('Expert added to this simulation.');
  }

  function start() {
    if (!parsed.valid.length || !department.trim() || !Number.isInteger(concurrency) || concurrency < 1) {
      setNotice('Enter valid numbers, a department and a positive concurrency.'); return;
    }
    const outcomes: MockContact['outcome'][] = ['answered', 'busy', 'no_answer', 'failed'];
    const contacts: MockContact[] = parsed.valid.map((_number, index) => ({
      id: `Contact ${index + 1}`, outcome: outcomes[index % outcomes.length], digit: '1',
    }));
    const mockExperts: MockExpert[] = experts.map((expert) => ({
      id: expert.id, departmentIds: [expert.department], available: expert.available, outcome: expert.outcome,
    }));
    engine.current = new MockCampaignEngine(contacts, mockExperts, {
      departmentId: department.trim(), concurrency, callDurationMs: 2000, ringTimeoutMs: 1000,
    });
    engine.current.start();
    setSnapshot(engine.current.snapshot());
    setNotice('Simulation started. No phone calls are placed.');
  }

  function control(action: 'pause' | 'resume' | 'stop') {
    if (!engine.current) return;
    engine.current[action]();
    setSnapshot(engine.current.snapshot());
    setNotice(`Simulation ${action === 'pause' ? 'paused' : action === 'resume' ? 'resumed' : 'stopped'}.`);
  }

  const events = snapshot?.events ?? [];
  const count = (kind: string) => events.filter((event) => event.kind === kind).length;
  const expertNames = new Map(experts.map((expert) => [expert.id, expert.name]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Auto Dialer</h1>
        <p className="text-sm text-slate-600">Offline campaign simulator. No real calls are placed. Settings last until you leave this page.</p>
      </div>
      {notice && <div role="status" className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">{notice}</div>}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Campaign setup</h2>
        <fieldset disabled={active} className="space-y-4 disabled:opacity-60">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">Department<input className={fieldClass} value={department} onChange={(event) => setDepartment(event.target.value)} placeholder="Department name" /></label>
            <label className="grid gap-1 text-sm">Simultaneous calls<input className={fieldClass} type="number" min={1} value={concurrency} onChange={(event) => setConcurrency(Number(event.target.value))} /></label>
          </div>
          <label className="grid gap-1 text-sm">Paste mobile numbers<textarea className={`${fieldClass} min-h-28`} value={numbers} onChange={(event) => setNumbers(event.target.value)} placeholder="One number per line or comma separated" /></label>
          <label className="grid gap-1 text-sm">Or load a CSV with numbers in the first column<input type="file" accept=".csv,text/csv" onChange={(event) => void readFile(event.target.files?.[0])} className={fieldClass} /></label>
          <p className="text-sm text-slate-600">Valid {parsed.valid.length} · Invalid {parsed.invalid} · Duplicates {parsed.duplicates}</p>
        </fieldset>
      </section>
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Health Experts</h2>
        <p className="text-sm text-slate-600">Add experts for the department above. There is no fixed expert count.</p>
        <fieldset disabled={active} className="flex flex-wrap gap-2">
          <input className={fieldClass} value={expertName} onChange={(event) => setExpertName(event.target.value)} placeholder="Expert name" />
          <button type="button" className={buttonClass} onClick={addExpert}>Add expert</button>
        </fieldset>
        {experts.length === 0 && <p className="text-sm text-slate-500">No experts added yet.</p>}
        {experts.map((expert) => <div key={expert.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">
          <span className="font-medium">{expert.name} · {expert.department}</span>
          <label><input type="checkbox" disabled={active} checked={expert.available} onChange={(event) => setExperts((items) => items.map((item) => item.id === expert.id ? { ...item, available: event.target.checked } : item))} /> Available</label>
          <select aria-label={`Simulated outcome for ${expert.name}`} className={fieldClass} disabled={active} value={expert.outcome} onChange={(event) => setExperts((items) => items.map((item) => item.id === expert.id ? { ...item, outcome: event.target.value as Expert['outcome'] } : item))}>
            <option value="answered">Answers</option><option value="busy">Busy</option><option value="timeout">Timeout</option>
          </select>
          <button type="button" disabled={active} className="text-red-700" onClick={() => setExperts((items) => items.filter((item) => item.id !== expert.id))}>Remove</button>
        </div>)}
      </section>
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Simulation control center</h2>
        <p className="text-sm text-slate-600">State · {snapshot?.state ?? 'draft'}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={buttonClass} disabled={active} onClick={start}>Start simulation</button>
          <button type="button" className={buttonClass} disabled={snapshot?.state !== 'running'} onClick={() => control('pause')}>Pause</button>
          <button type="button" className={buttonClass} disabled={snapshot?.state !== 'paused'} onClick={() => control('resume')}>Resume</button>
          <button type="button" className={buttonClass} disabled={!active} onClick={() => control('stop')}>Stop</button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['Pending', snapshot?.pending ?? 0], ['In progress', snapshot?.active ?? 0], ['Answered', count('answered')],
            ['Connected', count('connected')], ['Busy', count('busy')], ['No answer', count('no_answer')],
            ['Failed', count('failed')], ['No expert', count('no_expert')],
          ].map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-600">{label}</p><p className="text-xl font-semibold">{value}</p></div>)}
        </div>
        <h3 className="font-semibold">Recent events</h3>
        {events.length === 0 ? <p className="text-sm text-slate-500">Start a simulation to see events.</p> :
          <div className="max-h-72 overflow-auto divide-y rounded-lg border text-sm">{events.slice(-100).reverse().map((event, index) =>
            <div key={`${event.atMs}-${index}`} className="flex justify-between gap-3 p-2"><span>{event.contactId} · {event.kind}</span><span className="text-slate-500">{event.expertId ? expertNames.get(event.expertId) : `${event.atMs} ms`}</span></div>
          )}</div>}
      </section>
    </div>
  );
}
