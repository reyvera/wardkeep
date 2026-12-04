'use client';

import Link from 'next/link';
import { ArrowRight, Building2, CalendarClock, CreditCard, Landmark, ReceiptText, ShieldCheck } from 'lucide-react';

const destinations = [
  { href: '/accounts', title: 'Accounts', detail: 'Balances, institutions, and net worth', icon: Landmark },
  { href: '/transactions', title: 'Transactions', detail: 'Review, search, and categorize activity', icon: ReceiptText },
  { href: '/budget', title: 'Budget', detail: 'Monthly plan and spending pace', icon: CalendarClock },
  { href: '/debt', title: 'Debt', detail: 'Payoff plans and interest trade-offs', icon: CreditCard },
  { href: '/insurance', title: 'Policies', detail: 'Coverage, premiums, and renewals', icon: ShieldCheck },
  { href: '/recurring', title: 'Recurring bills', detail: 'Recorded upcoming household payments', icon: Building2 },
];

export default function FinancesPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="finance-section-title">Household finances</p>
        <h1 className="mt-2 text-page-title">Finances</h1>
        <p className="mt-1 text-sm text-content-secondary">
          The financial records that support your household picture.
        </p>
      </header>

      <nav aria-label="Finance workspaces">
        {destinations.map(({ href, title, detail, icon: Icon }) => (
          <Link key={href} href={href} className="finance-row group">
            <span className="finance-row-icon"><Icon size={18} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-content-primary">{title}</span>
              <span className="mt-0.5 block text-xs text-content-secondary">{detail}</span>
            </span>
            <ArrowRight size={16} className="text-content-tertiary transition-transform group-hover:translate-x-0.5" />
          </Link>
        ))}
      </nav>
    </div>
  );
}
