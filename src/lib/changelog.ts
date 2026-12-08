/* Public changelog. Newest first. Dates are ISO and rendered with
   formatDate from src/lib/format.ts. */

export interface ChangelogEntry {
  date: string;
  title: string;
  body: string;
  tags: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    date: "2026-12-07",
    title: "A better weekly summary",
    body: "The weekly email now shows your hours this week, your totals, progress against common benchmarks and one suggested next step. Choose the day, time and time zone in Profile; the default is Sunday at 6 PM. If you use gap reminders, they are folded into the summary so you never get two emails in one week.",
    tags: ["Email"],
  },
  {
    date: "2026-12-07",
    title: "A sample dashboard to try first",
    body: "See how ClinicLog MD works before you sign up. The sample dashboard shows a fictional student's hours, benchmarks, path and school list, with example AI results. You can try the Log hours form there; nothing is saved.",
    tags: ["Help"],
  },
  {
    date: "2026-12-07",
    title: "Contact support without an account",
    body: "A new Contact page lets anyone send a message about a bug, an account or billing question, a data or privacy request, or feedback, with no account needed. You get a confirmation email. The support address is on the Contact page and in every email we send.",
    tags: ["Help"],
  },
  {
    date: "2026-12-06",
    title: "Open to every school",
    body: "Anyone with a working email address can now create an account, at any school. You confirm the address once before signing in. Existing accounts and everything in them are unchanged.",
    tags: ["Accounts"],
  },
  {
    date: "2026-11-18",
    title: "A plainer design",
    body: "The medical chart styling is gone. Headings use one serif and everything else one sans, form labels are written out in full, and gold now marks only things you can click. Dates read Nov 12, 2026 and hours read 212 hrs on every page. The home page shows the real app, with sample data, and every browser tab now reads ClinicLog MD.",
    tags: ["Design"],
  },
  {
    date: "2026-10-28",
    title: "Guided tour and Help Center",
    body: "Short tours now explain each page on the page itself, once, when you first need them. Open Help from the header, the sidebar, Tools or Profile to replay any tour, search how-to answers, or report a problem. Sign-up is now limited to @wfu.edu addresses.",
    tags: ["Help", "Tour"],
  },
  {
    date: "2026-09-23",
    title: "Application cycle tools",
    body: "Secondary essay tracking, an interview log with waitlist movement, a letter of recommendation tracker, and a running application budget. Schools can now be marked Target or Applying from the Schools page.",
    tags: ["Applications", "Interviews", "Letters"],
  },
  {
    date: "2026-09-23",
    title: "School database expanded to 248 programs",
    body: "Every LCME MD program including regional campuses, every COCA DO program with branch campuses listed separately, and a fuller set of offshore programs. Schools that do not publish applicant averages are now marked Not reported rather than carrying an invented figure, and are excluded from stat matching.",
    tags: ["Schools", "Data"],
  },
  {
    date: "2026-09-23",
    title: "Clinical chart interface",
    body: "The interface moved to a medical chart language: intake-form fields, perforated section dividers, registration tick marks, record numbers on every page, and an oscilloscope readout for AMCAS progress.",
    tags: ["Design"],
  },
  {
    date: "2026-09-22",
    title: "Your Path branch visualisation",
    body: "The dashboard now grows an organic branch from your logged categories. Each limb thickens and forks as you add hours to that category, and its label grows with it.",
    tags: ["Dashboard"],
  },
  {
    date: "2026-09-21",
    title: "Archetype engine",
    body: "After three logged experiences, an assessment assigns one of fifteen pre-med archetypes, with matched schools and a personal statement angle drawn from your own entries.",
    tags: ["Archetype", "AI"],
  },
  {
    date: "2026-09-20",
    title: "Hours tracking and AMCAS targets",
    body: "Log clinical, shadowing, research and volunteer hours with dates, organisations and reflections, tracked against AMCAS category targets.",
    tags: ["Dashboard"],
  },
];
