export type SidebarUserIslandProps = {
  name: string;
  department: string;
  role: string;
  avatarUrl?: string;
  collapsed: boolean;
  profileLabel: string;
  signatureLabel: string;
  manualLabel: string;
  guidesLabel: string;
  onProfile: () => void;
  onSignature: () => void;
  onManual: () => void;
  onGuides: () => void;
  onLogOut: () => void;
};
