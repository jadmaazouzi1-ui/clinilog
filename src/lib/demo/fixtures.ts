// Sample mode data. Everything here is invented for a fictional student,
// "Sample Student". No real people, no real private organizations and
// nothing from any real account. Organizations are generic on purpose.
//
// Dates are stored as day offsets from "today" so the sample always looks
// current: the latest entry is a few days old, the history spans about 18
// months, and the AMCAS countdown is within the next year.
//
// Totals (keep the comment in step with the rows; a unit test checks it):
//   Clinical work  184 hrs, 7 entries   (benchmark 100: met)
//   Shadowing       32 hrs, 5 entries   (benchmark 40: short, shows a gap)
//   Research       120 hrs, 4 entries   (benchmark 20: met)
//   Volunteering    67 hrs, 6 entries   (benchmark 40: met)
//   Other           28 hrs, 3 entries
//   Total          431 hrs, 25 entries

import type { Experience, ExperienceType } from "../types";
import { defaultAmcasTarget } from "../appTypes";

export const DEMO_STUDENT = {
  name: "Sample Student",
  /** Shown instead of an email in the sample header. */
  label: "Sample Student",
} as const;

export const DEMO_TOTALS = { hours: 431, entries: 25 } as const;

interface Row {
  title: string;
  organization: string;
  type: ExperienceType;
  /** Days before today. */
  startAgo: number;
  /** Days before today, or null for ongoing. */
  endAgo: number | null;
  hours: number;
  /** Days before today the entry was logged. */
  loggedAgo: number;
  description?: string;
  reflection?: string;
}

const ROWS: Row[] = [
  // Clinical work: 184
  {
    title: "Emergency department scribe",
    organization: "University Hospital Emergency Department",
    type: "clinical_work",
    startAgo: 520,
    endAgo: 300,
    hours: 64,
    loggedAgo: 298,
    description:
      "Documented histories and exams in real time for attending physicians during evening shifts. Learned how the team prioritizes when the waiting room is full.",
    reflection: "Watching how physicians explain uncertainty to families changed how I think about communication.",
  },
  {
    title: "Medical assistant, weekend clinic",
    organization: "Community Free Clinic",
    type: "clinical_work",
    startAgo: 400,
    endAgo: null,
    hours: 48,
    loggedAgo: 12,
    description: "Take vital signs, room patients and update intake forms for a volunteer-run clinic that serves uninsured adults.",
  },
  { title: "Nursing assistant shifts", organization: "Riverside Senior Care Center", type: "clinical_work", startAgo: 280, endAgo: 200, hours: 36, loggedAgo: 198 },
  { title: "Patient intake assistant", organization: "Community Free Clinic", type: "clinical_work", startAgo: 190, endAgo: 150, hours: 12, loggedAgo: 149 },
  { title: "Vaccine clinic screener", organization: "County Health Department Vaccine Clinic", type: "clinical_work", startAgo: 160, endAgo: 158, hours: 6, loggedAgo: 157 },
  {
    title: "EMT ride-along shifts",
    organization: "City Fire and Rescue",
    type: "clinical_work",
    startAgo: 120,
    endAgo: 90,
    hours: 10,
    loggedAgo: 88,
    description: "Rode along on three twelve-hour shifts and helped with equipment checks and patient transfers.",
  },
  { title: "Hospice companion visits", organization: "Valley Hospice House", type: "clinical_work", startAgo: 80, endAgo: null, hours: 8, loggedAgo: 5 },

  // Shadowing: 32
  { title: "Shadowing a family physician", organization: "Family Medicine Group Practice", type: "shadowing", startAgo: 450, endAgo: 447, hours: 8, loggedAgo: 446 },
  {
    title: "Shadowing in general surgery",
    organization: "University Hospital Department of Surgery",
    type: "shadowing",
    startAgo: 330,
    endAgo: 328,
    hours: 10,
    loggedAgo: 327,
    description: "Observed two days of operations and the pre-operative clinic. Saw how consent conversations are handled.",
  },
  { title: "Shadowing a pediatrician", organization: "Neighborhood Children's Clinic", type: "shadowing", startAgo: 210, endAgo: 210, hours: 6, loggedAgo: 209 },
  { title: "Shadowing in the emergency department", organization: "University Hospital Emergency Department", type: "shadowing", startAgo: 100, endAgo: 100, hours: 5, loggedAgo: 99 },
  { title: "Virtual shadowing series", organization: "Online Shadowing Program", type: "shadowing", startAgo: 60, endAgo: 55, hours: 3, loggedAgo: 54 },

  // Research: 120
  {
    title: "Undergraduate research assistant",
    organization: "Biology Research Lab",
    type: "research",
    startAgo: 540,
    endAgo: 240,
    hours: 96,
    loggedAgo: 239,
    description: "Ran cell culture experiments, kept the lab notebook and presented results at weekly lab meetings.",
    reflection: "Most experiments failed the first time. I learned to plan for that and keep careful notes.",
  },
  { title: "Poster at the undergraduate research symposium", organization: "University Undergraduate Research Symposium", type: "research", startAgo: 250, endAgo: 250, hours: 4, loggedAgo: 249 },
  { title: "Data entry for a community health survey", organization: "School of Public Health Survey Project", type: "research", startAgo: 140, endAgo: 100, hours: 14, loggedAgo: 99 },
  { title: "Literature review assistant", organization: "Neuroscience Research Lab", type: "research", startAgo: 50, endAgo: null, hours: 6, loggedAgo: 10 },

  // Volunteering: 67
  {
    title: "Food pantry volunteer",
    organization: "Neighborhood Food Pantry",
    type: "volunteer",
    startAgo: 500,
    endAgo: null,
    hours: 22,
    loggedAgo: 19,
    description: "Sort donations and help families choose groceries on Saturday mornings.",
  },
  { title: "Tutoring middle school science", organization: "After-School Tutoring Program", type: "volunteer", startAgo: 420, endAgo: 300, hours: 18, loggedAgo: 299 },
  { title: "Blood drive organizer", organization: "Campus Blood Drive", type: "volunteer", startAgo: 270, endAgo: 268, hours: 6, loggedAgo: 267 },
  { title: "Hospital welcome desk", organization: "University Hospital Volunteer Services", type: "volunteer", startAgo: 230, endAgo: 170, hours: 12, loggedAgo: 169 },
  { title: "Health fair volunteer", organization: "Community Health Fair", type: "volunteer", startAgo: 40, endAgo: 40, hours: 4, loggedAgo: 39 },
  { title: "Peer support line volunteer", organization: "Campus Peer Support Line", type: "volunteer", startAgo: 25, endAgo: null, hours: 5, loggedAgo: 3 },

  // Other: 28
  { title: "Teaching assistant, general chemistry", organization: "University Chemistry Department", type: "other", startAgo: 360, endAgo: 240, hours: 14, loggedAgo: 238 },
  { title: "Spanish for health care course", organization: "Community College Continuing Education", type: "other", startAgo: 200, endAgo: 150, hours: 8, loggedAgo: 149 },
  { title: "Pre-health club treasurer", organization: "Pre-Health Student Association", type: "other", startAgo: 300, endAgo: null, hours: 6, loggedAgo: 30 },
];

