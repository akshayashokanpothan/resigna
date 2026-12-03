import { describe, expect, it } from 'vitest';
import {
  analyzeSourceV1,
  draftInsightsV1,
  extractObservationsV2,
  suggestTagsV1,
  suggestThemesV1,
  detectPatternsV1,
  findGapsV1,
  draftPersonaV1,
  draftArtifactV1,
} from '../../tasks';
import {
  RulesProvider,
  analyzeSource,
  draftInsights,
  extractObservations,
  sentences,
  suggestTags,
  suggestThemes,
  detectPatterns,
  findGaps,
  suggestOpportunities,
  draftPersona,
  draftArtifact,
} from './rules.provider';
import { findSignals, keywords } from './signals';
import type { SuggestThemesInput } from '../../tasks/suggest-themes.v1';
import type { DraftPersonaInput } from '../../tasks/draft-persona.v1';
import type { DraftArtifactInput } from '../../tasks/draft-artifact.v1';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const transcript = [
  {
    speaker: 'Mod',
    isResearcher: true,
    text: 'Mod: How do you book an appointment? What gets in the way?',
  },
  {
    speaker: 'A',
    isResearcher: false,
    text: 'A: Honestly the booking page is so confusing. I never know if my booking went through, so I call the clinic to check again.',
  },
  { speaker: 'A', isResearcher: false, text: 'A: Yes. Okay. Sure.' },
  {
    speaker: 'B',
    isResearcher: false,
    text: 'B: My name is Priya Shah and I work at Apollo Clinics. I wish the booking confirmation came by text, it would help a lot.',
  },
  {
    speaker: 'B',
    isResearcher: false,
    text: 'B: I was worried my booking was lost, the reminder email never arrived and that is frustrating.',
  },
];

const input = {
  studyGoal: 'Understand how patients book clinic appointments',
  researchQuestions: ['What makes booking hard?'],
  sourceType: 'interview_transcript',
  segments: transcript.map((s, n) => ({
    id: id(n),
    participant: s.isResearcher ? null : `P0${n}`,
    ...s,
  })),
};

describe('signals', () => {
  it('finds whole words and phrase endings, one hit per kind', () => {
    const hits = findSignals('It was so frustrating, I ended up calling instead.');
    expect(hits.map((h) => h.kind)).toEqual(['pain_point', 'workaround']);
    expect(hits[0]!.phrase).toBe('frustrating');
    expect(findSignals('The issuer was fine')).toEqual([]);
  });

  it('treats curly apostrophes like straight ones', () => {
    expect(findSignals('It doesn’t work for me')[0]?.phrase).toBe('doesn’t work');
  });

  it('keeps content words only', () => {
    expect(keywords("I really don't like the clinic's booking page")).toEqual([
      'clinic',
      'booking',
      'page',
    ]);
    expect(keywords('Honestly it usually gets confusing')).toEqual(['confusing']);
  });
});

