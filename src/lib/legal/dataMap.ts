// The maintained map from every database table and column to the Privacy
// Policy category that covers it. The Privacy Policy renders its "Data we
// store, table by table" section from this file, and `npm run legal-check`
// fails the build when a table or column in supabase/schema.columns.json or
// in a migration is missing here. So a new column cannot ship until someone
// decides which policy category covers it.
//
// No imports: scripts/legal-check.ts loads this file directly with Node.

export type PolicyCategory =
  | "account"
  | "profile"
  | "experiences"
  | "trackers"
  | "ai"
  | "usage"
  | "billing"
  | "support"
  | "email"
  | "security"
  | "stories"
  | "operations";

/** The categories the policy names, in the order it lists them. */
export const POLICY_CATEGORIES: Record<PolicyCategory, { label: string; summary: string }> = {
  account: { label: "Account", summary: "Email address, password hash and name, held by our sign-in provider." },
  profile: { label: "Profile", summary: "School, graduation year, specialty, AMCAS target, committee letter, theme and settings." },
  experiences: { label: "Experiences", summary: "Each entry's title, organization, category, dates, hours, description and reflection." },
  trackers: { label: "Application tracking", summary: "School list, secondaries, interviews, letters, fees, waivers, gap year, post-bacc and breaks." },
  ai: { label: "AI results and usage", summary: "Your saved archetype result and counts of AI use. Chats are not saved." },
  usage: { label: "Usage data", summary: "Page views, tour progress and dismissed checks." },
  billing: { label: "Billing data", summary: "Stripe customer and subscription ids, plan, status, period dates and the Terms version accepted at checkout." },
  support: { label: "Support messages and feedback", summary: "What you send through Contact or Help, with your email and the page." },
  email: { label: "Email records and settings", summary: "Which emails were sent, delivery status and your email settings." },
  security: { label: "Security and abuse protection", summary: "Rate limit counters by account, IP address or email." },
  stories: { label: "Stories", summary: "First-generation stories you submit, with your publishing consent." },
  operations: { label: "Service operations", summary: "Records with no personal content that keep the service running." },
};

export type Retention =
  | "until_deleted" // until the person deletes it or the account
  | "anonymous" // holds no personal data
  | "support_2y" // signed-out support messages: 2 years
  | "one_year" // deleted after 1 year by the daily retention job
  | "short"; // rolling counters that reset themselves

export const RETENTION_LABEL: Record<Retention, string> = {
  until_deleted: "Until you delete it or your account",
  anonymous: "No personal data; kept while needed",
  support_2y: "Deleted with your account; if sent while signed out, deleted after 2 years",
  one_year: "Deleted after 1 year",
  short: "A counter that resets itself; deleted with your account where it is tied to it",
};

export type TableEntry = {
  table: string;
  category: PolicyCategory;
  purpose: string;
  /** Companies other than our database host that receive any of it. */
  recipients: string[];
  retention: Retention;
  columns: string[];
};

