export type SessionStatus = 'scheduled' | 'cancelled' | 'done';

export interface StudySession {
  id: string;
  projectId: string;
  studyId: string;
  participantId: string | null;
  title: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  inviteeName: string | null;
  inviteeEmail: string;
  consentNote: string;
  status: SessionStatus;
  meetUrl: string | null;
  sourceId: string | null;
  createdAt: string;
}

/** What the researcher fills in to schedule or move a session. */
export interface SessionInput {
  title: string;
  /** ISO 8601 instant. */
  startsAt: string;
  durationMinutes: number;
  /** IANA name such as Asia/Kolkata, used for the calendar event. */
  timeZone: string;
  inviteeEmail: string;
  inviteeName: string | null;
  participantId: string | null;
  consentNote: string;
}
