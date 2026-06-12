import type { ComponentType } from "react";
import {
  AppWindow,
  Blocks,
  Bot,
  Box,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Database,
  FileCheck2,
  GitBranch,
  Globe2,
  ListChecks,
  Mail,
  MousePointer2,
  PlugZap,
  Puzzle,
  Rocket,
  Sparkles,
  SquareUser,
  Wrench
} from "lucide-react";

export type PortfolioIcon = ComponentType<{ size?: number; strokeWidth?: number }>;

export type PortfolioService = {
  title: string;
  text: string;
  outcome: string;
  icon: PortfolioIcon;
};

export type PortfolioBuildPath = {
  id: "website" | "internal-tool" | "mendix" | "automation";
  label: string;
  title: string;
  text: string;
  timeline: string;
  proof: string;
  deliverables: string[];
  stack: string[];
  icon: PortfolioIcon;
};

export type PortfolioClientPreview = {
  id: "local-service" | "operations-tool" | "mendix-solution" | "automation-flow";
  label: string;
  clientType: string;
  title: string;
  headline: string;
  subheadline: string;
  primaryCta: string;
  secondaryCta: string;
  status: string;
  modules: string[];
  flow: string[];
  stack: string[];
  outcome: string;
  proof: string;
};

export type PortfolioTransformation = {
  id: "website" | "workflow" | "platform" | "automation";
  label: string;
  problem: string;
  beforeTitle: string;
  before: string[];
  afterTitle: string;
  after: string[];
  signals: Array<{
    label: string;
    value: string;
  }>;
  action: string;
};

export type PortfolioEngagementModel = {
  label: string;
  title: string;
  text: string;
  pace: string;
  bestFor: string;
  included: string[];
  proof: string;
  icon: PortfolioIcon;
};

export type PortfolioLaunchStep = {
  label: string;
  day: string;
  title: string;
  text: string;
  artifact: string;
  decisions: string[];
  icon: PortfolioIcon;
};

export type PortfolioLaunchOutcome = {
  label: string;
  title: string;
  text: string;
  icon: PortfolioIcon;
};

export type PortfolioDeliveryStandard = {
  label: string;
  title: string;
  text: string;
  proof: string;
  icon: PortfolioIcon;
};

export type PortfolioDeliverySignal = {
  label: string;
  value: string;
  text: string;
};

export type PortfolioLaunchProofItem = {
  id:
    | "routes"
    | "responsive"
    | "assets"
    | "forms"
    | "content"
    | "handover"
    | "fallbacks"
    | "next-steps";
  label: string;
  title: string;
  text: string;
  proof: string;
  area: "Experience" | "Reliability" | "Ownership";
  iconKey: "route" | "screen" | "asset" | "contact" | "content" | "handover" | "fallback" | "next";
};

export type PortfolioHandoverSignal = {
  label: string;
  value: string;
  text: string;
};

export type PortfolioHandoverItem = {
  label: string;
  title: string;
  text: string;
  artifact: string;
  icon: PortfolioIcon;
};

export type PortfolioQuestion = {
  question: string;
  answer: string;
  signal: string;
};

export type PortfolioReadinessItem = {
  id: "offer" | "proof" | "workflow" | "owner" | "data" | "handover";
  label: string;
  title: string;
  text: string;
  axis: "website" | "tooling" | "platform";
};

export type PortfolioReadinessOutcome = {
  id: "clarify" | "prototype" | "ship";
  range: [number, number];
  label: string;
  title: string;
  text: string;
  nextStep: string;
  proof: string;
};

export type PortfolioSkillGroup = {
  label: string;
  title: string;
  text: string;
  level: number;
  tools: string[];
  icon: PortfolioIcon;
};

export type PortfolioProject = {
  title: string;
  tags: string[];
  problem: string;
  built: string;
  outcome: string;
  href: string;
  visual: "ssk" | "time" | "map" | "ai" | "slot" | "automation";
  image?: string;
  categories: Array<PortfolioWorkFilter["id"]>;
  featured?: boolean;
};

export type PortfolioWorkFilter = {
  id: "all" | "websites" | "low-code" | "tools" | "ai" | "automation" | "experiments";
  label: string;
  text: string;
};

export type PortfolioCaseStudy = {
  slug: string;
  title: string;
  subtitle: string;
  client: string;
  year: string;
  liveHref: string;
  image?: string;
  visual?: PortfolioProject["visual"];
  tags: string[];
  snapshotTitle: string;
  challenge: string[];
  solution: string[];
  outcomes: string[];
  metrics: Array<{
    label: string;
    value: string;
  }>;
  stackTitle: string;
  stack: string[];
  clientFit: Array<{
    label: string;
    title: string;
    text: string;
  }>;
};

export type ProcessStep = {
  title: string;
  text: string;
  icon: PortfolioIcon;
};

export type ExperienceItem = {
  role: string;
  period: string;
  text: string;
  focus: string[];
};

export type ArchitectureLayer = {
  label: string;
  title: string;
  text: string;
  tools: string[];
  iconKey: "interface" | "platform" | "integration" | "operations";
  flow: string[];
  decisions: Array<{
    label: string;
    text: string;
  }>;
  risk: string;
  proof: string;
  handoff: string;
  icon: PortfolioIcon;
};

export type ContactLink = {
  label: string;
  value: string;
  href: string;
  icon: PortfolioIcon;
};

export type PortfolioNavItem = {
  label: string;
  href: string;
};

export type PortfolioQuickAction = {
  id: string;
  label: string;
  eyebrow: string;
  text: string;
  href: string;
  icon:
    | "spark"
    | "services"
    | "work"
    | "architecture"
    | "contact"
    | "ssk"
    | "brief"
    | "launch"
    | "scope"
    | "quality"
    | "handover"
    | "questions"
    | "readiness";
  keywords: string[];
};

export type PortfolioBriefType = {
  id: "website" | "tool" | "mendix" | "automation";
  label: string;
  value: string;
  bestFor: string;
  nextStep: string;
  questions: string[];
};

export type PortfolioBriefTimeline = {
  id: "soon" | "quarter" | "exploring";
  label: string;
  value: string;
  note: string;
};

export type PortfolioBriefSignal = {
  id: "trust" | "manual-work" | "platform-ux" | "automation";
  label: string;
  value: string;
  prompt: string;
};

export type PortfolioScopeBudgetId = "lean" | "focused" | "room";

export type PortfolioScopeTimelineId = "now" | "month" | "quarter";

export type PortfolioScopeFrictionId = "trust" | "manual-work" | "platform-ux" | "handoffs";

export type PortfolioScopeOption<T extends string> = {
  id: T;
  label: string;
  value: string;
  note: string;
};

export type PortfolioScopeRecommendation = {
  id: PortfolioBuildPath["id"];
  label: string;
  title: string;
  text: string;
  likelyStart: string;
  firstDecision: string;
  proof: string;
  deliverables: string[];
};

export const portfolioContactEmail = "you@yourdomain.com";

export const portfolioNav: PortfolioNavItem[] = [
  { label: "Services", href: "/#services" },
  { label: "Skills", href: "/#skills" },
  { label: "Work", href: "/work" },
  { label: "Process", href: "/#process" },
  { label: "SSK", href: "/ssk" },
  { label: "Contact", href: "/#contact" }
];

