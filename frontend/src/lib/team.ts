/**
 * Developer cards on the About page.
 *
 * To add or edit a developer:
 *  1. Put a square photo (at least 400×400, .jpg/.png/.webp) in `frontend/public/team/`.
 *  2. Set `photo` to its public path, e.g. "/team/lot-los.jpg". Leave it out to show initials.
 *  3. Fill in name, role and a one-line description of what they did (English and Khmer). Links are optional.
 */
import type { BiLabel } from "@/lib/scoreLabels";

export interface Developer {
  name: BiLabel;
  role: BiLabel;
  /** One line under the role: what this person built. */
  bio: BiLabel;
  photo?: string;
  github?: string;
  linkedin?: string;
  email?: string;
}

export const TEAM: Developer[] = [
  {
    name: { en: "LOT Los", km: "LOT Los" },
    role: { en: "Machine learning · Backend developer", km: "Machine learning · អ្នកអភិវឌ្ឍ Backend" },
    bio: {
      en: "Built the fire-risk model and the API that ranks every fire.",
      km: "បង្កើតគំរូវាយតម្លៃហានិភ័យភ្លើង និង API ដែលតម្រៀបភ្លើងនីមួយៗ។",
    },
    photo: "/team/lot-los.jpg",
    github: "https://github.com/loslot",
  },
  {
    name: { en: "PHORN Thitraksa", km: "PHORN Thitraksa" },
    role: { en: "Frontend developer", km: "អ្នកអភិវឌ្ឍ Frontend" },
    bio: {
      en: "Built the live map, dashboards and the pages rangers use every day.",
      km: "បង្កើតផែនទីផ្ទាល់ ផ្ទាំងគ្រប់គ្រង និងទំព័រដែលអ្នកការពារព្រៃប្រើរៀងរាល់ថ្ងៃ។",
    },
    photo: "/team/phorn-thitraksa.jpg",
  },
  {
    name: { en: "LOEUN Vandeth", km: "LOEUN Vandeth" },
    role: { en: "Frontend developer · UX/UI Design", km: "អ្នកអភិវឌ្ឍ Frontend · រចនា UX/UI" },
    bio: {
      en: "Designed the look and flow so every screen reads in one glance.",
      km: "រចនារូបរាង និងលំហូរ ដើម្បីឲ្យអេក្រង់នីមួយៗយល់បានក្នុងមួយភ្លែត។",
    },
    photo: "/team/loeun-vandeth.jpg",
  },
  {
    name: { en: "SEN Piseth", km: "SEN Piseth" },
    role: { en: "Mini App · Chat bot", km: "Mini App · Chat bot" },
    bio: {
      en: "Built the Telegram Mini App and chat bot that send fire alerts.",
      km: "បង្កើត Telegram Mini App និង Chat bot ដែលផ្ញើការជូនដំណឹងភ្លើង។",
    },
    photo: "/team/sen-piseth.jpg",
  },
  {
    name: { en: "NEAM Sovankimheng", km: "NEAM Sovankimheng" },
    role: { en: "Documentation", km: "ឯកសារ" },
    bio: {
      en: "Wrote the project documents, report and user guides.",
      km: "សរសេរឯកសារគម្រោង របាយការណ៍ និងសៀវភៅណែនាំអ្នកប្រើ។",
    },
    photo: undefined, // add "/team/neam-sovankimheng.jpg" once the photo is in public/team/
  },
];
