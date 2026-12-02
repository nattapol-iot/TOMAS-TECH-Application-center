export type SidebarUserIslandProps = {
  name: string;
  department: string;
  role: string;
  avatarUrl?: string;
  collapsed: boolean;
  profileLabel: string;
  signatureLabel: string;
  onProfile: () => void;
  onSignature: () => void;
  onLogOut: () => void;
};
