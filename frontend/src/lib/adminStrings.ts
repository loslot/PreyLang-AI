/**
 * Admin dashboard text. Khmer: NEEDS REVIEW BY A NATIVE SPEAKER before the final.
 */
import type { BiLabel } from "@/lib/scoreLabels";

export const A = {
  overview: { km: "ទិដ្ឋភាពទូទៅ", en: "Overview" },
  incidents: { km: "ករណីភ្លើង", en: "Incidents" },
  alerts: { km: "ការប្រកាស", en: "Alerts" },
  reports: { km: "របាយការណ៍", en: "Reports" },
  teams: { km: "ក្រុម", en: "Teams" },
  areas: { km: "តំបន់", en: "Areas" },
  users: { km: "អ្នកប្រើ", en: "Users" },
  system: { km: "ប្រព័ន្ធ", en: "System" },
  more: { km: "ច្រើនទៀត", en: "More" },
  logout: { km: "ចាកចេញ", en: "Log out" },
  admin: { km: "អ្នកគ្រប់គ្រង", en: "Admin" },
  adminMenu: { km: "ម៉ឺនុយអ្នកគ្រប់គ្រង", en: "Admin menu" },
  question: { km: "តើយើងគួរពិនិត្យភ្លើងណាមុន?", en: "Which fire do we check first?" },

  firesToday: { km: "ភ្លើងថ្ងៃនេះ", en: "Fires today" },
  highCritical: { km: "ខ្ពស់ / ធ្ងន់ធ្ងរ", en: "High / critical" },
  waitingTeam: { km: "រង់ចាំក្រុម", en: "Waiting for a team" },
  toReview: { km: "របាយការណ៍ត្រូវពិនិត្យ", en: "Reports to review" },
  lastNasa: { km: "ទិន្នន័យ NASA ចុងក្រោយ", en: "Last NASA update" },
  imported: { km: "បាននាំចូល", en: "imported" },
  forDay: { km: "សម្រាប់", en: "for" },

  liveActivity: { km: "សកម្មភាពថ្មីៗ", en: "Live activity" },
  noActivity: { km: "មិនទាន់មានសកម្មភាពទេ", en: "No activity yet" },
  firesPerDay: { km: "ភ្លើងក្នុងមួយថ្ងៃ", en: "Fires per day" },
  firesByArea: { km: "ភ្លើងតាមតំបន់ការពារ", en: "Fires by protected area" },
  byStatus: { km: "ករណីតាមស្ថានភាព", en: "Incidents by status" },
  last7: { km: "៧ ថ្ងៃចុងក្រោយ", en: "last 7 days" },
  chartsHidden: { km: "គ្មានទិន្នន័យសម្រាប់គំនូសតាង", en: "No data for charts yet" },
  exportExcel: { km: "ទាញយក Excel", en: "Download Excel" },

  workflow: { km: "ជំហានការងារ", en: "Workflow" },
  stepAssign: { km: "ចាត់ក្រុម", en: "Assign team" },
  stepApprove: { km: "អនុម័តការប្រកាស", en: "Approve alert" },
  stepSend: { km: "ផ្ញើ Telegram", en: "Send Telegram" },
  stepReview: { km: "ពិនិត្យរបាយការណ៍", en: "Review report" },
  stepClose: { km: "បិទករណី", en: "Close" },
  chooseTeam: { km: "ជ្រើសក្រុម", en: "Choose a team" },
  noTeams: { km: "មិនទាន់មានក្រុម — បន្ថែមក្នុង ក្រុម", en: "No teams yet — add one in Teams" },
  assign: { km: "ចាត់", en: "Assign" },
  draftAlert: { km: "ព្រាងការប្រកាស", en: "Draft alert" },
  approve: { km: "អនុម័ត", en: "Approve" },
  send: { km: "ផ្ញើ", en: "Send" },
  markReviewed: { km: "សម្គាល់ថាបានពិនិត្យ", en: "Mark reviewed" },
  close: { km: "បិទករណី", en: "Close incident" },
  reopen: { km: "បើកឡើងវិញ", en: "Reopen" },
  waitingReport: { km: "កំពុងរង់ចាំរបាយការណ៍ពីក្រុម", en: "Waiting for a report from the team" },
  confirmSend: {
    km: "ផ្ញើការប្រកាសនេះទៅឆានែល Telegram មែនទេ? មិនអាចដកវិញបានទេ។",
    en: "Send this alert to the Telegram channel? This cannot be undone.",
  },
  done: { km: "រួចរាល់", en: "Done" },

  status_new: { km: "ថ្មី", en: "New" },
  status_assigned: { km: "បានចាត់ក្រុម", en: "Team assigned" },
  status_alerted: { km: "បានប្រកាស", en: "Alert sent" },
  status_reviewing: { km: "កំពុងពិនិត្យ", en: "Reviewing" },
  status_closed: { km: "បានបិទ", en: "Closed" },

  noArea: { km: "ក្រៅតំបន់ការពារ", en: "Outside protected areas" },
  search: { km: "ស្វែងរក", en: "Search" },
  block: { km: "បិទសិទ្ធិ", en: "Block" },
  unblock: { km: "បើកសិទ្ធិ", en: "Unblock" },
  blocked: { km: "បានបិទសិទ្ធិ", en: "Blocked" },
  active: { km: "សកម្ម", en: "Active" },
  you: { km: "អ្នក", en: "you" },
} satisfies Record<string, BiLabel>;

