import {
  ArrowLeftRight,
  BarChart3,
  CreditCard,
  Flag,
  Landmark,
  LayoutDashboard,
  PieChart,
  Settings,
  Sparkles,
  Upload,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_MAIN: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/transacoes', label: 'Transações', icon: ArrowLeftRight },
  { href: '/contas', label: 'Contas', icon: Landmark },
  { href: '/cartoes', label: 'Cartões', icon: CreditCard },
];

export const NAV_PLANNING: NavItem[] = [
  { href: '/orcamentos', label: 'Orçamentos', icon: PieChart },
  { href: '/metas', label: 'Metas', icon: Flag },
  { href: '/relatorios', label: 'Relatórios', icon: BarChart3 },
];

export const NAV_TOOLS: NavItem[] = [
  { href: '/importar', label: 'Importar', icon: Upload },
  { href: '/assistente', label: 'Assistente', icon: Sparkles },
  { href: '/configuracoes', label: 'Configurações', icon: Settings },
];

export const ALL_NAV = [...NAV_MAIN, ...NAV_PLANNING, ...NAV_TOOLS];