export const DATA_MAP: TableEntry[] = [
  {
    table: "profiles",
    category: "profile",
    purpose: "Your profile, settings and which Terms version you accepted",
    recipients: ["Google (Gemini) when you use an AI feature: graduation year and specialty only"],
    retention: "until_deleted",
    columns: [
      "id", "full_name", "undergraduate_school", "graduation_year", "intended_specialty", "onboarding_complete",
      "archetype_id", "archetype_data", "archetype_generated_at", "created_at", "updated_at",
      "committee_letter_required", "committee_letter_status", "committee_letter_notes", "referral_code",
      "amcas_target_date", "theme", "last_recap_month", "digest_opt_out", "legal_version", "legal_accepted_at",
    ],
  },
  {
    table: "experiences",
    category: "experiences",
    purpose: "Your logged hours and entries",
    recipients: ["Google (Gemini) when you use an AI feature, as the AI section describes"],
    retention: "until_deleted",
    columns: ["id", "user_id", "title", "organization", "type", "start_date", "end_date", "hours", "description", "reflection", "created_at", "updated_at"],
  },
  {
    table: "school_applications",
    category: "trackers",
    purpose: "Your school list and secondary essays",
    recipients: [],
    retention: "until_deleted",
    columns: [
      "id", "user_id", "school_name", "school_id", "status", "secondary_prompt", "word_limit", "secondary_status",
      "deadline", "secondary_fee", "fee_waiver_status", "notes", "created_at", "updated_at",
    ],
  },
  { table: "interviews", category: "trackers", purpose: "Interview tracker", recipients: [], retention: "until_deleted", columns: ["id", "user_id", "school_name", "format", "interview_date", "status", "reflection", "created_at", "updated_at"] },
  { table: "waitlist_updates", category: "trackers", purpose: "Waitlist notes per interview", recipients: [], retention: "until_deleted", columns: ["id", "interview_id", "user_id", "update_date", "note", "created_at"] },
  { table: "recommendations", category: "trackers", purpose: "Letters of recommendation, including recommender names", recipients: [], retention: "until_deleted", columns: ["id", "user_id", "recommender_name", "relationship", "date_requested", "status", "assigned_schools", "notes", "created_at", "updated_at"] },
  { table: "fee_waivers", category: "trackers", purpose: "Fee waiver tracker", recipients: [], retention: "until_deleted", columns: ["id", "user_id", "name", "amount_saved", "status", "deadline", "notes", "created_at"] },
  { table: "gap_year_data", category: "trackers", purpose: "Gap year plan", recipients: [], retention: "until_deleted", columns: ["user_id", "target_cycle_year", "goals", "monthly_log", "milestones", "updated_at"] },
  { table: "postbacc_courses", category: "trackers", purpose: "Post-bacc courses and grades", recipients: [], retention: "until_deleted", columns: ["id", "user_id", "name", "semester", "credits", "grade", "is_bcpm", "created_at"] },
  { table: "postbacc_profile", category: "trackers", purpose: "Post-bacc goals", recipients: [], retention: "until_deleted", columns: ["user_id", "program_type", "gpa_goal", "bcpm_goal", "notes", "updated_at"] },
  { table: "user_breaks", category: "trackers", purpose: "Breaks that pause reminders", recipients: [], retention: "until_deleted", columns: ["id", "user_id", "start_date", "end_date", "created_at"] },
  {
    table: "ai_usage",
    category: "ai",
    purpose: "Counts of AI use, to enforce plan limits",
    recipients: [],
    retention: "until_deleted",
    columns: ["user_id", "period_start", "count", "day", "day_count", "advisor_count", "archetype_count", "outline_count", "mock_interview_count", "updated_at"],
  },
  { table: "ai_global_daily", category: "operations", purpose: "Total AI calls per day across everyone, a cost cap", recipients: [], retention: "anonymous", columns: ["day", "count"] },
  { table: "ai_safety_events", category: "operations", purpose: "That a safety response was shown, by feature and time. No text, no account", recipients: [], retention: "one_year", columns: ["id", "feature", "event_type", "created_at"] },
  { table: "page_visits", category: "usage", purpose: "Which pages are used, as totals", recipients: [], retention: "until_deleted", columns: ["id", "user_id", "path", "visited_at"] },
  { table: "tour_progress", category: "usage", purpose: "Where you are in each guided tour", recipients: [], retention: "until_deleted", columns: ["user_id", "module_id", "status", "last_step", "updated_at"] },
  { table: "finding_dismissals", category: "usage", purpose: "Checks you dismissed on Overview", recipients: [], retention: "until_deleted", columns: ["user_id", "finding_key", "dismissed_until", "permanent", "created_at"] },
  { table: "referrals", category: "usage", purpose: "Which account referred which", recipients: [], retention: "until_deleted", columns: ["id", "referrer_id", "referred_user_id", "created_at"] },
  {
    table: "subscriptions",
    category: "billing",
    purpose: "Your plan, mirrored from Stripe, and your checkout consent",
    recipients: ["Stripe"],
    retention: "until_deleted",
    columns: [
      "user_id", "stripe_customer_id", "stripe_subscription_id", "status", "price_id", "plan", "current_period_end",
      "cancel_at_period_end", "updated_at", "current_period_start", "terms_version", "terms_accepted_at",
    ],
  },
  { table: "processed_stripe_events", category: "operations", purpose: "Stripe event ids already handled, so none is applied twice", recipients: [], retention: "anonymous", columns: ["id", "type", "processed_at"] },
  { table: "support_messages", category: "support", purpose: "Answering you", recipients: ["Resend (delivers it to our inbox)"], retention: "support_2y", columns: ["id", "user_id", "name", "email", "topic", "message", "status", "created_at"] },
  { table: "feedback", category: "support", purpose: "Problems, ideas and optional cancel reasons", recipients: [], retention: "until_deleted", columns: ["id", "user_id", "kind", "message", "page", "created_at"] },
  { table: "digest_prefs", category: "email", purpose: "Weekly summary settings and time zone", recipients: [], retention: "until_deleted", columns: ["user_id", "enabled", "send_day", "send_hour", "timezone", "ignored_count", "sunset_at", "unsubscribed_at", "updated_at"] },
  { table: "digest_sends", category: "email", purpose: "Which weekly summaries were sent", recipients: ["Resend"], retention: "until_deleted", columns: ["id", "user_id", "week_key", "kind", "status", "attempts", "resend_id", "error", "sent_at", "created_at"] },
  { table: "notification_prefs", category: "email", purpose: "Reminder settings", recipients: [], retention: "until_deleted", columns: ["user_id", "reminders_enabled", "gap_days", "pause_in_breaks", "unsubscribed_at", "updated_at"] },
  { table: "notification_log", category: "email", purpose: "Which reminders were sent", recipients: ["Resend"], retention: "until_deleted", columns: ["id", "user_id", "kind", "sent_at", "send_day", "status"] },
  { table: "user_rate_limits", category: "security", purpose: "Per-account daily limits", recipients: [], retention: "short", columns: ["user_id", "action", "count", "reset_at"] },
  { table: "auth_rate_limits", category: "security", purpose: "Sign-in and abuse protection by IP address or email", recipients: [], retention: "short", columns: ["key", "action", "count", "reset_at"] },
  {
    table: "story_submissions",
    category: "stories",
    purpose: "Stories submitted for review, shown only with consent",
    recipients: [],
    retention: "until_deleted",
    columns: ["id", "name", "undergrad_school", "medical_school", "background", "quote", "submitted_at", "reviewed", "consent_at"],
  },
  { table: "app_config", category: "operations", purpose: "Internal switches, such as whether billing is enforced", recipients: [], retention: "anonymous", columns: ["key", "value"] },
];

/** Data that never reaches the database, listed so the policy names it too. */
export const NOT_STORED = [
  { what: "GPA, MCAT and home state on the Schools page", where: "Only in the open page; gone when you leave it" },
  { what: "CSV files you import", where: "Read in your browser; only the entries you choose to save are stored" },
  { what: "AI Advisor chats, statement outlines and mock interview results", where: "Sent to Google for the answer, never saved by us" },
  { what: "Messages that trigger the crisis response", where: "Never saved or sent to Google; only the event type and time are logged" },
];

/** Cookies and browser storage. legal-check compares this with the code. */
export const BROWSER_STORAGE = [
  { name: "sb-...-auth-token", type: "Cookie", purpose: "Keeps you signed in", essential: true },
  { name: "cliniclog_ref", type: "Cookie, 30 days", purpose: "Remembers a classmate's referral code from a sign-up link until you sign in", essential: true },
  { name: "cliniclog-theme", type: "Browser storage", purpose: "Remembers light or dark mode", essential: true },
  { name: "cliniclog-install-dismissed", type: "Browser storage", purpose: "Remembers that you closed the add to home screen card", essential: true },
];