describe('Resigna Basic', () => {
  it('splits sentences as exact substrings', () => {
    const text = 'One here. Two there! Three?';
    for (const s of sentences(text)) expect(text).toContain(s);
    expect(sentences(text)).toHaveLength(3);
  });

  it('suggests quotes from participants only, each exact and explained', () => {
    const out = analyzeSourceV1.output.parse(analyzeSource(input));
    expect(out.quotes.length).toBeGreaterThan(0);
    for (const q of out.quotes) {
      const seg = input.segments[Number(q.segment.slice(1)) - 1]!;
      expect(seg.isResearcher).toBe(false);
      expect(seg.text).toContain(q.quote);
      expect(q.why).toMatch(/^[A-Z].* \(“.+”\)\./);
    }
    expect(out.quotes.some((q) => q.quote.includes('so confusing'))).toBe(true);
    expect(out.quotes.some((q) => q.quote === 'Yes. Okay. Sure.')).toBe(false);
  });

  it('leaves timestamps and speaker labels out of quotes', () => {
    const out = analyzeSource({
      ...input,
      segments: [
        {
          id: id(9),
          speaker: 'P01',
          isResearcher: false,
          participant: 'P01',
          text: '[00:00:48] P01: Honestly the booking page is so confusing and I gave up twice.',
        },
      ],
    });
    expect(out.quotes[0]?.quote).toBe(
      'Honestly the booking page is so confusing and I gave up twice.',
    );
  });

  it('flags names and workplaces as possible personal data', () => {
    const { personalData } = analyzeSource(input);
    expect(personalData).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ segment: 'S4', text: 'Priya Shah', category: 'name' }),
        expect.objectContaining({
          segment: 'S4',
          text: 'Apollo Clinics',
          category: 'organisation',
        }),
      ]),
    );
  });

  it('flags self-introductions, emails and phone numbers', () => {
    const seg = (text: string) => ({
      id: id(1),
      speaker: 'P01',
      isResearcher: false,
      participant: 'P01',
      text,
    });
    const run = (text: string) =>
      analyzeSource({ ...input, segments: [seg(text)] }).personalData.map((p) => [
        p.category,
        p.text,
      ]);
    expect(run('Hi, I am Meera Nair. Mail me at meera@northlight.example.')).toEqual([
      ['name', 'Meera Nair'],
      ['email', 'meera@northlight.example'],
    ]);
    expect(run('Call me on +91 98765 43210 after six.')).toEqual([['phone', '+91 98765 43210']]);
    // Not names or numbers: one capitalised word, a year, a short count.
    expect(run('I am Indian and in 2024 I sent 120 invoices.')).toEqual([]);
  });

  it('doesn’t count “a studio called X” as a workaround', () => {
    expect(findSignals('I run a studio called Northlight Design.')).toEqual([]);
    expect(findSignals('I called the clinic.')[0]?.kind).toBe('workaround');
  });

  it('groups evidence into observations that cite it', () => {
    const evidence = [
      { id: id(1), participant: 'P01', text: 'The booking page is so confusing.' },
      { id: id(2), participant: 'P02', text: 'I was frustrated that my booking was lost.' },
      { id: id(3), participant: 'P02', text: 'I wish the booking confirmation came by text.' },
    ];
    const out = extractObservationsV2.output.parse(
      extractObservations({ studyGoal: null, researchQuestions: [], existing: [], evidence }),
    );
    const pain = out.observations.find((o) => o.kind === 'pain_point')!;
    expect(pain.content).toBe('People run into trouble with “booking”.');
    expect(pain.evidence).toEqual(['E1', 'E2']);
    expect(pain.why).toContain('P01, P02');
    // Already there: not suggested again.
    const again = extractObservations({
      studyGoal: null,
      researchQuestions: [],
      existing: [pain.content],
      evidence,
    });
    expect(again.observations.some((o) => o.content === pain.content)).toBe(false);
  });

  it('never makes a person or company name the topic of an observation', () => {
    const out = extractObservations({
      studyGoal: null,
      researchQuestions: [],
      existing: [],
      evidence: [
        { id: id(1), participant: 'P01', text: 'I ended up calling Brightleaf about the invoice.' },
      ],
    });
    expect(out.observations[0]?.content).toBe('People work around “invoice” on their own.');
  });

  it('prefers the project’s own tags and skips tags already on the quote', () => {
    const out = suggestTagsV1.output.parse(
      suggestTags({
        studyGoal: null,
        existingTags: [
          { name: 'Booking', category: 'theme' },
          { name: 'pain point', category: 'pain_point' },
        ],
        evidence: [
          { id: id(1), text: 'The booking page is so confusing.', tags: [] },
          { id: id(2), text: 'I usually book by phone.', tags: ['Habit'] },
        ],
      }),
    );
    expect(out.tags.filter((t) => t.evidence === 'E1').map((t) => t.tag)).toEqual([
      'Booking',
      'pain point',
    ]);
    expect(out.tags.some((t) => t.evidence === 'E2' && t.tag === 'Habit')).toBe(false);
  });

  it('keeps one quote per moment, and explains it in plain words (E2E #3)', () => {
    const text =
      'P01: That was confusing. Nobody had updated the plan. So I spent my second week preparing for a project that did not exist anymore.';
    const out = analyzeSource({
      ...input,
      studyGoal: 'Understand the first weeks of remote onboarding',
      researchQuestions: [],
      segments: [{ id: id(1), speaker: 'P01', isResearcher: false, participant: 'P01', text }],
    });
    for (const a of out.quotes)
      for (const b of out.quotes)
        if (a !== b) expect(a.quote.includes(b.quote) || b.quote.includes(a.quote)).toBe(false);
    expect(out.quotes.some((q) => /Describes|“so i”/i.test(q.why))).toBe(false);
    // "week" alone is too common a word to call a link to the study.
    expect(out.quotes.some((q) => q.why.includes('Touches on your study (“week'))).toBe(false);
  });

  it('does not call "so I" a workaround, and gives one kind tag per quote (E2E #4)', () => {
    expect(findSignals('So I spent my second week preparing.').map((h) => h.kind)).not.toContain(
      'workaround',
    );
    const out = suggestTags({
      studyGoal: null,
      existingTags: [],
      evidence: [
        {
          id: id(1),
          text: 'When I found out, I felt a bit embarrassed, like I should have known.',
          tags: [],
        },
        { id: id(2), text: 'I had a spreadsheet of which requests I had sent.', tags: [] },
        {
          id: id(3),
          text: 'Nobody had updated the plan. I had a spreadsheet of which requests I had sent.',
          tags: [],
        },
      ],
    });
    expect(out.tags.filter((t) => t.evidence === 'E1')).toHaveLength(1);
    // E2's words are inside E3: only E3 gets the Workaround tag.
    expect(out.tags.filter((t) => t.tag === 'Workaround').map((t) => t.evidence)).toEqual(['E3']);
    expect(out.tags.every((t) => !t.why.startsWith('Describes'))).toBe(true);
  });

  it('groups observations by shared tags, then shared words, each in one theme', () => {
    const obs = (n: number, text: string, tags: string[], who: string, quote: string) => ({
      id: id(n),
      kind: 'pain_point',
      text,
      tags,
      participants: [who],
      evidence: [{ id: id(100 + n), text: quote }],
    });
    const themesInput = {
      studyGoal: 'Understand how patients book appointments',
      researchQuestions: [],
      existingThemes: [] as string[],
      themes: [] as SuggestThemesInput['themes'],
      observations: [
        obs(
          1,
          'People run into trouble with “confirmation”.',
          ['Trust', 'Pain point'],
          'P01',
          'I never know if it went through.',
        ),
        obs(
          2,
          'People call the clinic to check.',
          ['trust'],
          'P02',
          'I call the clinic to check again.',
        ),
        obs(
          3,
          'Reminders arrive late.',
          [],
          'P03',
          'The reminder email came after the appointment.',
        ),
        obs(4, 'Reminders go to spam.', [], 'P02', 'My reminder email went to spam.'),
        obs(
          5,
          'Parking is hard to find.',
          ['Pain point'],
          'P04',
          'Parking near Apollo is impossible.',
        ),
      ],
    };
    const out = suggestThemesV1.output.parse(suggestThemes(themesInput));
    expect(out.themes.map((t) => t.name)).toEqual(['Trust', 'Reminder']);
    expect(out.themes[0]!.observations).toEqual(['O1', 'O2']);
    expect(out.themes[0]!.why).toBe('2 observations from P01, P02 share the tag “Trust”.');
    expect(out.themes[1]!.observations).toEqual(['O3', 'O4']);
    // Kind tags ("Pain point") never become a theme; a lone observation stays unsorted.
    expect(out.themes.flatMap((t) => t.observations)).not.toContain('O5');
    // An existing theme isn't suggested again.
    const again = suggestThemes({ ...themesInput, existingThemes: ['trust'] });
    expect(again.themes.some((t) => t.name === 'Trust')).toBe(false);
  });

  it('sorts new observations into the themes a board already has, the rest into new themes', () => {
    const obs = (n: number, text: string, tags: string[], quote: string) => ({
      id: id(n),
      kind: 'pain_point',
      text,
      tags,
      participants: [`P0${n}`],
      evidence: [{ id: id(100 + n), text: quote }],
    });
    const out = suggestThemesV1.output.parse(
      suggestThemes({
        studyGoal: null,
        researchQuestions: [],
        existingThemes: ['Late payments', 'Invoice tools'],
        themes: [
          {
            id: id(50),
            name: 'Late payments',
            observations: [
              { text: 'Clients pay 60 days late.', tags: ['Cash flow', 'Pain point'] },
              { text: 'Chasing payment takes hours.', tags: ['Cash flow'] },
            ],
          },
          { id: id(51), name: 'Invoice tools', observations: [{ text: 'Uses Excel.', tags: [] }] },
        ],
        observations: [
          obs(1, 'Rent is due before clients pay.', ['Cash flow'], 'My rent is due first.'),
          obs(2, 'Wants better invoice tools.', [], 'The invoice tools I tried are clunky.'),
          obs(3, 'Taxes are confusing.', ['Taxes'], 'GST confuses me.'),
          obs(4, 'Forgets quarterly taxes.', ['Taxes'], 'I forgot the tax deadline.'),
          obs(5, 'Likes the colour of the app.', [], 'Nice colours.'),
        ],
      }),
    );
    expect(out.additions).toEqual([
      {
        observation: 'O1',
        theme: 'T1',
        why: 'Shares the tag “Cash flow” with 2 observations in this theme.',
      },
      {
        observation: 'O2',
        theme: 'T2',
        why: 'Mentions “invoice tool”, which the theme is named after.',
      },
    ]);
    expect(out.themes.map((t) => [t.name, t.observations])).toEqual([['Taxes', ['O3', 'O4']]]);
    // An observation that fits nowhere stays unsorted.
    expect(JSON.stringify(out)).not.toContain('O5');
  });

  it('finds topics that come up across interviews, with push-back, skipping known topics', () => {
    const q = (n: number, source: number, who: string, text: string, tags: string[] = []) => ({
      id: id(n),
      sourceId: id(900 + source),
      participant: who,
      text,
      tags,
    });
    const input = {
      studyGoal: null,
      researchQuestions: [],
      existingTopics: ['Reminder'],
      evidence: [
        q(1, 1, 'P01', 'Chasing every invoice is so frustrating.', ['Cash flow']),
        q(2, 2, 'P02', 'I hate sending the invoice twice.', ['Cash flow']),
        q(3, 3, 'P03', 'My invoice tool works well, it is easy.'),
        q(4, 1, 'P01', 'The reminder email came late.'),
        q(5, 2, 'P02', 'The reminder went to spam.'),
        q(6, 1, 'P01', 'Parking near the office is impossible.'),
      ],
    };
    const out = detectPatternsV1.output.parse(detectPatterns(input));
    expect(out.patterns.map((p) => p.topic)).toEqual(['Cash flow']);
    const [cash] = out.patterns;
    expect(cash!.supports).toEqual(['E1', 'E2']);
    expect(cash!.why).toBe('2 quotes from P01, P02 across 2 interviews are tagged “Cash flow”.');
    // "invoice" is mostly the same quotes as "Cash flow", so it is not a second card;
    // "reminder" already has a theme; "parking" comes up in one interview only.
    const again = detectPatterns({ ...input, existingTopics: ['Reminder', 'Cash flow'] });
    expect(again.patterns.map((p) => p.topic)).toEqual(['invoice']);
    // The quote that says it works well pushes back.
    expect(again.patterns[0]!.contradicts).toEqual(['E3']);
  });

  it('drafts an insight per theme with N of M, confidence and push-back', () => {
    const evidence = [
      { id: id(1), participant: 'P01', text: 'Sending invoices is so frustrating every month.' },
      {
        id: id(2),
        participant: 'P02',
        text: 'I always forget to send the invoice, it is a problem.',
      },
      { id: id(3), participant: 'P03', text: 'The invoice step is confusing and slow.' },
      { id: id(4), participant: 'P04', text: 'Honestly my invoice app works well, it is easy.' },
    ];
    const out = draftInsightsV1.output.parse(
      draftInsights({
        studyGoal: null,
        totalParticipants: 4,
        existing: [],
        evidence,
        themes: [
          {
            id: id(10),
            name: 'Invoice',
            observations: ['People run into trouble with “invoice”.'],
            evidenceIds: [id(1), id(2), id(3)],
          },
        ],
      }),
    );
    const [d] = out.insights;
    expect(d!.statement).toBe('Most participants (3 of 4) run into trouble with “invoice”.');
    expect(d!.themes).toEqual(['T1']);
    expect(d!.supports).toEqual(['E1', 'E2', 'E3']);
    expect(d!.contradicts).toEqual(['E4']);
    // 3 of 4 people with 3 quotes is medium; a quote pushes back, so it drops to low.
    expect(d!.confidence).toBe('low');
    expect(d!.confidenceBasis).toBe(
      '3 of 4 participants, 3 supporting quotes, 1 quote pushes back (P04).',
    );
  });

  it('costs nothing and refuses tasks it does not know', async () => {
    const provider = new RulesProvider();
    const result = await provider.runTask(analyzeSourceV1, input);
    expect(result.usage.costUsd).toBe(0);
    expect(result.model).toBe('basic-1');
    await expect(
      provider.runTask({ ...analyzeSourceV1, id: 'draft-insight' } as never, input),
    ).rejects.toThrow(/can't do/);
  });
});