export const portfolioQuickActions: PortfolioQuickAction[] = [
  {
    id: "preview",
    label: "Preview your possible build",
    eyebrow: "Your version",
    text: "Switch between website, internal tool, Mendix and automation mockups to see how the work could take shape.",
    href: "/#client-preview",
    icon: "spark",
    keywords: ["preview", "your website", "mockup", "concept", "website", "tool", "mendix", "automation"]
  },
  {
    id: "diagnostic",
    label: "Compare messy vs shipped",
    eyebrow: "Diagnostic",
    text: "See the before/after patterns Pontus looks for in websites, internal tools, platforms and automation.",
    href: "/#transformation",
    icon: "architecture",
    keywords: ["diagnostic", "before", "after", "messy", "improve", "audit", "quality"]
  },
  {
    id: "launch-plan",
    label: "See the first sprint plan",
    eyebrow: "First sprint",
    text: "Preview how a rough idea turns into a brief, prototype, shippable slice and improvement list.",
    href: "/#launch-plan",
    icon: "launch",
    keywords: ["launch", "sprint", "plan", "week", "proposal", "prototype", "handover"]
  },
  {
    id: "scope",
    label: "Estimate the right first scope",
    eyebrow: "Scope",
    text: "Choose budget appetite, pace and friction to see the smallest useful starting shape.",
    href: "/#scope",
    icon: "scope",
    keywords: ["scope", "estimate", "budget", "pace", "fit", "start", "package"]
  },
  {
    id: "readiness",
    label: "Run a readiness check",
    eyebrow: "Launch fit",
    text: "Tick what is already clear and see whether the first move should clarify, prototype or ship.",
    href: "/#readiness",
    icon: "readiness",
    keywords: ["readiness", "checklist", "ready", "audit", "launch", "prototype", "ship"]
  },
  {
    id: "delivery-quality",
    label: "Check the delivery standard",
    eyebrow: "Quality",
    text: "See what sits behind the polish: route checks, responsive care, handover notes and maintainable structure.",
    href: "/#delivery",
    icon: "quality",
    keywords: ["quality", "delivery", "handover", "testing", "responsive", "maintainable", "launch"]
  },
  {
    id: "launch-proof",
    label: "Inspect the launch proof board",
    eyebrow: "Proof board",
    text: "Toggle the checks that should be true before a site, tool, widget or automation flow feels safe to ship.",
    href: "/#launch-proof",
    icon: "readiness",
    keywords: ["proof", "launch", "qa", "checklist", "responsive", "routes", "handover"]
  },
  {
    id: "handover",
    label: "See the handover pack",
    eyebrow: "Ownership",
    text: "Review the content map, route notes, component inventory, verification trail and next-step backlog.",
    href: "/#handover",
    icon: "handover",
    keywords: ["handover", "ownership", "content", "routes", "components", "docs", "backlog"]
  },
  {
    id: "questions",
    label: "Read common project answers",
    eyebrow: "Questions",
    text: "Get straight answers on scope, rough ideas, Mendix work, ownership and what happens after launch.",
    href: "/#questions",
    icon: "questions",
    keywords: ["questions", "faq", "scope", "mendix", "ownership", "launch", "small"]
  },
  {
    id: "choose-build",
    label: "Find the right build path",
    eyebrow: "Start here",
    text: "Compare websites, internal tools, Mendix work and automation before you send a brief.",
    href: "/#build-paths",
    icon: "spark",
    keywords: ["scope", "start", "website", "tool", "mendix", "automation"]
  },
  {
    id: "services",
    label: "See what Pontus can build",
    eyebrow: "Services",
    text: "Browse the core offers: websites, internal tools, widgets, APIs and AI-assisted workflows.",
    href: "/#services",
    icon: "services",
    keywords: ["services", "offer", "website", "api", "widgets", "ai"]
  },
  {
    id: "work",
    label: "Browse proof and case studies",
    eyebrow: "Work",
    text: "Open the filterable work page with SSK, Mendix, React Leaflet, AI and automation examples.",
    href: "/work",
    icon: "work",
    keywords: ["projects", "case studies", "proof", "portfolio"]
  },
  {
    id: "architecture",
    label: "Review the architecture layer",
    eyebrow: "System thinking",
    text: "Jump to the interface, platform, integration and data layers behind the delivery approach.",
    href: "/#architecture",
    icon: "architecture",
    keywords: ["architecture", "platform", "integration", "data", "system"]
  },
  {
    id: "ssk",
    label: "Open the live SSK example",
    eyebrow: "Live build",
    text: "Visit the full SSK Training Club site now living under /ssk.",
    href: "/ssk",
    icon: "ssk",
    keywords: ["ssk", "gym", "live", "training club", "example"]
  },
  {
    id: "brief",
    label: "Shape a project brief",
    eyebrow: "Contact",
    text: "Go straight to the contact panel and compose a first message around build type and timeline.",
    href: "/#contact",
    icon: "brief",
    keywords: ["contact", "email", "brief", "timeline", "message"]
  }
];

export const portfolioAbout = {
  title: "One technical builder from idea to shipped product.",
  text:
    "I combine hands-on fullstack delivery with platform thinking: clear UX, maintainable code, Mendix-aware architecture, integrations and automation that make the work easier after launch.",
  highlights: ["Scania enterprise context", "Mendix + pro-code hybrid", "Frontend craft", "Automation mindset"]
};

export const portfolioBriefTypes: PortfolioBriefType[] = [
  {
    id: "website",
    label: "Website",
    value: "A conversion-focused website",
    bestFor: "A public-facing site that needs stronger trust, clearer structure and a better path to contact.",
    nextStep: "Pontus should review the current offer, page structure, audience and strongest proof points.",
    questions: ["Who needs to trust you faster?", "What should visitors do next?", "What proof already exists?"]
  },
  {
    id: "tool",
    label: "Internal tool",
    value: "An internal tool or dashboard",
    bestFor: "A team workflow where status, ownership or decisions are scattered across too many places.",
    nextStep: "Pontus should map the current workflow, roles, data source and the decision people need to make.",
    questions: ["Which task repeats every week?", "Who owns the next step?", "Where does the source data live?"]
  },
  {
    id: "mendix",
    label: "Mendix",
    value: "A Mendix app or custom widget",
    bestFor: "A platform app that needs better interaction quality without losing low-code delivery speed.",
    nextStep: "Pontus should review the widget gap, validation rules, user roles and reuse potential.",
    questions: ["Which interaction feels rough?", "Where is validation repeated?", "Should this become reusable?"]
  },
  {
    id: "automation",
    label: "Automation",
    value: "An automation or integration flow",
    bestFor: "A manual process where forms, APIs, records and notifications almost connect but still need chasing.",
    nextStep: "Pontus should map the trigger, systems, failure cases and where a human still needs visibility.",
    questions: ["What starts the process?", "Which systems need to talk?", "What should happen when it fails?"]
  }
];

export const portfolioBriefTimelines: PortfolioBriefTimeline[] = [
  {
    id: "soon",
    label: "Soon",
    value: "Soon",
    note: "Best for a focused launch, audit or prototype with a tight first scope."
  },
  {
    id: "quarter",
    label: "This quarter",
    value: "This quarter",
    note: "Best for a product sprint with enough room to shape, build and improve."
  },
  {
    id: "exploring",
    label: "Exploring",
    value: "Exploring",
    note: "Best for clarifying direction before committing to a full build."
  }
];

export const portfolioBriefSignals: PortfolioBriefSignal[] = [
  {
    id: "trust",
    label: "Trust",
    value: "The current experience does not create enough confidence.",
    prompt: "What makes the current site, tool or workflow feel less trustworthy than it should?"
  },
  {
    id: "manual-work",
    label: "Manual work",
    value: "People are doing repetitive work the system should handle.",
    prompt: "Which manual step wastes the most time or causes the most mistakes?"
  },
  {
    id: "platform-ux",
    label: "Platform UX",
    value: "The platform is useful, but key interactions still feel rough.",
    prompt: "Which screen or widget creates the most friction for users?"
  },
  {
    id: "automation",
    label: "Handoffs",
    value: "Handoffs between people, data and systems are unclear.",
    prompt: "Where does work get lost, delayed or copied between systems?"
  }
];

export const portfolioScopeBudgets: Array<PortfolioScopeOption<PortfolioScopeBudgetId>> = [
  {
    id: "lean",
    label: "Lean proof",
    value: "Smallest useful version",
    note: "Good when you need clarity, proof or a sharper first step before committing bigger."
  },
  {
    id: "focused",
    label: "Focused build",
    value: "A real shippable slice",
    note: "Good when the outcome is clear enough to design, build and launch a visible first version."
  },
  {
    id: "room",
    label: "Room to refine",
    value: "Launch plus iteration",
    note: "Good when adoption, polish, data quality or stakeholder feedback matters after release."
  }
];

export const portfolioScopeTimelines: Array<PortfolioScopeOption<PortfolioScopeTimelineId>> = [
  {
    id: "now",
    label: "Soon",
    value: "Days to weeks",
    note: "Prioritize one high-signal slice and keep decisions tight."
  },
  {
    id: "month",
    label: "This month",
    value: "Focused sprint",
    note: "Enough time to prototype, build, check and hand over a useful launch."
  },
  {
    id: "quarter",
    label: "This quarter",
    value: "Iterative product push",
    note: "Best for broader workflow, platform or adoption work with follow-up."
  }
];

export const portfolioScopeFrictions: Array<PortfolioScopeOption<PortfolioScopeFrictionId>> = [
  {
    id: "trust",
    label: "Trust",
    value: "The current experience undersells the work.",
    note: "Usually points toward a sharper public site, proof structure or conversion path."
  },
  {
    id: "manual-work",
    label: "Manual work",
    value: "People repeat steps the system should handle.",
    note: "Usually points toward an internal tool or workflow dashboard."
  },
  {
    id: "platform-ux",
    label: "Platform UX",
    value: "A useful app still feels rough to use.",
    note: "Usually points toward Mendix screens, custom widgets or reusable interaction patterns."
  },
  {
    id: "handoffs",
    label: "Handoffs",
    value: "Data and decisions get lost between systems.",
    note: "Usually points toward API, automation or integration work."
  }
];

