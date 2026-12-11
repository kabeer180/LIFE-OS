import {
  Activity,
  BarChart3,
  Bot,
  BrainCircuit,
  CalendarDays,
  CheckSquare,
  FolderKanban,
  GraduationCap,
  Home,
  Settings,
  Target,
  Wallet,
  Workflow,
  type LucideIcon,
} from "lucide-react";

export type ModuleStatus = "available" | "planned";

export type AppModule = {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  /** Which roadmap phase delivers the full module. */
  phase: number;
  status: ModuleStatus;
  /** One line describing what the module is for. */
  summary: string;
  /** What the full module will do (shown on planned pages). */
  capabilities?: string[];
  /** Tables already in the database that this module reads and writes. */
  tables?: string[];
};

export type NavGroup = { label: string; modules: AppModule[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Today",
    modules: [
      {
        key: "home",
        label: "Home",
        href: "/home",
        icon: Home,
        phase: 1,
        status: "available",
        summary: "Your command center for today.",
      },
      {
        key: "assistant",
        label: "Jarvis",
        href: "/assistant",
        icon: Bot,
        phase: 3,
        status: "planned",
        summary: "A conversational assistant that can read and act on your LifeOS data.",
        capabilities: [
          "Plan your day and prepare tomorrow's schedule from real tasks, events and goals",
          "Create and update tasks, projects, goals and events through validated tools",
          "Answer questions from your notes with source references",
          "Analyse progress and consistency from your tracked history",
          "Ask for approval before sensitive actions, and log every action it takes",
        ],
        tables: ["conversations", "messages", "ai_memories", "ai_actions"],
      },
    ],
  },
  {
    label: "Plan",
    modules: [
      {
        key: "tasks",
        label: "Tasks",
        href: "/tasks",
        icon: CheckSquare,
        phase: 1,
        status: "available",
        summary: "Everything you need to do, by when.",
      },
      {
        key: "calendar",
        label: "Calendar",
        href: "/calendar",
        icon: CalendarDays,
        phase: 1,
        status: "available",
        summary: "Classes, exams, meetings and focus blocks.",
      },
      {
        key: "projects",
        label: "Projects",
        href: "/projects",
        icon: FolderKanban,
        phase: 2,
        status: "planned",
        summary: "Multi-step work with milestones and a Kanban board.",
        capabilities: [
          "Projects with status, target dates and linked goals",
          "Milestones and a Kanban board for project tasks",
          "Repository and live links for programming projects",
          "Progress computed from completed tasks and milestones",
        ],
        tables: ["projects", "milestones", "tasks"],
      },
      {
        key: "goals",
        label: "Goals & habits",
        href: "/goals",
        icon: Target,
        phase: 2,
        status: "planned",
        summary: "Short, medium and long-term goals, and the habits that serve them.",
        capabilities: [
          "Goals by category and horizon, measured by milestones, a metric or manually",
          "Habits with daily or weekly targets, streaks and history",
          "Weekly actions linked to each goal",
          "Flags for goals with no recent progress",
        ],
        tables: ["goals", "milestones", "habits", "habit_logs"],
      },
    ],
  },
  {
    label: "Grow",
    modules: [
      {
        key: "brain",
        label: "Second brain",
        href: "/brain",
        icon: BrainCircuit,
        phase: 1,
        status: "available",
        summary: "Notes, ideas, links and research in one searchable vault.",
      },
      {
        key: "career",
        label: "Career & learning",
        href: "/career",
        icon: GraduationCap,
        phase: 4,
        status: "planned",
        summary: "College, DSA practice, internships and your portfolio.",
        capabilities: [
          "Subjects with syllabus progress, assignments and exam dates",
          "DSA problem tracker with topics, attempts and spaced revision",
          "Contest history and rating trends",
          "Internship pipeline and resume versions",
        ],
        tables: ["subjects", "assessments", "learning_sessions", "coding_problems", "contest_results", "job_applications", "resumes"],
      },
      {
        key: "fitness",
        label: "Fitness",
        href: "/fitness",
        icon: Activity,
        phase: 4,
        status: "planned",
        summary: "Workouts, body metrics, sleep, water and protein.",
        capabilities: [
          "Workout logging with sets, reps and weights",
          "Body weight and measurements over time",
          "Daily sleep, water, steps and protein",
          "Charts of progress and consistency",
        ],
        tables: ["workouts", "workout_sets", "body_metrics", "daily_health"],
      },
      {
        key: "finance",
        label: "Finance",
        href: "/finance",
        icon: Wallet,
        phase: 4,
        status: "planned",
        summary: "Spending, budgets, savings and subscriptions. Manual only, no bank access.",
        capabilities: [
          "Income and expense tracking by category",
          "Monthly budgets and savings goals",
          "Subscription renewals",
          "Monthly reports and unusual-spending flags",
        ],
        tables: ["transactions", "budgets", "savings_goals", "subscriptions"],
      },
    ],
  },
  {
    label: "System",
    modules: [
      {
        key: "analytics",
        label: "Analytics",
        href: "/analytics",
        icon: BarChart3,
        phase: 4,
        status: "planned",
        summary: "How you spend your time and how consistently you work toward goals.",
        capabilities: [
          "Daily, weekly and monthly charts of focus, study, coding and exercise time",
          "Task, habit and goal consistency",
          "Weekly reports that separate manually entered and automatically collected data",
        ],
        tables: ["time_entries", "tasks", "habit_logs", "learning_sessions", "workouts"],
      },
      {
        key: "automations",
        label: "Automations",
        href: "/automations",
        icon: Workflow,
        phase: 5,
        status: "planned",
        summary: "Scheduled briefings, reports and reminders that run on their own.",
        capabilities: [
          "Workflows with triggers, conditions and actions",
          "Morning briefing, weekly report, deadline and overdue reminders",
          "Run history with errors and retries",
          "Connections to Google Calendar, Gmail and GitHub",
        ],
        tables: ["workflows", "workflow_runs", "integrations", "reminders", "notifications"],
      },
      {
        key: "settings",
        label: "Settings",
        href: "/settings",
        icon: Settings,
        phase: 1,
        status: "available",
        summary: "Profile, AI configuration, data export and privacy.",
      },
    ],
  },
];

export const ALL_MODULES = NAV_GROUPS.flatMap((g) => g.modules);

export function getModule(key: string) {
  const m = ALL_MODULES.find((x) => x.key === key);
  if (!m) throw new Error(`Unknown module ${key}`);
  return m;
}