describe('findGaps', () => {
  const src = id(90);
  const ev = (n: number, participant: string, text: string) => ({
    id: id(n),
    sourceId: src,
    participant,
    text,
  });
  const evidence = [
    ev(1, 'P01', 'The booking page is so confusing.'),
    ev(2, 'P02', 'Booking was easy and works well for me.'),
    ev(3, 'P03', 'I struggled with the booking calendar.'),
    ev(4, 'P01', 'Cancelling took forever on the phone.'),
  ];

  it('flags questions little evidence touches, and themes whose quotes disagree', () => {
    const input = {
      researchQuestions: [
        'How do patients book appointments?',
        'Why do patients cancel or reschedule?',
        'What do patients think about payment?',
      ],
      totalParticipants: 3,
      themes: [{ id: id(50), name: 'Booking', evidenceIds: [id(1), id(2), id(3)] }],
      existingTopics: [],
      evidence,
    };
    const out = findGapsV1.output.parse(findGaps(input));
    expect(out.gaps.map((g) => g.topic)).toEqual([
      'Why do patients cancel or reschedule',
      'What do patients think about payment',
    ]);
    expect(out.gaps[1]!.why).toContain('No accepted quote touches this question yet');
    expect(out.gaps[1]!.supports).toEqual([]);
    expect(out.contradictions).toEqual([
      expect.objectContaining({
        theme: 'T1',
        supports: ['E1', 'E3'],
        contradicts: ['E2'],
        why: '2 quotes show trouble with “Booking”, 1 quote says it works well.',
      }),
    ]);
  });

  it('flags a theme resting on one person, and skips existing topics', () => {
    const out = findGaps({
      researchQuestions: ['What do patients think about payment?'],
      totalParticipants: 3,
      themes: [{ id: id(51), name: 'Cancelling', evidenceIds: [id(4)] }],
      existingTopics: ['what do patients think about payment'],
      evidence,
    });
    expect(out.gaps).toEqual([
      expect.objectContaining({ topic: 'Cancelling', theme: 'T1', supports: ['E4'] }),
    ]);
    expect(out.gaps[0]!.why).toContain('rests on 1 of 3 participants (P01)');
  });
});