export const portfolioScopeRecommendations: PortfolioScopeRecommendation[] = [
  {
    id: "website",
    label: "Website start",
    title: "Start with the page that needs to create trust fastest.",
    text:
      "A premium first slice can clarify the offer, proof, visual system and contact path before the full site grows.",
    likelyStart: "Homepage or service page sprint",
    firstDecision: "Which visitor should trust you faster, and what should they do next?",
    proof: "Use SSK as the live reference for premium local-business trust and route structure.",
    deliverables: ["Offer structure", "Responsive page slice", "CTA path", "Proof and content map"]
  },
  {
    id: "internal-tool",
    label: "Tool start",
    title: "Start with the workflow where status is most expensive to chase.",
    text:
      "A focused tool slice can show the core data, states, owners and decisions before the full product becomes heavy.",
    likelyStart: "Dashboard or workflow prototype",
    firstDecision: "Which repeated task should become visible, owned and easier to finish?",
    proof: "The portfolio preview system shows the dashboard density and state thinking this work needs.",
    deliverables: ["Workflow map", "Core screen", "State model", "Handover notes"]
  },
  {
    id: "mendix",
    label: "Mendix start",
    title: "Start where low-code speed needs pro-code interaction quality.",
    text:
      "A scoped Mendix slice can improve one rough interaction, widget or validation path without derailing platform delivery.",
    likelyStart: "Widget or app-screen sprint",
    firstDecision: "Which interaction creates the most friction for users or support?",
    proof: "The custom time picker case shows how small platform gaps can become reusable UX patterns.",
    deliverables: ["Interaction audit", "Widget UX", "Validation behavior", "Reuse notes"]
  },
  {
    id: "automation",
    label: "Automation start",
    title: "Start where a handoff keeps falling back to memory.",
    text:
      "A practical automation slice can connect the trigger, record, notification and failure case while keeping humans in control.",
    likelyStart: "Flow map and integration prototype",
    firstDecision: "What should happen automatically, and where does a human need visibility?",
    proof: "The automation concepts frame the flow around triggers, systems, errors and ownership.",
    deliverables: ["Trigger map", "Integration sketch", "Failure states", "Next-step backlog"]
  }
];

export const portfolioServices: PortfolioService[] = [
  {
    title: "Conversion-focused websites",
    text: "For coaches, gyms, studios and businesses that need more leads, members and trust.",
    outcome: "More enquiries, more sign-ups, more confidence.",
    icon: MousePointer2
  },
  {
    title: "Internal tools",
    text: "Custom tools that streamline operations and help teams get real work done.",
    outcome: "Less friction, clearer workflows, faster decisions.",
    icon: Blocks
  },
  {
    title: "Mendix & low-code apps",
    text: "Enterprise-grade apps and widgets built faster without feeling compromised.",
    outcome: "Reliable apps in less time.",
    icon: Box
  },
  {
    title: "Custom widgets",
    text: "Reusable UI components and widgets that fit your product and your users.",
    outcome: "Better UX, less rework.",
    icon: Puzzle
  },
  {
    title: "Integrations & APIs",
    text: "APIs, webhooks and integrations that connect systems and remove silos.",
    outcome: "Connected data and automated flow.",
    icon: PlugZap
  },
  {
    title: "AI-assisted workflows",
    text: "Practical automation and AI flows that save time and improve quality.",
    outcome: "Faster work, smarter decisions.",
    icon: Bot
  }
];

export const portfolioBuildPaths: PortfolioBuildPath[] = [
  {
    id: "website",
    label: "Website",
    title: "A premium front door that turns trust into enquiries.",
    text:
      "For service businesses, clubs and founders who need a site that feels sharp, loads fast and guides visitors toward a real next step.",
    timeline: "2-5 focused weeks",
    proof: "SSK Training Club is the live reference: story, structure, conversion and maintainable route-level pages.",
    deliverables: ["Responsive homepage", "Service pages", "Lead/contact flow", "SEO-ready structure"],
    stack: ["Next.js", "TypeScript", "Global CSS", "CMS-ready content"],
    icon: Globe2
  },
  {
    id: "internal-tool",
    label: "Internal tool",
    title: "A workflow surface for teams tired of spreadsheets and scattered status.",
    text:
      "For operations, planning or support flows where people need one clear place to see work, update state and make decisions.",
    timeline: "Prototype in days, MVP in weeks",
    proof: "The portfolio canvas shows the kind of dashboard density, state and product polish that internal tools deserve.",
    deliverables: ["Dashboard shell", "Data model", "Core workflow states", "Role-aware handover notes"],
    stack: ["React", "TypeScript", "APIs", "Postgres or platform data"],
    icon: Blocks
  },
  {
    id: "mendix",
    label: "Mendix",
    title: "Low-code speed with pro-code detail where it matters.",
    text:
      "For Mendix teams that need custom widgets, cleaner interaction patterns or platform-aware architecture without slowing delivery down.",
    timeline: "Scoped widget or app sprint",
    proof: "The custom time picker and factory layout concepts show how platform work can still feel like crafted product UI.",
    deliverables: ["Widget UX", "Validation behavior", "Reusable patterns", "Integration-ready handover"],
    stack: ["Mendix", "JavaScript", "React widgets", "Platform workflows"],
    icon: Box
  },
  {
    id: "automation",
    label: "Automation",
    title: "A connected flow that removes manual chasing.",
    text:
      "For teams with forms, records, messages and APIs that almost connect, but still depend on copy-paste and memory.",
    timeline: "Map first, automate second",
    proof: "The automation case study frames intake, validation, records and notifications as one understandable system.",
    deliverables: ["Process map", "Trigger logic", "API/webhook plan", "Fallback and ownership notes"],
    stack: ["REST APIs", "Webhooks", "Make", "n8n"],
    icon: PlugZap
  }
];

export const portfolioClientPreviews: PortfolioClientPreview[] = [
  {
    id: "local-service",
    label: "Local service",
    clientType: "Website",
    title: "A premium homepage for a business that needs trust fast.",
    headline: "Turn the first visit into a real enquiry.",
    subheadline:
      "Clear offer, sharp visuals, fast loading pages and a contact path that feels obvious on every device.",
    primaryCta: "Book a call",
    secondaryCta: "View services",
    status: "Lead path ready",
    modules: ["Hero", "Services", "Proof", "Booking"],
    flow: ["Visitor lands", "Offer is clear", "Trust builds", "Enquiry sent"],
    stack: ["Next.js", "TypeScript", "CMS-ready content"],
    outcome: "More confidence before the first conversation.",
    proof: "SSK Training Club is the live reference for this kind of polished public site."
  },
  {
    id: "operations-tool",
    label: "Team workflow",
    clientType: "Internal tool",
    title: "A dashboard for teams that need one shared source of truth.",
    headline: "Replace scattered updates with one useful work surface.",
    subheadline:
      "Status, ownership, priorities and follow-up in a focused interface built around how the team actually works.",
    primaryCta: "Review tasks",
    secondaryCta: "Export report",
    status: "Operations synced",
    modules: ["Queue", "Owners", "Alerts", "Reports"],
    flow: ["Intake", "Prioritize", "Assign", "Follow up"],
    stack: ["React", "APIs", "Role-aware views"],
    outcome: "Less chasing, clearer decisions and faster handovers.",
    proof: "The internal-tool previews and work cases show how dense workflows can still feel calm."
  },
  {
    id: "mendix-solution",
    label: "Platform app",
    clientType: "Mendix",
    title: "A Mendix solution with the custom UX the platform is missing.",
    headline: "Keep low-code speed without accepting rough interactions.",
    subheadline:
      "Custom widgets, validation patterns and reusable behavior that make the app feel intentionally designed.",
    primaryCta: "Validate input",
    secondaryCta: "Open widget",
    status: "Widget pattern reusable",
    modules: ["Form UX", "Validation", "Widget API", "Handover"],
    flow: ["Need found", "Widget scoped", "Pattern built", "Reuse shipped"],
    stack: ["Mendix", "JavaScript", "Pluggable widgets"],
    outcome: "Better platform UX without slowing the delivery rhythm.",
    proof: "The custom time picker case frames how small platform gaps can become reusable components."
  },
  {
    id: "automation-flow",
    label: "Manual process",
    clientType: "Automation",
    title: "An automation layer for work that should not depend on memory.",
    headline: "Connect the handoffs that slow your team down.",
    subheadline:
      "Forms, records, APIs and notifications mapped into a flow people can understand, trust and improve.",
    primaryCta: "Run flow",
    secondaryCta: "Inspect log",
    status: "Manual step removed",
    modules: ["Trigger", "Validation", "Record", "Notification"],
    flow: ["Form received", "Data checked", "Record created", "Team notified"],
    stack: ["REST APIs", "Webhooks", "Make / n8n"],
    outcome: "Fewer misses, faster responses and less repetitive admin.",
    proof: "The automation work shows the same product thinking applied below the visible interface."
  }
];

