import { Home, CalendarCheck, Ticket, Users, ScanLine } from 'lucide-react';

export type StudentTab = 'home' | 'rsvp' | 'pass' | 'carpool' | 'checkin';

interface BottomNavProps {
  activeTab: StudentTab;
  onSelectTab: (tab: StudentTab) => void;
}

const NAV_ITEMS: { id: StudentTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'rsvp', label: 'RSVP', icon: CalendarCheck },
  { id: 'pass', label: 'Pass', icon: Ticket },
  { id: 'carpool', label: 'Carpool', icon: Users },
  { id: 'checkin', label: 'Check-In', icon: ScanLine },
];

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="shrink-0 bg-white border-t border-slate-200/80 px-2 pt-2 pb-2.5"
    >
      <div className="grid grid-cols-5 gap-0.5">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition cursor-pointer ${
                isActive
                  ? 'text-slate-900 bg-slate-100/80'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <Icon
                className="w-[18px] h-[18px]"
                strokeWidth={isActive ? 2.1 : 1.75}
              />
              <span
                className={`text-[10px] leading-none ${
                  isActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
