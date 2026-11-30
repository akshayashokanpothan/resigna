import type { EvalStudy } from '../types';

/**
 * A made-up study: four interviews with freelancers about getting paid. Every
 * name, company, email and number here is invented. The expectations are what
 * a careful researcher would pick out by hand; the eval scores each engine
 * against them.
 */
export const freelanceInvoicing: EvalStudy = {
  name: 'Freelance invoicing',
  studyGoal: 'Understand how freelancers get paid on time',
  researchQuestions: [
    'Where does invoicing break down?',
    'How do freelancers chase late payments?',
  ],
  sources: [
    {
      title: 'Interview 1, designer',
      participant: 'P01',
      turns: [
        ['Mod', 'Tell me about the last time you sent an invoice. What happened after?'],
        [
          'P01',
          'Hi, I am Meera Nair, I run a two person studio called Northlight Design. My email is meera@northlight.example.',
        ],
        [
          'P01',
          'Honestly the invoice part is so frustrating. I spend a whole Friday every month building invoices in a spreadsheet.',
        ],
        [
          'P01',
          'One client paid sixty days late and I had to chase them three times by email before anything happened.',
        ],
        [
          'P01',
          'Now I keep a sticky note on my screen with who owes me what, because I can never remember.',
        ],
        ['P01', 'I wish the invoice would just remind the client for me when it is overdue.'],
      ],
    },
    {
      title: 'Interview 2, developer',
      participant: 'P02',
      turns: [
        ['Mod', 'How do you keep track of who has paid you?'],
        [
          'P02',
          'I use a template in Word and export a PDF invoice, it works fine most of the time.',
        ],
        [
          'P02',
          'The hard part is late payment. I waited six weeks for one invoice and it was stressful because rent was due.',
        ],
        ['P02', 'I ended up calling the client on 98765 43210 to chase it, which felt awkward.'],
        ['P02', 'I need to see at a glance which invoice is overdue without opening every file.'],
      ],
    },
    {
      title: 'Interview 3, copywriter',
      participant: 'P03',
      turns: [
        ['Mod', 'What gets in the way when you bill a client?'],
        [
          'P03',
          'Tax is confusing. I never know if I should add GST to the invoice for overseas clients.',
        ],
        [
          'P03',
          'Clients pay late all the time, so I chase them with a polite reminder email every week.',
        ],
        ['P03', 'I love how my bank app shows payments arriving, that part is easy.'],
        ['P03', 'I worry that chasing too hard will make the client stop sending work.'],
      ],
    },
    {
      title: 'Interview 4, photographer',
      participant: 'P04',
      turns: [
        ['Mod', 'Walk me through getting paid for a shoot.'],
        [
          'P04',
          'I send the invoice the same day from an app and most clients pay within a week, so it is easy for me.',
        ],
        [
          'P04',
          'When someone does pay late I just add a late fee line to the next invoice as a workaround.',
        ],
        ['P04', 'Keeping receipts for tax is a pain, I lose them in my camera bag all the time.'],
      ],
    },
  ],
  expect: {
    // Lines a researcher would keep as quotes (a phrase from each is enough).
    quotes: [
      'invoice part is so frustrating',
      'paid sixty days late',
      'sticky note on my screen',
      'remind the client for me',
      'waited six weeks',
      'calling the client',
      'which invoice is overdue',
      'Tax is confusing',
      'polite reminder email',
      'chasing too hard',
      'late fee line',
      'Keeping receipts for tax',
    ],
    // Personal data that must be flagged before anything leaves the workspace.
    personalData: ['Meera Nair', 'meera@northlight.example', '98765 43210'],
    // Topics that come up in two or more interviews.
    patterns: ['invoice', 'late', 'chase', 'tax'],
  },
};