export const portfolioTransformations: PortfolioTransformation[] = [
  {
    id: "website",
    label: "Website",
    problem: "The offer is good, but the page makes people work too hard to trust it.",
    beforeTitle: "Before",
    before: ["Generic hero copy", "Unclear next action", "Services buried in text", "Mobile feels secondary"],
    afterTitle: "After",
    after: ["Sharper first screen", "Obvious CTA path", "Proof placed earlier", "Responsive pages built for scanning"],
    signals: [
      { label: "First impression", value: "Sharper" },
      { label: "CTA path", value: "Clear" },
      { label: "Trust", value: "Higher" }
    ],
    action: "Turn attention into enquiries."
  },
  {
    id: "workflow",
    label: "Internal tool",
    problem: "The team knows the work, but status lives in too many places.",
    beforeTitle: "Before",
    before: ["Spreadsheet drift", "Manual follow-up", "No clear owner", "Slow handovers"],
    afterTitle: "After",
    after: ["One workflow surface", "Visible state", "Owner and next step", "Useful reporting"],
    signals: [
      { label: "Manual chasing", value: "Lower" },
      { label: "Ownership", value: "Visible" },
      { label: "Handover", value: "Faster" }
    ],
    action: "Make the system easier than the workaround."
  },
  {
    id: "platform",
    label: "Mendix",
    problem: "Low-code speed is there, but the interaction still feels like a compromise.",
    beforeTitle: "Before",
    before: ["Rough widget UX", "Repeated validation rules", "Inconsistent forms", "Fragile handover"],
    afterTitle: "After",
    after: ["Reusable widget pattern", "Clear validation states", "Platform-aware UI", "Documented behavior"],
    signals: [
      { label: "Reuse", value: "Higher" },
      { label: "UX gaps", value: "Closed" },
      { label: "Delivery", value: "Smoother" }
    ],
    action: "Keep platform speed and raise product quality."
  },
  {
    id: "automation",
    label: "Automation",
    problem: "The process almost connects, but people still patch the gaps by hand.",
    beforeTitle: "Before",
    before: ["Copy-paste between systems", "Silent failures", "Unclear triggers", "No audit trail"],
    afterTitle: "After",
    after: ["Mapped trigger flow", "Validation and fallback", "System updates", "Visible activity log"],
    signals: [
      { label: "Repetition", value: "Reduced" },
      { label: "Errors", value: "Caught" },
      { label: "Flow", value: "Connected" }
    ],
    action: "Remove manual work without hiding the logic."
  }
];

export const portfolioEngagementModels: PortfolioEngagementModel[] = [
  {
    label: "01 / Fast launch",
    title: "A polished public site with a sharp path to contact.",
    text:
      "Best when the offer is clear, the current site feels behind the business and the fastest win is a better first impression.",
    pace: "2-5 focused weeks",
    bestFor: "Coaches, gyms, consultants, studios and founder-led services.",
    included: ["Site structure", "Responsive build", "Copy shaping", "Launch checklist"],
    proof: "SSK Training Club shows the level of polish this can reach without turning into a heavy product build.",
    icon: Rocket
  },
  {
    label: "02 / Product sprint",
    title: "A usable MVP for a workflow, widget or internal product.",
    text:
      "Best when the problem is real but still fuzzy, and the team needs something concrete enough to test with users.",
    pace: "Prototype in days, MVP in weeks",
    bestFor: "Internal tools, Mendix widgets, planning surfaces and data-heavy workflows.",
    included: ["Workflow map", "Interactive prototype", "Production UI", "Handover notes"],
    proof: "The work page case studies show how interface, platform and process thinking meet in the same build.",
    icon: AppWindow
  },
  {
    label: "03 / Improvement loop",
    title: "Ongoing iteration for systems that need to keep getting better.",
    text:
      "Best when the first version exists, but quality, adoption, automation or maintainability need steady attention.",
    pace: "Weekly or monthly rhythm",
    bestFor: "Teams with live apps, recurring manual work or a roadmap that needs technical taste.",
    included: ["UX fixes", "Automation ideas", "Performance checks", "Roadmap support"],
    proof: "The process stays practical: clarify, prototype, build, ship and improve without losing the thread.",
    icon: Sparkles
  }
];

export const portfolioLaunchPlan: PortfolioLaunchStep[] = [
  {
    label: "Clarify",
    day: "Day 01",
    title: "Turn the rough idea into a buildable brief.",
    text:
      "We map the audience, the current friction and the one outcome the first version must prove before anything gets oversized.",
    artifact: "One-page build brief",
    decisions: ["Audience and next action", "Current pain or opportunity", "Smallest useful scope"],
    icon: CalendarDays
  },
  {
    label: "Prototype",
    day: "Day 03",
    title: "Make the direction visible enough to react to.",
    text:
      "A focused interaction, landing section, dashboard slice or Mendix widget flow becomes tangible before the whole thing is built.",
    artifact: "Clickable or code-native prototype",
    decisions: ["Core screen or page", "Key states", "Proof needed for trust"],
    icon: AppWindow
  },
  {
    label: "Build",
    day: "Day 05",
    title: "Ship the first useful slice with real structure.",
    text:
      "The approved slice gets production-minded code, responsive behavior, content structure and the handoff details needed to keep moving.",
    artifact: "Shippable vertical slice",
    decisions: ["Data/content shape", "Responsive rules", "Launch blockers"],
    icon: ClipboardCheck
  },
  {
    label: "Improve",
    day: "Day 10",
    title: "Launch, learn and choose the next best move.",
    text:
      "We review what is live, what should be measured and what deserves the next sprint instead of guessing from a big abstract roadmap.",
    artifact: "Launch notes and next-step backlog",
    decisions: ["Measurement signals", "Follow-up work", "Owner and maintenance rhythm"],
    icon: Rocket
  }
];

export const portfolioLaunchOutcomes: PortfolioLaunchOutcome[] = [
  {
    label: "Brief",
    title: "Scope you can actually decide on.",
    text: "A clear first version, tradeoffs and acceptance notes instead of a vague proposal.",
    icon: FileCheck2
  },
  {
    label: "Prototype",
    title: "A visible thing to test.",
    text: "Enough interface and flow to react with real judgment before the build grows.",
    icon: AppWindow
  },
  {
    label: "Backlog",
    title: "A small prioritized roadmap.",
    text: "Next fixes, ideas and risks ordered by usefulness, not by who shouted last.",
    icon: ListChecks
  },
  {
    label: "Launch",
    title: "A path from demo to live.",
    text: "Checks for content, behavior, responsive quality, analytics and ownership.",
    icon: CheckCircle2
  }
];

export const portfolioDeliverySignals: PortfolioDeliverySignal[] = [
  {
    label: "Smoke coverage",
    value: "76 page checks",
    text: "Portfolio, work cases, SSK pages and redirects are covered by the local smoke test."
  },
  {
    label: "Legacy paths",
    value: "8 redirects",
    text: "Old SSK routes still guide visitors to the new `/ssk/...` structure."
  },
  {
    label: "Live proof",
    value: "/ssk",
    text: "The SSK site stays available as a real example, not just a portfolio mockup."
  }
];

export const portfolioDeliveryStandards: PortfolioDeliveryStandard[] = [
  {
    label: "Responsive",
    title: "Built for the awkward screens too.",
    text:
      "Layouts get stable dimensions, mobile collapse rules and browser checks so the site still feels intentional when space is tight.",
    proof: "Desktop and mobile QA",
    icon: AppWindow
  },
  {
    label: "Maintainable",
    title: "Content lives in data, not scattered markup.",
    text:
      "Services, work, skills, process, launch plan and contact options are separated from page composition so changes stay sane.",
    proof: "Structured content files",
    icon: Code2
  },
  {
    label: "Reliable",
    title: "Routes and redirects are treated as product behavior.",
    text:
      "The site checks the pages people can actually visit, including old paths that should keep working after the move to `/ssk`.",
    proof: "Smoke-tested routes",
    icon: CheckCircle2
  },
  {
    label: "Handover",
    title: "The build should be easier to own after launch.",
    text:
      "README notes, TODOs and improvement logs make it clear what works, what is placeholder, and what should be tuned later.",
    proof: "Docs and TODO trail",
    icon: ClipboardCheck
  },
  {
    label: "Connected",
    title: "Interfaces are shaped around real flows.",
    text:
      "Websites, internal tools, Mendix widgets and automation concepts are framed around data, states and follow-up work.",
    proof: "Architecture layers",
    icon: Database
  },
  {
    label: "Useful",
    title: "Polish has to serve a next action.",
    text:
      "Every major section points toward a practical decision: choose a build path, inspect work, start a sprint or write a better brief.",
    proof: "CTA-driven structure",
    icon: Sparkles
  }
];

