/**
 * Developer cards on the About page.
 *
 * To add or edit a developer:
 *  1. Put a square photo (at least 400×400, .jpg/.png/.webp) in `frontend/public/team/`.
 *  2. Set `photo` to its public path, e.g. "/team/lot-los.jpg". Leave it out to show initials.
 *  3. Fill in name, role and quote (English and Khmer). Links are optional.
 */
import type { BiLabel } from "@/lib/scoreLabels";

export interface Developer {
  name: BiLabel;
  role: BiLabel;
  quote: BiLabel;
  photo?: string;
  github?: string;
  linkedin?: string;
  email?: string;
}

export const TEAM: Developer[] = [
  {
    name: { en: "Lot Los", km: "Lot Los" },
    role: { en: "Project lead · Full-stack", km: "ប្រធានគម្រោង · Full-stack" },
    quote: {
      en: "Every hour saved in finding a fire is forest that stays standing.",
      km: "រាល់ម៉ោងដែលយើងសន្សំបានក្នុងការរកភ្លើង គឺជាព្រៃដែលនៅតែរស់។",
    },
    photo: undefined, // e.g. "/team/lot-los.jpg"
    github: "https://github.com/loslot",
  },
  {
    name: { en: "Thitraksa Nu", km: "Thitraksa Nu" },
    role: { en: "Map & frontend", km: "ផែនទី និង Frontend" },
    quote: {
      en: "A good map turns data into a decision.",
      km: "ផែនទីល្អ បំប្លែងទិន្នន័យទៅជាការសម្រេចចិត្ត។",
    },
  },
  {
    name: { en: "Vandeth", km: "Vandeth" },
    role: { en: "Backend & data", km: "Backend និងទិន្នន័យ" },
    quote: {
      en: "Clean data is the quiet hero of every model.",
      km: "ទិន្នន័យស្អាត គឺជាវីរបុរសស្ងាត់ៗរបស់គំរូនីមួយៗ។",
    },
  },
  {
    name: { en: "Desorisk", km: "Desorisk" },
    role: { en: "Machine learning", km: "Machine learning" },
    quote: {
      en: "We test on a season the model has never seen — that is the honest score.",
      km: "យើងតេស្តលើរដូវដែលគំរូមិនធ្លាប់ឃើញ — នោះជាពិន្ទុពិតប្រាកដ។",
    },
  },
  {
    name: { en: "New Member", km: "New Member" },
    role: { en: "Role", km: "តួនាទី" },
    quote: {
      en: "Your quote here.",
      km: "សម្រង់សម្តីរបស់អ្នកនៅទីនេះ។",
    },
    photo: undefined, // e.g. "/team/new-member.jpg"
  },
];