const DAY = 86_400_000;

function isoDay(now: Date, daysAgo: number): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - daysAgo * DAY);
  return d.toISOString().slice(0, 10);
}

function isoTime(now: Date, daysAgo: number): string {
  return new Date(now.getTime() - daysAgo * DAY).toISOString();
}

/** The 25 sample entries, newest start date first like the real Overview. */
export function buildDemoExperiences(now: Date = new Date()): Experience[] {
  return ROWS.map((r, i) => ({
    id: `sample-${String(i + 1).padStart(2, "0")}`,
    user_id: "sample-student",
    title: r.title,
    organization: r.organization,
    type: r.type,
    start_date: isoDay(now, r.startAgo),
    end_date: r.endAgo === null ? null : isoDay(now, r.endAgo),
    hours: r.hours,
    description: r.description ?? "",
    reflection: r.reflection ?? null,
    created_at: isoTime(now, r.loggedAgo),
    updated_at: isoTime(now, r.loggedAgo),
  })).sort((a, b) => b.start_date.localeCompare(a.start_date));
}

export interface DemoProfile {
  graduationYear: number;
  amcasTarget: string;
  archetypeId: string;
}

export function buildDemoProfile(now: Date = new Date()): DemoProfile {
  const amcasTarget = defaultAmcasTarget(now);
  return { graduationYear: Number(amcasTarget.slice(0, 4)) + 1, amcasTarget, archetypeId: "clinical_immersive" };
}

/** Sample application list for the Schools section, by school name. */
export const DEMO_SCHOOL_PICKS = { applying: 4, target: 3 } as const;

/**
 * Pre-written AI examples. Shown only with an "Example output" label. No
 * model is called in sample mode.
 */
export const DEMO_AI = {
  narrative: {
    title: "Personal statement outline",
    intro: "A possible through line, built from the sample entries:",
    paragraphs: [
      "Open with a weekend at the free clinic: taking vital signs for a patient who had waited months for care, and realizing how much of medicine happens before the doctor walks in.",
      "Connect the scribe shifts to that moment. Writing down how physicians explained uncertainty taught you that listening and documenting are clinical skills, not paperwork.",
      "Use the research lab for persistence: experiments that failed, a notebook that let you find out why, and a poster that came from the third attempt.",
      "Close with what you want to keep doing: care that starts with access, and the habit of checking your own work.",
    ],
  },
  archetype: {
    id: "clinical_immersive",
    why: "Most of the sample hours are hands-on clinical work: scribing, a weekend clinic and nursing assistant shifts. The research and volunteering add range, but patient contact is the center of this log.",
    strengths: ["Sustained clinical roles over more than a year", "Work with uninsured patients", "Research with a presented result"],
    toAdd: ["More shadowing, especially in primary care", "A longer reflection on one patient interaction, with no identifying details"],
  },
  advisor: {
    question: "Am I ready to apply this cycle?",
    reply:
      "Your clinical, research and volunteering hours are above the common benchmarks many applicants use. Shadowing is at 32 hours, a little under the 40 many aim for, so a few more days with a primary care physician would round it out. Several entries have no description yet; writing them now, while you remember the details, will make the Work and Activities section much easier. Benchmarks are common ones, not requirements, and your advisor knows your school's process best.",
  },
} as const;