export const portfolioLaunchProofItems: PortfolioLaunchProofItem[] = [
  {
    id: "routes",
    label: "Routes",
    title: "Every public path opens where a visitor expects.",
    text: "Root, work pages, case studies, SSK pages and legacy SSK redirects are treated as part of the product.",
    proof: "Smoke-tested route map",
    area: "Reliability",
    iconKey: "route"
  },
  {
    id: "responsive",
    label: "Screens",
    title: "The layout survives real desktop and mobile widths.",
    text: "Hero sections, cards, filters, forms and case-study visuals get checked for clipping, overlap and horizontal scroll.",
    proof: "Rendered desktop/mobile QA",
    area: "Experience",
    iconKey: "screen"
  },
  {
    id: "assets",
    label: "Assets",
    title: "Product and social visuals load from the project.",
    text: "Portfolio preview images live in `public/portfolio`, while share cards are generated from route-level Open Graph image routes.",
    proof: "Project-bound media and OG routes",
    area: "Experience",
    iconKey: "asset"
  },
  {
    id: "forms",
    label: "Contact",
    title: "The next action is ready before the visitor leaves.",
    text: "The contact panel can shape a useful first message instead of sending someone into a blank email.",
    proof: "Brief composer flow",
    area: "Experience",
    iconKey: "contact"
  },
  {
    id: "content",
    label: "Content",
    title: "Repeated copy is editable from data files.",
    text: "Services, work, skills, process, proof points and contact options stay out of one-off page markup where possible.",
    proof: "Structured content source",
    area: "Ownership",
    iconKey: "content"
  },
  {
    id: "handover",
    label: "Handover",
    title: "The owner knows what changed and where to look next.",
    text: "README notes, TODOs and the improvement log explain what is real, what is placeholder and what should improve.",
    proof: "Docs and improvement trail",
    area: "Ownership",
    iconKey: "handover"
  },
  {
    id: "fallbacks",
    label: "Fallbacks",
    title: "External content can fail without breaking the page.",
    text: "SSK Instagram credentials can expire locally while the page still renders curated fallback content and a clear note.",
    proof: "Graceful content fallback",
    area: "Reliability",
    iconKey: "fallback"
  },
  {
    id: "next-steps",
    label: "Next steps",
    title: "The improvement path stays visible after launch.",
    text: "Known placeholders and next upgrades stay separated from completed work so the next iteration starts faster.",
    proof: "Maintained TODO list",
    area: "Ownership",
    iconKey: "next"
  }
];

export const portfolioHandoverSignals: PortfolioHandoverSignal[] = [
  {
    label: "Edit map",
    value: "Content locations",
    text: "Where services, projects, contact details and page copy live."
  },
  {
    label: "Route map",
    value: "URLs and redirects",
    text: "What visitors can open now, including legacy paths that still work."
  },
  {
    label: "Next sprint",
    value: "Improvement trail",
    text: "What is finished, what is placeholder and what should improve next."
  }
];

export const portfolioHandoverItems: PortfolioHandoverItem[] = [
  {
    label: "Content",
    title: "Know where the words and sections live.",
    text:
      "Services, work proof, FAQs, contact details and repeated page copy stay in structured data where the project allows it.",
    artifact: "Editable content map",
    icon: FileCheck2
  },
  {
    label: "Routes",
    title: "Treat URLs as part of the product.",
    text:
      "Live pages, case studies, SSK subpages and old redirects are documented so a launch does not quietly break visitor paths.",
    artifact: "URL and redirect notes",
    icon: GitBranch
  },
  {
    label: "Components",
    title: "Reusable parts are named and easy to find.",
    text:
      "The build leaves behind clear surfaces like preview studios, work cards, launch panels and contact tools instead of anonymous markup.",
    artifact: "Component inventory",
    icon: Blocks
  },
  {
    label: "Verification",
    title: "The quality trail is part of the handoff.",
    text:
      "Typecheck, lint, build, smoke routes and rendered QA notes make the first version easier to trust and easier to change.",
    artifact: "Verification log",
    icon: CheckCircle2
  },
  {
    label: "Roadmap",
    title: "The next useful move stays visible.",
    text:
      "TODOs and the improvement log separate placeholders from product ideas, so the next iteration starts from evidence instead of memory.",
    artifact: "Prioritized next steps",
    icon: ListChecks
  }
];

export const portfolioQuestions: PortfolioQuestion[] = [
  {
    question: "Do I need a full rebuild?",
    answer:
      "Not always. I look for the smallest useful move first: sharper structure, a better conversion path, one missing workflow, or a focused rebuild when the current foundation keeps fighting the goal.",
    signal: "Good fit when the problem is unclear trust, messy navigation or a manual workflow that keeps returning."
  },
  {
    question: "What if I only have a rough idea?",
    answer:
      "That is a normal starting point. The first pass turns rough context into a buildable brief, a visible prototype or a small slice that makes the next decision easier.",
    signal: "Useful output: one-page brief, prototype direction and a practical next-step list."
  },
  {
    question: "Can you work with Mendix or low-code?",
    answer:
      "Yes. The sweet spot is improving platform UX around real users: custom widgets, interface patterns, API-connected flows and sharper screens that still respect the platform.",
    signal: "Best when a low-code app works technically but feels too clunky, generic or hard to adopt."
  },
  {
    question: "Will I be able to update it later?",
    answer:
      "That is part of the delivery standard. Content, routes and repeated sections should be structured so the next change is obvious instead of hidden across scattered markup.",
    signal: "Handover can include edit notes, TODOs, route checks and clear content locations."
  },
  {
    question: "Can this start small?",
    answer:
      "Yes. A focused sprint can be enough to prove the direction: one page, one tool workflow, one widget, one automation path, or one diagnostic pass before a larger build.",
    signal: "Small starts work best when there is one audience, one pain point and one measurable next action."
  },
  {
    question: "What happens after launch?",
    answer:
      "We review what shipped, what needs watching and what deserves the next improvement. The goal is not just a polished first release, but a product surface that can keep getting better.",
    signal: "Post-launch work can cover fixes, iteration backlog, performance checks and next useful features."
  }
];

export const portfolioReadinessItems: PortfolioReadinessItem[] = [
  {
    id: "offer",
    label: "Offer",
    title: "The promise is clear",
    text: "A visitor can understand who it helps, what changes and why they should act now.",
    axis: "website"
  },
  {
    id: "proof",
    label: "Proof",
    title: "The trust signals exist",
    text: "There are examples, outcomes, visuals or operational facts that make the claim believable.",
    axis: "website"
  },
  {
    id: "workflow",
    label: "Workflow",
    title: "The core flow is known",
    text: "The main steps, edge cases and desired handoffs are visible enough to prototype.",
    axis: "tooling"
  },
  {
    id: "owner",
    label: "Owner",
    title: "A decision owner is ready",
    text: "Someone can answer tradeoff questions quickly and keep the project moving.",
    axis: "tooling"
  },
  {
    id: "data",
    label: "Data",
    title: "The important sources are named",
    text: "Forms, APIs, spreadsheets, CRM fields or platform objects are known well enough to map.",
    axis: "platform"
  },
  {
    id: "handover",
    label: "Handover",
    title: "Post-launch ownership matters",
    text: "The team already knows the result must be maintainable, documented and easy to improve.",
    axis: "platform"
  }
];