describe('suggestOpportunities (Phase 6a)', () => {
  const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

  it('turns each problem into one How might we, citing the insights it comes from', () => {
    const out = suggestOpportunities({
      existing: [],
      insights: [
        {
          id: id(1),
          statement: 'The participant runs into trouble with “invoice”.',
          themes: ['Invoice'],
        },
        {
          id: id(2),
          statement: 'Most participants (3 of 4) run into trouble with “invoice”.',
          themes: ['Invoice'],
        },
        {
          id: id(3),
          statement: 'Some participants (2 of 4) want a better way to handle “reminders”.',
          themes: ['Reminders'],
        },
      ],
    });
    expect(out.opportunities).toEqual([
      {
        statement: 'How might we make “invoice” less of a struggle for people?',
        insights: ['I1', 'I2'],
        why: 'From 2 insights about “invoice” that describe a pain point.',
      },
      {
        statement: 'How might we give people a better way to handle “reminders”?',
        insights: ['I3'],
        why: 'From the insight “Some participants (2 of 4) want a better way to handle “reminders”.”, which describes a need.',
      },
    ]);
  });

  it('skips ones that already exist and insights with no topic', () => {
    const out = suggestOpportunities({
      existing: ['How might we make “invoice” less of a struggle for people?'],
      insights: [
        { id: id(1), statement: 'The participant runs into trouble with “invoice”.', themes: [] },
        { id: id(2), statement: 'It is.', themes: [] },
      ],
    });
    expect(out.opportunities).toEqual([]);
  });
});

