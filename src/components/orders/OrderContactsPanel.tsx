import { useState } from 'react';
import type { Order, OrderContact } from '../../types/order';
import { updateOrder } from '../../api/orders';
import { isShadowReader } from '../../lib/roles';
import InPlaceEdit from './InPlaceEdit';

type ContactField = 'ordering_contact' | 'for_whom';

const LABELS: Record<ContactField, string> = {
  ordering_contact: 'Ordering contact',
  for_whom: 'Who it is for',
};

function contactLine(contact: OrderContact | null | undefined): string {
  if (!contact) return 'Not named';
  return [contact.name, contact.title, contact.email, contact.phone].filter(Boolean).join(' · ');
}

function ContactFields({ draft, onChange, testId }: { draft: OrderContact; onChange: (next: OrderContact) => void; testId: string }) {
  const field = (key: keyof OrderContact, label: string, type = 'text') => (
    <label className="block text-xs font-medium text-gray-500">
      {label}
      <input type={type} value={(draft[key] as string | null | undefined) ?? ''} onChange={(e) => onChange({ ...draft, [key]: e.target.value })} className="mt-1 block w-full rounded border border-gray-300 px-2 py-1.5 text-sm" data-testid={`${testId}-${key}`} />
    </label>
  );
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {field('name', 'Name')}
      {field('title', 'Title')}
      {field('email', 'Email', 'email')}
      {field('phone', 'Phone', 'tel')}
    </div>
  );
}

/** C3 in-place edits (1 Dec 2026): the ordering contact and who the order is
 * for, each edited where it is shown; one audit row per contact. */
export default function OrderContactsPanel({ order, onOrderChanged, readOnly = isShadowReader() }: { order: Order; onOrderChanged: (order: Order) => void; readOnly?: boolean }) {
  const [drafts, setDrafts] = useState<Record<ContactField, OrderContact>>({
    ordering_contact: { ...(order.ordering_contact ?? { name: '' }) },
    for_whom: { ...(order.for_whom ?? { name: '' }) },
  });

  const save = (field: ContactField) => async (why: string) => {
    const draft = drafts[field];
    const value: OrderContact | null = draft.name.trim()
      ? { name: draft.name.trim(), title: draft.title || null, email: draft.email || null, phone: draft.phone || null }
      : null;
    const updated = await updateOrder(order.id, { [field]: value, why });
    onOrderChanged(updated);
    setDrafts((prev) => ({ ...prev, [field]: { ...(updated[field] ?? { name: '' }) } }));
  };

  return (
    <div className="rounded-lg border bg-white p-4" data-testid="order-contacts">
      <h3 className="font-medium text-gray-900">People on the order</h3>
      {(['ordering_contact', 'for_whom'] as ContactField[]).map((field) => (
        <div key={field} className="mt-3" data-testid={`contact-${field}`}>
          <p className="text-xs font-medium text-gray-500">{LABELS[field]}</p>
          <p className="text-sm text-gray-700" data-testid={`contact-${field}-value`}>{contactLine(order[field])}</p>
          <InPlaceEdit
            what={LABELS[field]}
            testId={`contact-${field}`}
            readOnly={readOnly}
            fields={<ContactFields draft={drafts[field]} onChange={(next) => setDrafts((prev) => ({ ...prev, [field]: next }))} testId={`contact-${field}`} />}
            save={save(field)}
          />
        </div>
      ))}
      {!readOnly ? <p className="mt-2 text-xs text-gray-500">A contact left with no name is cleared.</p> : null}
    </div>
  );
}