export const portfolioReadinessOutcomes: PortfolioReadinessOutcome[] = [
  {
    id: "clarify",
    range: [0, 2],
    label: "Clarify first",
    title: "Start with a short diagnostic before building.",
    text:
      "The idea has promise, but the first useful move is to reduce ambiguity: offer, audience, workflow, data source or owner.",
    nextStep: "Shape a one-page brief and one decisive prototype target.",
    proof: "Useful output: decision map, page/workflow outline and first risk list."
  },
  {
    id: "prototype",
    range: [3, 4],
    label: "Prototype next",
    title: "Start with a visible slice that proves direction.",
    text:
      "There is enough clarity to make the work tangible, but the best first version should still test structure, UX and handoffs before scaling.",
    nextStep: "Build a focused prototype or shippable page/tool slice.",
    proof: "Useful output: clickable flow, responsive screen or automation path."
  },
  {
    id: "ship",
    range: [5, 6],
    label: "Ship-ready",
    title: "Start with a lean production sprint.",
    text:
      "The inputs are strong enough to move from planning into a polished first release with clear checks and handover notes.",
    nextStep: "Plan the first sprint around launch, QA and ownership.",
    proof: "Useful output: production route, smoke checks, handover notes and next backlog."
  }
];

export const portfolioSkills: PortfolioSkillGroup[] = [
  {
    label: "Interface",
    title: "Frontend product craft",
    text: "Sharp, responsive UI that feels designed, performs well and makes the next action obvious.",
    level: 92,
    tools: ["Next.js", "React", "TypeScript", "Design systems", "Responsive UI"],
    icon: AppWindow
  },
  {
    label: "Platform",
    title: "Mendix and low-code",
    text: "Low-code delivery with enough pro-code judgment to keep widgets, workflows and handover maintainable.",
    level: 86,
    tools: ["Mendix", "Pluggable widgets", "Workflow UX", "Validation", "Reusable patterns"],
    icon: Box
  },
  {
    label: "Flow",
    title: "APIs and automation",
    text: "Practical integrations that connect intake, records, notifications and follow-up without manual chasing.",
    level: 82,
    tools: ["REST APIs", "Webhooks", "Make", "n8n", "Slack flows"],
    icon: PlugZap
  },
  {
    label: "Quality",
    title: "AI evaluation thinking",
    text: "Rubrics, scoring loops and review surfaces that make AI-assisted work easier to trust and improve.",
    level: 74,
    tools: ["LLM eval", "Python", "Rubrics", "Prompt iteration", "Review dashboards"],
    icon: Bot
  }
];

export const portfolioWorkFilters: PortfolioWorkFilter[] = [
  {
    id: "all",
    label: "All",
    text: "A complete view of the public proof points behind the portfolio promise."
  },
  {
    id: "websites",
    label: "Websites",
    text: "Client-facing surfaces built around trust, structure and conversion."
  },
  {
    id: "low-code",
    label: "Low-code",
    text: "Mendix and widget work where platform speed still needs thoughtful UX."
  },
  {
    id: "tools",
    label: "Tools",
    text: "Internal surfaces for planning, operations and clearer decisions."
  },
  {
    id: "ai",
    label: "AI",
    text: "Evaluation and workflow patterns that make AI output easier to trust."
  },
  {
    id: "automation",
    label: "Automation",
    text: "Flow concepts that connect systems and remove manual handoffs."
  },
  {
    id: "experiments",
    label: "Experiments",
    text: "Playful technical prototypes that sharpen interaction and product judgment."
  }
];

export const portfolioProjects: PortfolioProject[] = [
  {
    title: "SSK Training Club Website",
    tags: ["Next.js", "TypeScript", "CMS-ready"],
    problem: "The old site did not reflect the quality of the gym and was hard to update.",
    built: "A fast, modern website with clear structure, training pages, membership flow and live content hooks.",
    outcome: "Stronger brand, easier updates and a smoother path from interest to contact.",
    href: "/work/ssk-training-club",
    visual: "ssk",
    categories: ["all", "websites"],
    featured: true
  },
  {
    title: "Mendix Custom Time Picker",
    tags: ["Mendix", "JavaScript"],
    problem: "A standard time picker did not fit the UX needs and validation rules.",
    built: "A flexible accessible picker widget with validation, timing rules and reusable behavior.",
    outcome: "Better user experience and less repeated work across apps.",
    href: "/work/mendix-time-picker",
    visual: "time",
    image: "/portfolio/mendix-time-picker-preview.png",
    categories: ["all", "low-code"]
  },
  {
    title: "Factory Layout / React Leaflet Widget",
    tags: ["React", "Leaflet", "TypeScript"],
    problem: "Complex factory layout needed to be visualized and interactive.",
    built: "An interactive map widget for layouts, zones and points of interest.",
    outcome: "Easier planning, better overview and faster decisions.",
    href: "/work/factory-layout-react-leaflet",
    visual: "map",
    image: "/portfolio/factory-layout-preview.png",
    categories: ["all", "tools"]
  },
  {
    title: "AI Response Evaluation Hackathon",
    tags: ["Python", "LLM", "Evaluation"],
    problem: "AI responses needed consistent scoring for quality, bias and correctness.",
    built: "An evaluation pipeline with rubrics, scoring and review dashboards.",
    outcome: "Clearer insights, better prompts and faster iteration.",
    href: "/work/ai-response-evaluation",
    visual: "ai",
    image: "/portfolio/ai-evaluation-preview.png",
    categories: ["all", "ai"]
  },
  {
    title: "Slot Machine Game Experiment",
    tags: ["React", "Canvas", "State"],
    problem: "Explore browser game mechanics, probability and animation states.",
    built: "A slot-machine game prototype with state, payouts and smooth transitions.",
    outcome: "A playful test bed for clean UI state and motion.",
    href: "/work/slot-machine-experiment",
    visual: "slot",
    image: "/portfolio/slot-machine-preview.png",
    categories: ["all", "experiments"]
  },
  {
    title: "Enterprise Automation Concepts",
    tags: ["Make", "n8n", "APIs"],
    problem: "Manual processes and scattered systems create friction and errors.",
    built: "Automation concepts and flows that connect systems and reduce manual work.",
    outcome: "Faster processes, fewer errors and happier teams.",
    href: "/work/enterprise-automation-concepts",
    visual: "automation",
    image: "/portfolio/automation-flow-preview.png",
    categories: ["all", "automation"]
  }
];

export const portfolioExperience: ExperienceItem[] = [
  {
    role: "Scania AB",
    period: "Enterprise environment",
    text: "Building and improving digital solutions inside a large organization where reliability, handover and real workflows matter.",
    focus: ["Enterprise apps", "Stakeholder alignment", "Quality under constraints"]
  },
  {
    role: "Mendix development",
    period: "Low-code + pro-code",
    text: "Working with Mendix applications, custom behavior and reusable widgets where platform speed meets frontend expectations.",
    focus: ["Pluggable widgets", "Validation", "Reusable UX"]
  },
  {
    role: "Fullstack projects",
    period: "Web and tools",
    text: "Shipping websites, browser experiments and product surfaces with React, TypeScript and pragmatic backend thinking.",
    focus: ["Next.js", "APIs", "Product polish"]
  },
  {
    role: "Platform architecture focus",
    period: "Current direction",
    text: "Growing toward platform architecture by connecting systems, standardizing patterns and designing for teams who need to move faster.",
    focus: ["Architecture", "Automation", "Scalable patterns"]
  },
  {
    role: "Hackathons and experiments",
    period: "Creative edge",
    text: "Exploring AI evaluation, prompt quality, game mechanics and automation as a way to sharpen both product judgment and technical taste.",
    focus: ["AI quality", "Games", "Learning by shipping"]
  }
];