describe('draftPersona (Phase 6b)', () => {
  const input: DraftPersonaInput = {
    participants: [
      { label: 'P01', attributes: { Role: 'Freelancer', City: 'Pune' } },
      { label: 'P02', attributes: { Role: 'Freelancer' } },
      { label: 'P03', attributes: { Role: 'Agency owner' } },
    ],
    insights: [
      {
        id: id(1),
        statement: 'Most participants (2 of 3) run into trouble with “invoice”.',
        themes: ['Invoice'],
        evidenceIds: [id(11), id(12)],
      },
      {
        id: id(2),
        statement: 'One participant (1 of 3) has a routine around “phone”.',
        themes: [],
        evidenceIds: [id(13)],
      },
      {
        id: id(3),
        statement: 'Reports are shared weekly with the team',
        themes: [],
        evidenceIds: [],
      },
    ],
    evidence: [
      {
        id: id(11),
        participant: 'P01',
        text: 'The invoice reminder never arrived and that is so frustrating.',
      },
      { id: id(12), participant: 'P02', text: 'I always forget to send the invoice.' },
      { id: id(13), participant: 'P01', text: 'I usually send the invoice from my phone.' },
    ],
  };

  it('puts each insight in its section, citing it and its quotes', () => {
    const out = draftPersona(input);
    expect(draftPersonaV1.output.safeParse(out).success).toBe(true);
    expect(out.painPoints).toEqual([
      { text: 'Gets frustrated by “invoice”.', insights: ['I1'], quotes: ['E1', 'E2'] },
    ]);
    expect(out.goals).toEqual([
      { text: 'Wants “invoice” to go smoothly.', insights: ['I1'], quotes: [] },
    ]);
    expect(out.behaviours.map((l) => l.text)).toEqual([
      'Has a routine around “phone”.',
      'Reports are shared weekly with the team.',
    ]);
    expect(out.needs).toEqual([]);
  });

  it('names it by the shared role and says who it rests on', () => {
    const out = draftPersona(input);
    expect(out.name).toBe('The freelancer');
    expect(out.basedOn).toBe('P01, P02, P03 · Role: Freelancer (2 of 3)');
    expect(out.summary).toContain('3 accepted insights and 3 participants');
  });

  it('picks up to three quotes, different people first', () => {
    const out = draftPersona(input);
    expect(out.quotes.map((q) => q.quote)).toEqual(['E1', 'E2', 'E3']);
    const cited = draftPersonaV1.citedEvidenceIds(out, input);
    expect(new Set(cited)).toEqual(new Set([id(11), id(12), id(13)]));
  });

  it('falls back to the main topic for a name', () => {
    const out = draftPersona({ ...input, participants: [] });
    expect(out.name).toBe('The invoice user');
    expect(out.basedOn).toBe('No participants linked yet');
  });
});