export const STATUS_ORDER = ["new", "assigned", "alerted", "reviewing", "closed"] as const;

export function statusLabel(s: string): BiLabel {
  return (A as Record<string, BiLabel>)[`status_${s}`] ?? { km: s, en: s };
}

/** Plain wording for activity events. */
export const ACTIVITY_LABELS: Record<string, BiLabel> = {
  import_ok: { km: "បាននាំចូលទិន្នន័យ NASA", en: "NASA data imported" },
  import_error: { km: "ការនាំចូលបរាជ័យ", en: "Import failed" },
  import_running: { km: "កំពុងនាំចូល", en: "Import running" },
  report_received: { km: "បានទទួលរបាយការណ៍", en: "Field report received" },
  report_reviewed: { km: "បានពិនិត្យរបាយការណ៍", en: "Report reviewed" },
  report_deleted: { km: "បានលុបរបាយការណ៍", en: "Report deleted" },
  alert_drafted: { km: "បានព្រាងការប្រកាស", en: "Alert drafted" },
  alert_approved: { km: "បានអនុម័តការប្រកាស", en: "Alert approved" },
  alert_sent: { km: "បានផ្ញើទៅ Telegram", en: "Sent to Telegram" },
  alert_discarded: { km: "បានបោះបង់ការប្រកាស", en: "Alert discarded" },
  team_assigned: { km: "បានចាត់ក្រុម", en: "Team assigned" },
  team_created: { km: "បានបង្កើតក្រុម", en: "Team created" },
  team_updated: { km: "បានកែក្រុម", en: "Team updated" },
  incident_closed: { km: "បានបិទករណី", en: "Incident closed" },
  incident_new: { km: "បានបើកករណីឡើងវិញ", en: "Incident reopened" },
  incident_reviewing: { km: "កំពុងពិនិត្យករណី", en: "Incident in review" },
  incident_assigned: { km: "ករណីបានចាត់", en: "Incident assigned" },
  incident_alerted: { km: "ករណីបានប្រកាស", en: "Incident alerted" },
  user_blocked: { km: "បានបិទសិទ្ធិអ្នកប្រើ", en: "User blocked" },
  user_unblocked: { km: "បានបើកសិទ្ធិអ្នកប្រើ", en: "User unblocked" },
  account_locked: { km: "គណនីត្រូវបានចាក់សោ ១៥ នាទី", en: "Account locked for 15 minutes" },
  account_deleted: { km: "គណនីត្រូវបានលុប", en: "Account deleted" },
  export: { km: "បានទាញយក Excel", en: "Excel exported" },
};