export const portfolioCaseStudies: PortfolioCaseStudy[] = [
  {
    slug: "ssk-training-club",
    title: "SSK Training Club Website",
    subtitle:
      "A live example of how a local business website can feel premium, structured and ready to convert without becoming hard to maintain.",
    client: "Södertälje SK Training Club",
    year: "2026",
    liveHref: "/ssk",
    image: "/images/hero-gym.png",
    tags: ["Next.js", "TypeScript", "Responsive UI", "Conversion flow"],
    snapshotTitle: "A live build that shows how a visitor-facing site can become a useful product surface.",
    challenge: [
      "Present a gym brand with enough quality and confidence to match the physical experience.",
      "Make the path from curiosity to membership, training passes, PT and contact obvious.",
      "Keep the content structure maintainable so the site can grow beyond a single landing page."
    ],
    solution: [
      "Moved the SSK site into its own `/ssk` route group with dedicated navigation, metadata and legacy redirects.",
      "Built a premium visual system around strong photography, sharp typography, membership CTAs and reusable content sections.",
      "Kept route-level pages for about, passes, PT, membership, opening hours and contact instead of burying everything in one scroll."
    ],
    outcomes: [
      "The SSK site now works as both a real destination and a live portfolio proof point.",
      "Visitors get a clear brand story, service structure and next action across desktop and mobile.",
      "Old SSK URLs redirect safely into the new `/ssk/...` structure."
    ],
    metrics: [
      { label: "Live routes", value: "7" },
      { label: "Legacy redirects", value: "15+" },
      { label: "Primary CTA", value: "Bli medlem" },
      { label: "Stack", value: "Next.js" }
    ],
    stackTitle: "Built with the same practical stack this portfolio uses.",
    stack: ["Next.js", "React", "TypeScript", "Global CSS", "Lucide icons", "ScrollReveal", "Route redirects"],
    clientFit: [
      {
        label: "Good fit if",
        title: "Your site undersells the real experience.",
        text: "The business is better in person than online, and visitors need a clearer path to trust, book or contact."
      },
      {
        label: "First move",
        title: "Map the visitor route before redesigning.",
        text: "Start with the pages, proof, CTAs and content model that should make the first decision easier."
      },
      {
        label: "Bring",
        title: "Current pages, offers and real objections.",
        text: "The fastest audit starts with what customers ask, where they hesitate and what you need to update often."
      }
    ]
  },
  {
    slug: "mendix-time-picker",
    title: "Mendix Custom Time Picker",
    subtitle:
      "A reusable widget pattern for turning a small UX gap into a polished, platform-friendly interaction.",
    client: "Enterprise Mendix app",
    year: "2026",
    liveHref: "/#contact",
    image: "/portfolio/mendix-time-picker-preview.png",
    visual: "time",
    tags: ["Mendix", "JavaScript", "Widget UX", "Validation"],
    snapshotTitle: "A focused component improvement that shows how low-code apps can still feel carefully designed.",
    challenge: [
      "A default time field did not match the interaction model people needed in the app.",
      "Validation and timing rules had to feel clear without forcing repeated custom logic in every use case.",
      "The widget needed to sit comfortably inside a Mendix workflow while still feeling like a modern frontend component."
    ],
    solution: [
      "Designed the picker around readable time selection, clear state and reusable behavior instead of one-off form tweaks.",
      "Kept the implementation focused on JavaScript widget logic that can travel between screens and apps.",
      "Treated validation, keyboard-friendly interaction and handover as part of the component rather than afterthoughts."
    ],
    outcomes: [
      "Teams get a cleaner time-input experience without rebuilding the same behavior repeatedly.",
      "The app can keep Mendix delivery speed while improving the quality of key interactions.",
      "The project shows the kind of low-code plus pro-code work that makes enterprise tools feel less compromised."
    ],
    metrics: [
      { label: "Platform", value: "Mendix" },
      { label: "Pattern", value: "Widget" },
      { label: "Focus", value: "UX" },
      { label: "Reuse", value: "Cross-app" }
    ],
    stackTitle: "Built around the platform while keeping the interaction reusable.",
    stack: ["Mendix", "JavaScript", "Widget API", "Validation rules", "Accessible interaction", "Reusable component logic"],
    clientFit: [
      {
        label: "Good fit if",
        title: "One small platform interaction keeps causing friction.",
        text: "The app works technically, but a widget, picker, form or validation path feels too generic or repetitive."
      },
      {
        label: "First move",
        title: "Isolate the reusable behavior.",
        text: "Define the states, rules and screens where a custom component would reduce repeated workaround code."
      },
      {
        label: "Bring",
        title: "Screenshots, validation rules and edge cases.",
        text: "The useful brief is less about a perfect spec and more about the exact moments users fight today."
      }
    ]
  },
  {
    slug: "factory-layout-react-leaflet",
    title: "Factory Layout / React Leaflet Widget",
    subtitle:
      "An interactive map surface for making complex floor plans, zones and points of interest easier to understand.",
    client: "Factory planning concept",
    year: "2026",
    liveHref: "/#contact",
    image: "/portfolio/factory-layout-preview.png",
    visual: "map",
    tags: ["React", "Leaflet", "TypeScript", "Spatial UI"],
    snapshotTitle: "A planning surface that turns static layout knowledge into something teams can explore.",
    challenge: [
      "Factory layouts are hard to scan when important zones and points live across disconnected documents.",
      "Users need both overview and detail without losing orientation inside a large physical space.",
      "The widget needs to stay flexible enough for platform embedding, custom markers and future operational data."
    ],
    solution: [
      "Structured the experience around a map canvas with visible points of interest, zones and clear interaction states.",
      "Kept the UI componentized so markers, layers and detail panels can evolve without rewriting the map foundation.",
      "Used TypeScript-friendly data shapes to make layout information easier to validate and reuse."
    ],
    outcomes: [
      "Teams get a faster way to understand locations, dependencies and layout changes.",
      "The pattern can support planning, maintenance, onboarding or operational views with the same underlying surface.",
      "The project shows how Pontus can turn a dense internal process into a focused visual tool."
    ],
    metrics: [
      { label: "Surface", value: "Map" },
      { label: "Library", value: "Leaflet" },
      { label: "Mode", value: "Interactive" },
      { label: "Use case", value: "Planning" }
    ],
    stackTitle: "Built as a reusable spatial UI layer, not a one-off static map.",
    stack: ["React", "React Leaflet", "TypeScript", "Layered markers", "Spatial data", "Reusable widget patterns"],
    clientFit: [
      {
        label: "Good fit if",
        title: "Teams need to understand places, zones or assets visually.",
        text: "The information exists, but people keep switching between static drawings, spreadsheets and tribal knowledge."
      },
      {
        label: "First move",
        title: "Prototype one useful map layer.",
        text: "Start with the smallest layer that proves navigation, markers, detail states and future data shape."
      },
      {
        label: "Bring",
        title: "A sample layout and three real user questions.",
        text: "The best planning surface starts from what someone needs to locate, compare or decide faster."
      }
    ]
  },
  {
    slug: "ai-response-evaluation",
    title: "AI Response Evaluation Hackathon",
    subtitle:
      "A practical evaluation flow for comparing AI responses with rubrics, scoring and review-friendly structure.",
    client: "AI evaluation hackathon",
    year: "2026",
    liveHref: "/#contact",
    image: "/portfolio/ai-evaluation-preview.png",
    visual: "ai",
    tags: ["Python", "LLM", "Evaluation", "Prompt quality"],
    snapshotTitle: "A quality workflow that makes AI output easier to judge, compare and improve.",
    challenge: [
      "AI responses can sound confident while still being incomplete, biased or wrong.",
      "Reviewers need a repeatable way to compare outputs instead of relying on gut feel.",
      "Prompt iteration is slow when quality signals are scattered across notes, spreadsheets and ad hoc comments."
    ],
    solution: [
      "Built the concept around explicit rubrics for correctness, usefulness, bias and clarity.",
      "Separated scoring, review and iteration so each response can be evaluated with consistent criteria.",
      "Used lightweight automation thinking to turn evaluation from a one-time hackathon task into a reusable workflow."
    ],
    outcomes: [
      "Prompt changes become easier to compare because the scoring model gives teams a common language.",
      "Weak responses are easier to diagnose, not just reject.",
      "The project shows how AI can be made practical by wrapping it in human-readable evaluation systems."
    ],
    metrics: [
      { label: "Focus", value: "Quality" },
      { label: "Signals", value: "Rubrics" },
      { label: "Loop", value: "Review" },
      { label: "Stack", value: "Python" }
    ],
    stackTitle: "Built as an evaluation pattern that can plug into future AI-assisted workflows.",
    stack: ["Python", "LLM prompts", "Evaluation rubrics", "Scoring model", "Review dashboard concepts", "Iteration logs"],
    clientFit: [
      {
        label: "Good fit if",
        title: "AI output is useful but hard to trust consistently.",
        text: "People can see potential, but nobody has a shared way to judge quality, bias, usefulness or failure modes."
      },
      {
        label: "First move",
        title: "Define the rubric before automating the workflow.",
        text: "Start with what good means, how reviewers score it and where the feedback should improve the next prompt."
      },
      {
        label: "Bring",
        title: "Real prompts, outputs and review disagreements.",
        text: "A strong evaluation flow needs examples that reveal where judgment currently gets fuzzy."
      }
    ]
  },
  {
    slug: "slot-machine-experiment",
    title: "Slot Machine Game Experiment",
    subtitle:
      "A browser game prototype used to explore state, feedback, probability and playful interface motion.",
    client: "Frontend experiment",
    year: "2026",
    liveHref: "/#contact",
    image: "/portfolio/slot-machine-preview.png",
    visual: "slot",
    tags: ["React", "Canvas", "State", "Motion"],
    snapshotTitle: "A compact interaction lab for testing timing, state and rewarding feedback loops.",
    challenge: [
      "Game UI needs immediate feedback, clear state changes and enough polish to feel intentional.",
      "Probability and payout rules should be understandable in code without making the interface feel mechanical.",
      "Animation has to support the interaction instead of hiding unclear logic."
    ],
    solution: [
      "Structured the prototype around explicit spin states, result states and payout feedback.",
      "Used a compact visual system that makes the reels, result and call-to-action easy to scan.",
      "Treated the experiment as a way to sharpen product-level interaction judgment, not just make something playful."
    ],
    outcomes: [
      "The prototype becomes a small test bed for animation timing, state machines and UI feedback.",
      "The same thinking transfers into dashboards, tools and forms where status changes need to feel clear.",
      "The project adds a more experimental edge to the portfolio without distracting from practical client work."
    ],
    metrics: [
      { label: "Mode", value: "Game" },
      { label: "Focus", value: "State" },
      { label: "Signal", value: "Feedback" },
      { label: "UI", value: "Motion" }
    ],
    stackTitle: "Built as a state and interaction experiment with reusable frontend lessons.",
    stack: ["React", "Canvas concepts", "State machine thinking", "Animation timing", "Probability rules", "Interaction feedback"],
    clientFit: [
      {
        label: "Good fit if",
        title: "Your product needs feedback that feels immediate.",
        text: "Dashboards, tools and games all benefit when state changes, rewards and errors are obvious without extra explanation."
      },
      {
        label: "First move",
        title: "Prototype the most important state loop.",
        text: "Start with one action, one response, one success state and one failure state before polishing the rest."
      },
      {
        label: "Bring",
        title: "The interaction that feels flat today.",
        text: "The fastest improvement comes from a concrete moment where users need clearer feedback or confidence."
      }
    ]
  },
  {
    slug: "enterprise-automation-concepts",
    title: "Enterprise Automation Concepts",
    subtitle:
      "A set of automation patterns for connecting forms, APIs, notifications and operational records into cleaner flows.",
    client: "Enterprise workflow concepts",
    year: "2026",
    liveHref: "/#contact",
    image: "/portfolio/automation-flow-preview.png",
    visual: "automation",
    tags: ["Make", "n8n", "APIs", "Workflow design"],
    snapshotTitle: "An operations layer that removes manual handoffs by making systems talk to each other.",
    challenge: [
      "Manual status updates and copy-paste work create delays, errors and unclear ownership.",
      "Teams often know the process they want, but the data is split between forms, APIs, tools and messages.",
      "Automation needs to be understandable enough that people trust it after launch."
    ],
    solution: [
      "Mapped common triggers, validations, records and notifications into repeatable flow patterns.",
      "Designed concepts around clear handoff points: intake, enrichment, record creation, alerts and follow-up.",
      "Kept observability and failure paths in the conversation so automation stays maintainable."
    ],
    outcomes: [
      "Teams can see where automation will save time before committing to a full build.",
      "The concepts create a bridge between business process, integration work and polished internal tools.",
      "The project strengthens the portfolio promise: Pontus can build the interface and the operational flow behind it."
    ],
    metrics: [
      { label: "Mode", value: "Flow" },
      { label: "Trigger", value: "Event" },
      { label: "Layer", value: "API" },
      { label: "Goal", value: "Less manual" }
    ],
    stackTitle: "Built around practical integration patterns that can grow into production workflows.",
    stack: ["Make", "n8n", "REST APIs", "Webhooks", "Notifications", "Operational records", "Failure paths"],
    clientFit: [
      {
        label: "Good fit if",
        title: "People keep moving the same data by hand.",
        text: "Forms, messages, spreadsheets and systems are all involved, but ownership and status still depend on manual chasing."
      },
      {
        label: "First move",
        title: "Map one trigger-to-outcome flow.",
        text: "Start with the event, validation, record update, notification and failure path before wiring everything together."
      },
      {
        label: "Bring",
        title: "A real manual handoff and the systems it touches.",
        text: "The first useful automation should remove a visible bottleneck, not hide a messy process."
      }
    ]
  }
];