describe('draftArtifact (Phase 6c)', () => {
  const base: DraftArtifactInput = {
    type: 'journey_map',
    projectName: 'Invoicing',
    studyGoals: ['learn how freelancers send invoices'],
    methods: ['interviews'],
    sources: 2,
    participants: 2,
    insights: [
      {
        id: id(1),
        statement: 'Most participants (2 of 2) run into trouble with “invoice”.',
        themes: ['Invoice'],
        evidenceIds: [id(11), id(12)],
      },
      {
        id: id(2),
        statement: 'One participant (1 of 2) has a routine around “phone”.',
        themes: [],
        evidenceIds: [id(13)],
      },
    ],
    opportunities: [
      {
        id: id(21),
        title: 'How might we make “invoice” less of a struggle?',
        priority: null,
        insightIds: [id(1)],
      },
      {
        id: id(22),
        title: 'How might we fit “phone” into routines?',
        priority: 'now',
        insightIds: [id(2)],
      },
    ],
    evidence: [
      {
        id: id(11),
        participant: 'P01',
        text: 'The invoice reminder never arrived and that is so frustrating.',
      },
      { id: id(12), participant: 'P02', text: 'I always forget to send the invoice.' },
      { id: id(13), participant: 'P01', text: 'I usually send the invoice from my phone.' },
    ],
  };

  it('maps a journey: lanes by kind, stages by words, opportunities in the stage of their insight', () => {
    const out = draftArtifact(base);
    expect(draftArtifactV1.output.safeParse(out).success).toBe(true);
    expect(out.stages).toEqual(['Before', 'During', 'After']);
    const pain = out.lines.find((l) => l.section === 'painPoints')!;
    expect(pain).toMatchObject({
      text: 'Gets frustrated by “invoice”.',
      insights: ['I1'],
      stage: 3,
    });
    const doing = out.lines.find((l) => l.section === 'doing' && l.insights.includes('I2'))!;
    expect(doing).toMatchObject({ text: 'Has a routine around “phone”.', stage: 2 });
    const opps = out.lines.filter((l) => l.section === 'opportunities');
    expect(opps.map((l) => [l.opportunities[0], l.stage])).toEqual([
      ['O2', 2],
      ['O1', 3],
    ]);
  });

  it('fills the doing and thinking lanes from the quotes behind a pain point', () => {
    const out = draftArtifact({
      ...base,
      insights: [base.insights[0]!],
      opportunities: [],
      evidence: [
        { id: id(11), participant: 'P01', text: 'I usually check the dashboard every morning.' },
        { id: id(12), participant: 'P02', text: 'Honestly I feel anxious about getting paid.' },
      ],
    });
    expect(draftArtifactV1.output.safeParse(out).success).toBe(true);
    const lanes = out.lines.map((l) => [l.section, l.text, l.insights, l.quotes]);
    expect(lanes).toEqual([
      ['painPoints', 'Gets frustrated by “invoice”.', ['I1'], ['E1']],
      ['doing', 'Has a routine around “invoice”.', ['I1'], ['E1']],
      ['thinking', 'Feels strongly about “invoice”.', ['I1'], ['E2']],
    ]);
  });

  it('writes a report with context lines that cite nothing, findings, recommendations and quotes', () => {
    const out = draftArtifact({ ...base, type: 'report' });
    expect(out.name).toBe('Invoicing: research report');
    const sections = out.lines.map((l) => l.section);
    expect(sections).toEqual([
      'background',
      'method',
      'findings',
      'findings',
      'recommendations',
      'recommendations',
      'quotes',
      'quotes',
      'quotes',
    ]);
    expect(out.lines[1]!.text).toBe('We drew on 2 sources and 2 participants, using interviews.');
    expect(out.lines[2]).toMatchObject({ insights: ['I1'], quotes: ['E1', 'E2'] });
    expect(new Set(draftArtifactV1.citedEvidenceIds(out, base))).toEqual(
      new Set([id(11), id(12), id(13)]),
    );
  });

  it('groups an opportunity map by priority and theme, and keeps a summary short', () => {
    const map = draftArtifact({ ...base, type: 'opportunity_map' });
    expect(map.lines.map((l) => [l.section, l.opportunities[0], l.insights])).toEqual([
      ['now', 'O2', ['I2']],
      ['unprioritised', 'O1', ['I1']],
    ]);
    expect(map.summary).toBe('2 opportunities: 1 now, 0 next, 0 later, 1 not prioritised yet.');
    // Themes across: O1 sits under its insight's theme; O2's insight has none.
    expect(map.stages).toEqual(['Invoice']);
    expect(map.lines.map((l) => [l.opportunities[0], l.stage])).toEqual([
      ['O2', null],
      ['O1', 1],
    ]);
    const summary = draftArtifact({ ...base, type: 'summary' });
    expect(summary.lines.filter((l) => l.section === 'quotes')).toHaveLength(3);
  });
});
