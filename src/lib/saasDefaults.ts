import { SaasPlan } from "../types/saas";

export const DEFAULT_SAAS_PLANS: SaasPlan[] = [
  {
    id: "starter",
    tierKey: "starter",
    name: "Starter",
    tagline: "For independent single-location gyms replacing manual registers",
    monthlyPrice: 499,
    annualPrice: 4990,
    currency: "INR",
    trialDays: 14,
    maxMembers: 200,
    maxBranches: 1,
    aiMonthlyLimit: 100,
    websiteBuilderEnabled: true,
    multiBranchEnabled: false,
    financeReportsEnabled: true,
    aiAssistantEnabled: true,
    features: [
      "Up to 200 active members & 1 gym branch",
      "Branded public gym website at /gym/your-slug",
      "Rotating QR attendance scanner & duplicate guard",
      "UPI payment proofs, receipts & renewal alerts",
      "100 monthly AI Fitness & Ops assistant credits",
    ],
    featured: false,
    active: true,
    sortOrder: 1,
  },
  {
    id: "growth",
    tierKey: "growth",
    name: "Growth",
    tagline: "For growing strength studios, trainers & multi-branch teams",
    monthlyPrice: 999,
    annualPrice: 9990,
    currency: "INR",
    trialDays: 14,
    maxMembers: 1000,
    maxBranches: 3,
    aiMonthlyLimit: 1000,
    websiteBuilderEnabled: true,
    multiBranchEnabled: true,
    financeReportsEnabled: true,
    aiAssistantEnabled: true,
    features: [
      "Up to 1,000 active members & 3 branches",
      "Custom gym website themes, gallery, offers & coupons",
      "Dedicated Trainer Portal with workout & diet splits",
      "Profit & Loss finance dashboard with expense tracking",
      "1,000 monthly AI Fitness & Business assistant credits",
    ],
    featured: true,
    active: true,
    sortOrder: 2,
  },
  {
    id: "pro",
    tierKey: "enterprise",
    name: "Pro",
    tagline: "For multi-city gym brands requiring full automation & scale",
    monthlyPrice: 1999,
    annualPrice: 19990,
    currency: "INR",
    trialDays: 14,
    maxMembers: 10000,
    maxBranches: 25,
    aiMonthlyLimit: 10000,
    websiteBuilderEnabled: true,
    multiBranchEnabled: true,
    financeReportsEnabled: true,
    aiAssistantEnabled: true,
    features: [
      "Up to 10,000 active members & 25 gym branches",
      "Consolidated multi-branch P&L & attendance reporting",
      "Role-based staff invitations & cloud JSON backups",
      "Loyalty streaks, referrals & buddy pass automation",
      "10,000 monthly AI assistant credits & priority support",
    ],
    featured: false,
    active: true,
    sortOrder: 3,
  },
];

export const SAAS_DEMO_TESTIMONIALS = [
  {
    id: "demo-1",
    quote:
      "Switching from paper attendance registers to rotating QR passes cut front-desk check-in delays and stopped expired-pass walk-ins in the first week.",
    authorName: "Rohan Deshmukh",
    role: "Founder, IronPulse Strength Club (Sample Demo Profile)",
    outcome: "42% faster renewals in 60 days",
    isDemo: true,
  },
  {
    id: "demo-2",
    quote:
      "We launched our branded website, membership plans, and UPI payment proof workflow in one evening without hiring a web agency.",
    authorName: "Meera Nair",
    role: "Co-Owner, Kinetic Core Studio (Sample Demo Profile)",
    outcome: "Zero spreadsheet reconciliation",
    isDemo: true,
  },
  {
    id: "demo-3",
    quote:
      "Our coaches assign workout splits and diet plans inside the Trainer Portal while I track profit & loss across both branches from one view.",
    authorName: "Vikramjeet Gill",
    role: "Director, Apex Barbell Collective (Sample Demo Profile)",
    outcome: "2 branches managed from 1 workspace",
    isDemo: true,
  },
];

export const SAAS_LANDING_FAQS = [
  {
    id: "saas-faq-1",
    question: "How is SaaS software billing kept separate from my gym members' payments?",
    answer:
      "Your gym's membership fees, UPI QR proofs, coupons, and member invoices stay 100% isolated inside your gym workspace and flow directly to your own payment accounts. Platform SaaS subscription billing only covers your software plan with us and is verified separately.",
  },
  {
    id: "saas-faq-2",
    question: "What happens when I register my gym during the free trial?",
    answer:
      "You create an independent gym owner account, choose a SaaS plan (starting with a 14-day trial), and run through a 5-step guided setup wizard. You immediately get your own Operations Dashboard (/admin) and public gym storefront (/gym/your-slug).",
  },
  {
    id: "saas-faq-3",
    question: "Can other gym owners or members see my financial or member data?",
    answer:
      "No. Every tenant is strictly isolated by unique gymId across database security rules and backend endpoints. Members only see their own passes and workouts, and owners only see gyms they own or staff.",
  },
  {
    id: "saas-faq-4",
    question: "How do I upgrade or pay for my SaaS subscription plan?",
    answer:
      "Inside your Gym Owner Workspace under SaaS Plan & Billing, choose Starter, Growth, or Pro (Monthly or Annual), apply any Super Admin SaaS coupon, and submit your verified payment proof or transaction reference. Platform Super Admin verifies and activates your paid period.",
  },
  {
    id: "saas-faq-5",
    question: "Can I manage multiple gym branches under one owner login?",
    answer:
      "Yes. On Growth and Pro plans, you can add new branches directly inside your Gym Owner Workspace and switch or compare consolidated P&L and attendance across all branches you own.",
  },
];