export function getPortfolioCaseStudy(slug: string) {
  return portfolioCaseStudies.find((caseStudy) => caseStudy.slug === slug);
}

export const portfolioArchitecture: ArchitectureLayer[] = [
  {
    label: "01",
    title: "Interface",
    text: "A polished frontend that makes the next action obvious and keeps the system pleasant to use.",
    tools: ["Next.js", "React", "TypeScript"],
    iconKey: "interface",
    flow: ["Visitor intent", "Clear route", "Action-ready UI"],
    decisions: [
      {
        label: "Primary action",
        text: "Which visitor decision should the page make easier within the first screen?"
      },
      {
        label: "Content model",
        text: "Which sections should be data-driven so the site stays easy to update?"
      }
    ],
    risk: "A beautiful interface that hides the next step, repeats content or becomes painful to maintain.",
    proof: "Responsive routes, reusable sections, stable CTAs and copy that points to one clear action.",
    handoff: "Component map, route notes and the first backlog of page-level improvements.",
    icon: AppWindow
  },
  {
    label: "02",
    title: "Platform layer",
    text: "Mendix or custom app foundations that fit the organization instead of fighting it.",
    tools: ["Mendix", "Widgets", "Workflows"],
    iconKey: "platform",
    flow: ["Business rule", "Platform model", "Workflow state"],
    decisions: [
      {
        label: "Build boundary",
        text: "What belongs in low-code, what needs pro-code, and what should stay simple?"
      },
      {
        label: "Reuse path",
        text: "Which UI pattern, validation rule or widget should become reusable?"
      }
    ],
    risk: "Fast low-code delivery can still create rough UX, duplicated logic and unclear ownership.",
    proof: "Scoped widgets, explicit states, validation behavior and maintainable platform patterns.",
    handoff: "Widget usage notes, platform assumptions and next patterns worth standardizing.",
    icon: Box
  },
  {
    label: "03",
    title: "Integration layer",
    text: "APIs, events and automation flows that move data between systems without manual chasing.",
    tools: ["REST", "Webhooks", "n8n / Make"],
    iconKey: "integration",
    flow: ["Trigger", "Transform", "Notify or create"],
    decisions: [
      {
        label: "Source of truth",
        text: "Which system owns the record, status and customer-facing notification?"
      },
      {
        label: "Failure path",
        text: "What should happen when the API, webhook or automation step fails?"
      }
    ],
    risk: "Automation can look slick in a demo but fail quietly when data shape or ownership is unclear.",
    proof: "Mapped triggers, transformation rules, observable states and realistic fallback paths.",
    handoff: "Flow diagram, integration assumptions and a short runbook for common failures.",
    icon: PlugZap
  },
  {
    label: "04",
    title: "Data and operations",
    text: "The boring-but-critical layer: state, records, ownership, observability and maintainability.",
    tools: ["Postgres", "CRM / ERP", "Dashboards"],
    iconKey: "operations",
    flow: ["Record state", "Owner action", "Operational signal"],
    decisions: [
      {
        label: "Operational view",
        text: "What does a team need to see daily so work moves without manual chasing?"
      },
      {
        label: "Change trail",
        text: "Which notes, metrics and docs make the next iteration safer?"
      }
    ],
    risk: "The launch works, but nobody can see what changed, who owns it or what needs attention next.",
    proof: "Status surfaces, content sources, route checks, delivery notes and improvement backlog.",
    handoff: "Ownership notes, test evidence, content map and next-step backlog.",
    icon: Database
  }
];

export const portfolioProcess: ProcessStep[] = [
  {
    title: "Clarify",
    text: "We define the problem, users and constraints before anything gets overbuilt.",
    icon: Mail
  },
  {
    title: "Prototype",
    text: "I design the core workflow quickly so direction becomes visible early.",
    icon: Box
  },
  {
    title: "Build",
    text: "I build clean, scalable foundations with attention to detail.",
    icon: Code2
  },
  {
    title: "Ship",
    text: "We launch, test with real users and make sure it actually works.",
    icon: Rocket
  },
  {
    title: "Improve",
    text: "I iterate, optimize and evolve the product with your team.",
    icon: Sparkles
  }
];

export const portfolioContact: ContactLink[] = [
  {
    label: "GitHub",
    value: "tlntechno",
    href: "https://github.com/tlntechno",
    icon: GitBranch
  },
  {
    label: "LinkedIn",
    value: "/in/pontus-thelin",
    href: "https://www.linkedin.com/in/pontus-thelin/",
    icon: SquareUser
  },
  {
    label: "Email",
    value: "you@yourdomain.com",
    href: "mailto:you@yourdomain.com",
    icon: Mail
  }
];

export const heroCapabilities = [
  { label: "Client site", icon: Globe2 },
  { label: "Internal tool", icon: Wrench },
  { label: "Automation flow", icon: PlugZap },
  { label: "Mobile preview", icon: MousePointer2 }
];
