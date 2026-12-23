export const CONTACT_STATUSES = ['available', 'invited', 'do_not_contact'] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];

export interface PanelPerson {
  id: string;
  projectId: string;
  name: string;
  email: string;
  segment: string | null;
  notes: string | null;
  contactStatus: ContactStatus;
  lastContactedAt: string | null;
  participantId: string | null;
  createdAt: string;
}

export interface PanelPersonInput {
  name: string;
  email: string;
  segment: string | null;
  notes: string | null;
  contactStatus: ContactStatus;
}
