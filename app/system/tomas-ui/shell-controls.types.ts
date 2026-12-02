import type { Lang } from "../i18n";

export type NavTruncatedLabelProps = {
  text: string;
};

export type TopbarNotificationRow = {
  key: string;
  title: string;
  detail: string;
  time: string;
  isRead: boolean;
  isMaterial: boolean;
};

export type TopbarIslandProps = {
  sidebarCollapsed: boolean;
  toggleLabel: string;
  onToggleSidebar: () => void;
  language: Lang;
  languages: readonly Lang[];
  languageLabel: string;
  onLanguageChange: (lang: Lang) => void;
  helpLabel: string;
  manualLabel: string;
  guidesLabel: string;
  copyLinkLabel: string;
  reportProblemLabel: string;
  issuesLabel: string;
  downloadsLabel?: string;
  onOpenManual: () => void;
  onOpenGuides: () => void;
  onCopyLink: () => void;
  onReportProblem: () => void;
  onOpenIssues: () => void;
  onOpenDownloads?: () => void;
  notificationsLabel: string;
  unreadCount: number;
  unreadLabel: string;
  markAllReadLabel: string;
  emptyNotificationsLabel: string;
  notifications: TopbarNotificationRow[];
  onOpenNotifications: () => void;
  onMarkAllRead: () => void;
  onSelectNotification: (key: string) => void;
};
