import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Menu, Moon, Search, Settings, Sun } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { formatINR, getInitials } from '../../lib/format';
import { searchService } from '../../lib/services';

export const Navbar = ({ onOpenMobileNav }) => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [queryText, setQueryText] = useState('');
  const [results, setResults] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const searchRef = useRef(null);

  useEffect(() => {
    const trimmed = queryText.trim();
    if (!trimmed) {
      setResults(null);
      return undefined;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await searchService.search(trimmed);
        setResults(res.data);
        setSearchOpen(true);
      } catch {
        setResults(null);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [queryText]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectResult = (path, id) => {
    setSearchOpen(false);
    setQueryText('');
    navigate(`${path}?open=${id}`);
  };

  const hasResults =
    results &&
    (results.accounts?.length > 0 ||
      results.contacts?.length > 0 ||
      results.leads?.length > 0 ||
      results.deals?.length > 0);

  return (
    <header className="sticky top-3 z-20 mx-auto w-full max-w-7xl px-4 sm:px-6">
      <div className="fp-elevated flex items-center justify-between gap-3 rounded-full px-3 sm:px-4 py-2">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation menu"
            className="md:hidden rounded-full p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <Menu className="h-4 w-4" />
          </button>

          {/* Global Search */}
          <div ref={searchRef} className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              onFocus={() => results && setSearchOpen(true)}
              placeholder="Search accounts, contacts, leads, deals..."
              aria-label="Global CRM search"
              className="h-9 w-full rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] pl-9 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />

            {searchOpen && queryText.trim() && (
              <div className="fp-elevated absolute left-0 right-0 top-11 z-40 max-h-80 overflow-y-auto p-2">
                {!hasResults ? (
                  <p className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                    No matching records found.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {results.accounts?.length > 0 && (
                      <div>
                        <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Accounts
                        </p>
                        {results.accounts.map((acc) => (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => handleSelectResult('/accounts', acc.id)}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-[var(--bg-subtle)] cursor-pointer"
                          >
                            <span className="font-medium text-[var(--text-primary)]">{acc.name}</span>
                            <span className="text-xs text-[var(--text-muted)]">{acc.industry || acc.domain || 'Account'}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {results.contacts?.length > 0 && (
                      <div>
                        <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Contacts
                        </p>
                        {results.contacts.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => handleSelectResult('/contacts', c.id)}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-[var(--bg-subtle)] cursor-pointer"
                          >
                            <span className="font-medium text-[var(--text-primary)]">{c.name}</span>
                            <span className="text-xs text-[var(--text-muted)]">{c.company || c.email}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {results.leads?.length > 0 && (
                      <div>
                        <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Leads
                        </p>
                        {results.leads.map((l) => (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => handleSelectResult('/leads', l.id)}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-[var(--bg-subtle)] cursor-pointer"
                          >
                            <span className="font-medium text-[var(--text-primary)]">
                              {l.name} ({l.company})
                            </span>
                            <span className="text-xs font-medium text-[var(--accent)]">
                              {formatINR(l.value_paise)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {results.deals?.length > 0 && (
                      <div>
                        <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Deals
                        </p>
                        {results.deals.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => handleSelectResult('/pipeline', d.id)}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-[var(--bg-subtle)] cursor-pointer"
                          >
                            <span className="font-medium text-[var(--text-primary)]">
                              {d.title} ({d.stage})
                            </span>
                            <span className="text-xs font-medium text-[var(--accent)]">
                              {formatINR(d.value_paise)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Utility Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle Light or Dark mode"
            className="rounded-full p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Profile Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((v) => !v);
              }}
              aria-label="Profile menu"
              className="flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] py-1 pl-1 pr-2.5 text-sm hover:border-[var(--border-strong)] cursor-pointer"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent)] text-xs font-semibold text-[var(--accent-foreground)]">
                {getInitials(user?.name)}
              </span>
              <span className="hidden sm:inline max-w-28 truncate font-medium text-[var(--text-primary)]">
                {user?.name}
              </span>
            </button>

            {profileOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setProfileOpen(false)} />
                <div className="fp-elevated absolute right-0 z-40 mt-2 w-56 p-2">
                  <div className="border-b border-[var(--border-subtle)] px-3 py-2">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {user?.name}
                    </p>
                    <p className="truncate text-xs text-[var(--text-muted)]">{user?.email}</p>
                  </div>
                  <div className="mt-1 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/settings');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      <Settings className="h-4 w-4 text-[var(--text-muted)]" />
                      Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        logout();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign Out
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
