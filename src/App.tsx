import React, { useState, useEffect, useCallback } from 'react';
import {
  UnifiedData,
  loadUnifiedData,
  refreshLiveData,
  fmt,
  fmtDate
} from './services/rwData';
import {
  ExplorerView,
  ExplorerTab,
  ExplorerFilters,
  SheetState
} from './components/ExplorerView';
import { EcosystemView } from './components/EcosystemView';
import { LineageView } from './components/LineageView';
import { ThreatBlogsView } from './components/ThreatBlogsView';
import { FieldGuideDrawer, DrawerCardItem } from './components/FieldGuideDrawer';
import {
  exportFullWorkbookXlsx,
  exportVictimsCsv,
  exportGroupsCsv,
  exportBreachesCsv
} from './services/exportData';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator
} from '@/components/ui/dropdown-menu';
import {
  Compass,
  LayoutGrid,
  Database,
  TrendingUp,
  GitFork,
  Sun,
  Moon,
  AlertCircle,
  Building2,
  RefreshCw,
  Download,
  FileSpreadsheet,
  FileText,
  Newspaper
} from 'lucide-react';

type MainView = 'explore' | 'compare' | 'groups' | 'victims' | 'breaches' | 'blogs' | 'ecosystem' | 'lineage';

export function App() {
  const [data, setData] = useState<UnifiedData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('rw_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore
    }
    return 'light';
  });

  const [view, setView] = useState<MainView>('explore');
  const [filters, setFilters] = useState<ExplorerFilters>({
    group: null,
    sector: null,
    country: null,
    period: 'all',
    fromYm: null,
    toYm: null,
    q: '',
    breachOnly: false
  });

  // Explorer bottom sheet state
  const [sheet, setSheet] = useState<SheetState>(null);

  // Field-Guide right-hand drawer stack
  const [drawerStack, setDrawerStack] = useState<DrawerCardItem[]>([]);

  // Global tooltip state
  const [tip, setTip] = useState<{ visible: boolean; html: string; x: number; y: number }>({
    visible: false,
    html: '',
    x: 0,
    y: 0
  });

  // Apply theme to document.documentElement (.dark for shadcn + data-theme for custom tokens)
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('rw_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Load and inflate snapshot on mount
  useEffect(() => {
    let cancelled = false;
    loadUnifiedData()
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || String(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRefreshLive = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshNotice(null);
    try {
      const fresh = await refreshLiveData();
      setData(fresh);
    } catch (err: any) {
      setRefreshNotice(err?.message || 'Live feed refresh unavailable right now.');
    } finally {
      setRefreshing(false);
    }
  }, [refreshing]);

  const handleExport = useCallback(
    (kind: 'xlsx' | 'victims' | 'groups' | 'breaches') => {
      if (!data || exporting) return;
      setExporting(true);
      setRefreshNotice(null);
      window.setTimeout(() => {
        try {
          if (kind === 'xlsx') exportFullWorkbookXlsx(data);
          else if (kind === 'victims') exportVictimsCsv(data);
          else if (kind === 'groups') exportGroupsCsv(data);
          else exportBreachesCsv(data);
        } catch (err: any) {
          setRefreshNotice(err?.message || 'Export failed.');
        } finally {
          setExporting(false);
        }
      }, 20);
    },
    [data, exporting]
  );

  const showTip = useCallback((ev: React.MouseEvent, html: string) => {
    const pad = 14;
    const x = Math.min(window.innerWidth - 270, ev.clientX + pad);
    const y = Math.min(window.innerHeight - 90, ev.clientY + pad);
    setTip({ visible: true, html, x, y });
  }, []);

  const moveTip = useCallback((ev: React.MouseEvent) => {
    const pad = 14;
    const x = Math.min(window.innerWidth - 270, ev.clientX + pad);
    const y = Math.min(window.innerHeight - 90, ev.clientY + pad);
    setTip((prev) => (prev.visible ? { ...prev, x, y } : prev));
  }, []);

  const hideTip = useCallback(() => {
    setTip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
  }, []);

  const handleOpenCard = useCallback((item: DrawerCardItem) => {
    setDrawerStack((prev) => [...prev, item]);
  }, []);

  const handleDrawerBack = useCallback(() => {
    setDrawerStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : []));
  }, []);

  const handleDrawerClose = useCallback(() => {
    setDrawerStack([]);
  }, []);

  const handleExploreGroup = useCallback((groupName: string) => {
    setDrawerStack([]);
    setFilters({
      group: groupName,
      sector: null,
      country: null,
      period: 'all',
      fromYm: null,
      toYm: null,
      q: '',
      breachOnly: false
    });
    setView('explore');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleExploreVictim = useCallback((victimTitle: string, groupName?: string) => {
    setDrawerStack([]);
    setFilters({
      group: groupName || null,
      sector: null,
      country: null,
      period: 'all',
      fromYm: null,
      toYm: null,
      q: victimTitle,
      breachOnly: false
    });
    setView('victims');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenFieldGuideGroup = useCallback(
    (groupName: string, targetSuite: 'ecosystem' | 'lineage') => {
      setView(targetSuite);
      setDrawerStack([{ type: 'group', name: groupName }]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-background">
        <Alert variant="destructive" className="max-w-lg">
          <AlertCircle className="size-4" />
          <AlertDescription>
            <strong>Error loading intelligence snapshot:</strong> {error}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!data) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 bg-background"
        role="status"
        aria-live="polite"
      >
        <div className="flex flex-col items-center gap-2 text-center">
          <img
            src="/lethaldfir-logo.svg"
            alt="LethalDFIR"
            className="size-10 rounded-xl shadow-md animate-pulse"
          />
          <div className="font-heading font-semibold text-base">
            Unpacking ransomware intelligence snapshot…
          </div>
          <div className="text-xs text-muted-foreground">
            Decompressing victim, group &amp; breach archives
          </div>
        </div>
        <div className="w-full max-w-md space-y-2">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-4/5 mx-auto" />
        </div>
      </div>
    );
  }

  const isExplorerSuite =
    view === 'explore' ||
    view === 'compare' ||
    view === 'groups' ||
    view === 'victims' ||
    view === 'breaches';

  return (
    <TooltipProvider>
      {/* TOP NAVIGATION BAR */}
      <header className="sticky top-0 z-50 bg-card/90 backdrop-blur-md border-b">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-2 lg:py-0 lg:h-14 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          <a
            href="#explore"
            className="flex items-center gap-2 font-heading font-bold text-base tracking-tight text-foreground whitespace-nowrap"
            onClick={(e) => {
              e.preventDefault();
              setView('explore');
            }}
          >
            <img
              src="/lethaldfir-logo.svg"
              alt="LethalDFIR"
              className="size-7 rounded-md shadow-xs shrink-0"
            />
            <span>LethalDFIR</span>
            <span className="hidden xl:inline font-sans font-medium text-xs text-muted-foreground pl-2 border-l">
              Ransomware Intelligence
            </span>
          </a>

          <div className="flex items-center gap-1.5 sm:gap-2 lg:order-3">
            <Badge
              variant="outline"
              className="hidden sm:inline-flex gap-1.5 py-1 px-2.5 text-xs font-normal text-muted-foreground tabular-nums"
              title="Latest snapshot timestamp"
            >
              <span>
                As of {fmtDate(data.asOfDate)} · {fmt(data.victims.length)} victims
              </span>
            </Badge>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 px-2.5 text-xs whitespace-nowrap shrink-0"
              title="Fetch latest live feeds from ransomware.live & HaveIBeenPwned"
              onClick={handleRefreshLive}
              disabled={refreshing}
            >
              <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">{refreshing ? 'Updating…' : 'Sync Live'}</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 px-2.5 text-xs whitespace-nowrap shrink-0"
                    title="Export full dataset as Excel (.xlsx) or CSV"
                    disabled={exporting}
                  />
                }
              >
                <Download className={`size-3.5 ${exporting ? 'animate-pulse' : ''}`} />
                <span className="hidden md:inline">{exporting ? 'Exporting…' : 'Export'}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem onClick={() => handleExport('xlsx')}>
                  <FileSpreadsheet className="size-4 text-emerald-600" />
                  <div className="flex flex-col">
                    <span className="font-medium text-xs">Full Excel Workbook (.xlsx)</span>
                    <span className="text-[11px] text-muted-foreground">
                      Victims, Groups &amp; Breaches tabs
                    </span>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => handleExport('victims')}>
                  <FileText className="size-4 text-muted-foreground" />
                  <span className="text-xs">Victims CSV ({fmt(data.victims.length)})</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleExport('groups')}>
                  <FileText className="size-4 text-muted-foreground" />
                  <span className="text-xs">Groups CSV ({fmt(data.groups.length)})</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleExport('breaches')}>
                  <FileText className="size-4 text-muted-foreground" />
                  <span className="text-xs">Data Breaches CSV ({fmt(data.breaches.length)})</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="outline"
              size="icon-sm"
              className="sm:size-8"
              title="Toggle light / dark theme"
              aria-label="Toggle theme"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>
          </div>

          <nav
            className="w-full lg:w-auto lg:order-2 flex items-center gap-1 bg-muted p-1 rounded-xl border overflow-x-auto no-scrollbar"
            role="tablist"
            aria-label="Primary navigation"
          >
            <Button
              variant={view === 'explore' || view === 'compare' ? 'default' : 'ghost'}
              size="sm"
              className="gap-1.5 shrink-0 px-2.5 text-xs sm:text-[0.8rem]"
              onClick={() => {
                setDrawerStack([]);
                setView('explore');
              }}
            >
              <Compass className="size-3.5" />
              <span>Explore</span>
            </Button>

            <Button
              variant={view === 'groups' ? 'default' : 'ghost'}
              size="sm"
              className="gap-1.5 shrink-0 px-2.5 text-xs sm:text-[0.8rem]"
              onClick={() => {
                setDrawerStack([]);
                setView('groups');
              }}
            >
              <LayoutGrid className="size-3.5" />
              <span>Groups</span>
              <Badge
                variant={view === 'groups' ? 'secondary' : 'outline'}
                className="hidden md:inline-flex text-[10px] h-4 px-1.5"
              >
                {fmt(data.groups.length)}
              </Badge>
            </Button>

            <Button
              variant={view === 'victims' ? 'default' : 'ghost'}
              size="sm"
              className="gap-1.5 shrink-0 px-2.5 text-xs sm:text-[0.8rem]"
              onClick={() => {
                setDrawerStack([]);
                setView('victims');
              }}
            >
              <Building2 className="size-3.5" />
              <span>Victims</span>
              <Badge
                variant={view === 'victims' ? 'secondary' : 'outline'}
                className="hidden md:inline-flex text-[10px] h-4 px-1.5"
              >
                {fmt(data.victims.length)}
              </Badge>
            </Button>

            <Button
              variant={view === 'breaches' ? 'default' : 'ghost'}
              size="sm"
              className="gap-1.5 shrink-0 px-2.5 text-xs sm:text-[0.8rem]"
              onClick={() => {
                setDrawerStack([]);
                setView('breaches');
              }}
            >
              <Database className="size-3.5" />
              <span>Breaches</span>
              <Badge
                variant={view === 'breaches' ? 'secondary' : 'outline'}
                className="hidden md:inline-flex text-[10px] h-4 px-1.5"
              >
                {fmt(data.breaches.length)}
              </Badge>
            </Button>

            <Button
              variant={view === 'blogs' ? 'default' : 'ghost'}
              size="sm"
              className="gap-1.5 shrink-0 px-2.5 text-xs sm:text-[0.8rem]"
              onClick={() => {
                setSheet(null);
                setDrawerStack([]);
                setView('blogs');
              }}
            >
              <Newspaper className="size-3.5" />
              <span>Blogs</span>
            </Button>

            <Button
              variant={view === 'ecosystem' ? 'default' : 'ghost'}
              size="sm"
              className="gap-1.5 shrink-0 px-2.5 text-xs sm:text-[0.8rem]"
              onClick={() => {
                setSheet(null);
                setView('ecosystem');
              }}
            >
              <TrendingUp className="size-3.5" />
              <span>Ecosystem</span>
            </Button>

            <Button
              variant={view === 'lineage' ? 'default' : 'ghost'}
              size="sm"
              className="gap-1.5 shrink-0 px-2.5 text-xs sm:text-[0.8rem]"
              onClick={() => {
                setSheet(null);
                setView('lineage');
              }}
            >
              <GitFork className="size-3.5" />
              <span>Lineage</span>
              <Badge
                variant={view === 'lineage' ? 'secondary' : 'outline'}
                className="hidden md:inline-flex text-[10px] h-4 px-1.5"
              >
                {fmt(data.MULTI.length)}
              </Badge>
            </Button>
          </nav>
        </div>
      </header>

      {refreshNotice && (
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 pt-3">
          <Alert variant="destructive" className="py-2 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <AlertCircle className="size-4 shrink-0" />
              <AlertDescription>{refreshNotice}</AlertDescription>
            </div>
            <Button variant="ghost" size="xs" onClick={() => setRefreshNotice(null)}>
              Dismiss
            </Button>
          </Alert>
        </div>
      )}

      {/* ACTIVE VIEW SUITE */}
      {isExplorerSuite && (
        <ExplorerView
          data={data}
          activeTab={view as ExplorerTab}
          onChangeTab={(t) => setView(t)}
          filters={filters}
          onChangeFilters={setFilters}
          sheet={sheet}
          onChangeSheet={setSheet}
          onOpenFieldGuideGroup={handleOpenFieldGuideGroup}
          showTip={showTip}
          moveTip={moveTip}
          hideTip={hideTip}
        />
      )}

      {view === 'ecosystem' && (
        <EcosystemView
          data={data}
          onOpenCard={handleOpenCard}
          showTip={showTip}
          moveTip={moveTip}
          hideTip={hideTip}
        />
      )}

      {view === 'blogs' && (
        <main className="max-w-[1440px] mx-auto px-3 sm:px-5 py-5">
          <ThreatBlogsView
            onExploreGroup={handleExploreGroup}
            onExploreVictim={handleExploreVictim}
          />
        </main>
      )}

      {view === 'lineage' && (
        <LineageView
          data={data}
          onOpenCard={handleOpenCard}
          showTip={showTip}
          moveTip={moveTip}
          hideTip={hideTip}
        />
      )}

      {/* FIELD-GUIDE RIGHT DRAWER (for Ecosystem & Lineage) */}
      <FieldGuideDrawer
        data={data}
        stack={drawerStack}
        onPush={handleOpenCard}
        onBack={handleDrawerBack}
        onClose={handleDrawerClose}
        onExploreGroup={handleExploreGroup}
        showTip={showTip}
        moveTip={moveTip}
        hideTip={hideTip}
      />

      {/* SHARED FLOATING TOOLTIP */}
      <div
        id="tip"
        role="tooltip"
        style={{
          opacity: tip.visible ? 1 : 0,
          left: `${tip.x}px`,
          top: `${tip.y}px`
        }}
        dangerouslySetInnerHTML={{ __html: tip.html }}
      />
    </TooltipProvider>
  );
}

export default App;
