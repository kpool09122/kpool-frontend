"use client";

import type { ReactNode } from "react";
import { AdminNavigationLink } from "./AdminNavigationLink";

export const adminSectionTabListClassName = "-mb-px flex gap-1";

export function adminSectionTabClassName(active: boolean) {
  return `whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition ${
    active
      ? "border-brand-primary text-text-strong"
      : "border-transparent text-text-muted hover:border-stroke-subtle hover:text-text-strong"
  }`;
}

export function AdminSectionTabBar({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto border-b border-stroke-subtle">{children}</div>;
}

export function AdminSectionTabs({ label, tabs, activeTab }: {
  label: string;
  tabs: readonly { id: string; label: string; href: string }[];
  activeTab: string;
}) {
  return (
    <AdminSectionTabBar>
      <div aria-label={label} className={adminSectionTabListClassName} role="tablist">
        {tabs.map(tab => (
          <AdminNavigationLink
            aria-selected={activeTab === tab.id}
            className={adminSectionTabClassName(activeTab === tab.id)}
            key={tab.id}
            href={tab.href}
            role="tab"
          >
            {tab.label}
          </AdminNavigationLink>
        ))}
      </div>
    </AdminSectionTabBar>
  );
}
