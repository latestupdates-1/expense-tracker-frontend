export interface LandingNavItem {
  id: "features" | "how-it-works" | "faq";
  label: string;
}

export const LANDING_NAV_ITEMS: ReadonlyArray<LandingNavItem> = [
  { id: "features", label: "Features" },
  { id: "how-it-works", label: "How it works" },
  { id: "faq", label: "FAQ" },
];

export interface FaqItem {
  question: string;
  answer: string;
}

/** Rendered in the FAQ section and mirrored in the FAQPage JSON-LD. */
export const FAQ_ITEMS: ReadonlyArray<FaqItem> = [
  {
    question: "What can I track?",
    answer:
      "Your income and expenses. Each entry has an amount, a date, a description and an optional category.",
  },
  {
    question: "Can I organise my spending into categories?",
    answer:
      "Yes. Use the default categories or create your own, and rename or delete them any time. If you delete a category, your transactions stay and become uncategorised.",
  },
  {
    question: "What do the reports show?",
    answer:
      "Income, expenses and net cash flow for each month of a year, plus a breakdown of your spending by category.",
  },
  {
    question: "Can I export my data?",
    answer:
      "Yes. You can download monthly and yearly reports as a PDF, or export your data as a CSV file.",
  },
  {
    question: "Can I add many transactions at once?",
    answer:
      "Yes. You can enter up to 50 transactions in one go and save them together.",
  },
  {
    question: "Does it connect to my bank?",
    answer:
      "Not at the moment. You record your own transactions, which keeps you in control of exactly what's tracked.",
  },
  {
    question: "Which currency does it use?",
    answer:
      "Amounts are shown in a single currency set for the app. Multiple currencies aren't supported yet.",
  },
  {
    question: "Who can see my data?",
    answer: "Only you, when signed in to your account.",
  },
];
