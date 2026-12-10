import React, { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useApp } from "../../context/AppContext";
import {
  exportCrmExpertisesXLS,
  exportOrganizationsXLS,
  exportTasksXLS,
} from "../../lib/export-xls";
import { exportTasksCSV } from "../../lib/export-csv";
import { exportTaskAnalyticsReportPDF } from "../../lib/export-pdf";
import { getVisibleConfigItems } from "../../lib/ui-config";
import {
  buildExpertiseUnifiedRows,
  resolveExpertiseDeadlineIndicator,
} from "../../lib/expertise-unified";
import {
  EXPERTISE_STATUS_OPTIONS,
  EXPERTISE_TYPE_OPTIONS,
  getExpertiseTypeLabel,
} from "../../lib/expertise-draft";
import { ExpertiseMonthlyWorkloadChart } from "../expertises/ExpertiseMonthlyWorkloadChart";
import { TableColumnsConfigModal } from "../settings/TableColumnsConfigModal";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  Clock3,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FileWarning,
  Filter,
  FolderX,
  LayoutDashboard,
  Moon,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  TrendingUp,
  Users,
} from "lucide-react";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import {
  formatGlassyCount,
  GlassyCounter,
  GlassyDialog,
  GlassyDock,
  GlassyDonutChart,
  GlassyLegend,
  GlassyLineChart,
  GlassyMetric,
  GlassyPanel,
  GlassyQuickSearch,
  GlassyStackChart,
  GlassyStatusBadge,
  glassyDashboardStyles,
  useReducedMotionPref,
  useWorkspaceTheme,
  type GlassyCountFormat,
  type GlassyViewDef,
} from "../ui/glassy-dashboard";

type ReportViewId =
  | "summary"
  | "trends"
  | "opos"
  | "expertises"
  | "expirations"
  | "workload";

type ComparisonPeriod = "year" | "half_year" | "quarter" | "month";

const PERIOD_OPTIONS: { id: ComparisonPeriod; label: string; sublabel: string }[] = [
  { id: "year", label: "Год", sublabel: "12 мес." },
  { id: "half_year", label: "Полгода", sublabel: "6 мес." },
  { id: "quarter", label: "Квартал", sublabel: "3 мес." },
  { id: "month", label: "Месяц", sublabel: "4 нед." },
];

const MONTH_SHORT_RU = [
  "Янв",
  "Фев",
  "Мар",
  "Апр",
  "Май",
  "Июн",
  "Июл",
  "Авг",
  "Сен",
  "Окт",
  "Ноя",
  "Дек",
];

const REPORT_VIEWS: readonly GlassyViewDef<ReportViewId>[] = [
  {
    id: "summary",
    label: "Сводная статистика",
    short: "Сводка",
    icon: LayoutDashboard,
    description: "Ключевые показатели 116-ФЗ, просрочки и организации без документов.",
    prompt: "Показать сводку по рискам и просрочкам",
  },
  {
    id: "trends",
    label: "Сравнительная аналитика",
    short: "Аналитика",
    icon: TrendingUp,
    description: "Сравнительные диаграммы документов, ЭПБ и задач за выбранный период.",
    prompt: "Сравнить показатели: год, полгода, квартал, месяц",
  },
  {
    id: "opos",
    label: "Реестр ОПО",
    short: "ОПО",
    icon: ShieldCheck,
    description: "Сводный реестр опасных производственных объектов I–IV классов.",
    prompt: "Открыть реестр опасных производственных объектов",
  },
  {
    id: "expertises",
    label: "Реестр заключений ЭПБ",
    short: "ЭПБ",
    icon: Award,
    description: "Заключения экспертизы промышленной безопасности и регистрация РТН.",
    prompt: "Проверить реестр заключений ЭПБ и номера РТН",
  },
  {
    id: "expirations",
    label: "Истекающие сроки",
    short: "Сроки",
    icon: Clock3,
    description: "Контроль окончания сроков действия ЭПБ и документов (30–365 дней).",
    prompt: "Какие документы и ЭПБ истекают в ближайшие 90 дней?",
  },
  {
    id: "workload",
    label: "Загрузка экспертов",
    short: "Эксперты",
    icon: Users,
    description: "Распределение задач, исполнение сроков и выгрузка реестров.",
    prompt: "Оценить текущую загрузку экспертов по задачам",
  },
];

function parseDateSafe(val?: string): Date | null {
  if (!val) return null;
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
}

function formatDeltaPct(current: number, previous: number): string {
  if (previous === 0) {
    if (current === 0) return "0%";
    return `+${current}`;
  }
  const diff = current - previous;
  const pct = Math.round((diff / previous) * 100);
  if (pct > 0) return `+${pct}%`;
  if (pct < 0) return `−${Math.abs(pct)}%`;
  return "0%";
}

type ModalState = "search" | "notifications" | "orgsWithoutDocs" | "sectionsConfig" | null;

export const ReportsView: React.FC = () => {
  const {
    organizations,
    hazardObjects,
    documents,
    expertises,
    zepbRegistry,
    tasks,
    users,
    currentUser,
    uiConfig,
    setSelectedOrgId,
    setActiveTab,
  } = useApp();

  const workspaceTheme = useWorkspaceTheme();
  const [themeOverride, setThemeOverride] = useState<"light" | "dark" | null>(null);
  const theme = themeOverride ?? workspaceTheme;

  const visibleReportViews = useMemo(() => {
    const visibleConfigs = getVisibleConfigItems(uiConfig.reportViews, currentUser.role);
    const viewMap = new Map<string, GlassyViewDef<ReportViewId>>(
      REPORT_VIEWS.map((v) => [v.id, v])
    );
    return visibleConfigs
      .map((cfg) => viewMap.get(cfg.id))
      .filter((v): v is GlassyViewDef<ReportViewId> => Boolean(v));
  }, [uiConfig.reportViews, currentUser.role]);

  const [activeView, setActiveView] = useState<ReportViewId>("summary");
  const [comparisonPeriod, setComparisonPeriod] = useState<ComparisonPeriod>("year");
  const [expirationHorizon, setExpirationHorizon] = useState<number>(90);
  const [expirationTypeFilter, setExpirationTypeFilter] = useState<"all" | "exp" | "doc">("all");
  const [modal, setModal] = useState<ModalState>(null);
  const [readNotices, setReadNotices] = useState(false);

  useEffect(() => {
    if (visibleReportViews.length > 0 && !visibleReportViews.some((v) => v.id === activeView)) {
      setActiveView(visibleReportViews[0].id);
    }
  }, [visibleReportViews, activeView]);

  // Table search & filter states
  const [summaryQuery, setSummaryQuery] = useState("");
  const [summaryFilter, setSummaryFilter] = useState<"all" | "expired" | "soon" | "ok">("all");
  const [opoQuery, setOpoQuery] = useState("");
  const [opoClassFilter, setOpoClassFilter] = useState<string>("all");
  const [expQuery, setExpQuery] = useState("");
  const [expTypeFilter, setExpTypeFilter] = useState<string>("all");
  const [expirationsQuery, setExpirationsQuery] = useState("");

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const exitTweenRef = useRef<gsap.core.Tween | null>(null);
  const reduced = useReducedMotionPref();
  const { contextSafe } = useGSAP({ scope: rootRef });

  const now = useMemo(() => new Date(), []);

  // Core KPI metrics
  const totalOrgs = organizations.length;
  const totalOpos = hazardObjects.length;
  const totalDocs = documents.length;
  const totalExps = expertises.length;
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === "done").length;
  const taskCompletionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const registeredExpsCount = expertises.filter((e) => e.status === "registered").length;

  // Risk & compliance metrics
  const expiredDocs = useMemo(
    () =>
      documents.filter((d) => {
        const end = parseDateSafe(d.endDate);
        return end !== null && end < now;
      }),
    [documents, now]
  );

  const expiredExps = useMemo(
    () =>
      expertises.filter((e) => {
        if (e.status === "expired") return true;
        const end = parseDateSafe(e.endDate);
        return end !== null && end < now;
      }),
    [expertises, now]
  );

  const orgsWithoutDocs = useMemo(
    () => organizations.filter((org) => !documents.some((d) => d.organizationId === org.id)),
    [organizations, documents]
  );

  const totalAlertsCount = expiredDocs.length + expiredExps.length + orgsWithoutDocs.length;

  // OPO hazard class breakdown
  const opoByClass = useMemo(
    () => [
      { cls: "I", label: "I класс — Чрезвычайно высокая", count: hazardObjects.filter((o) => o.hazardClass === "I").length, tone: "coral" as const },
      { cls: "II", label: "II класс — Высокая опасность", count: hazardObjects.filter((o) => o.hazardClass === "II").length, tone: "ochre" as const },
      { cls: "III", label: "III класс — Средняя опасность", count: hazardObjects.filter((o) => o.hazardClass === "III").length, tone: "teal" as const },
      { cls: "IV", label: "IV класс — Низкая опасность", count: hazardObjects.filter((o) => o.hazardClass === "IV").length, tone: "ink" as const },
    ],
    [hazardObjects]
  );

  // Expertise type breakdown
  const expByType = useMemo(
    () =>
      EXPERTISE_TYPE_OPTIONS.map((option, index) => ({
        type: option.value,
        label: option.label,
        count: expertises.filter((e) => e.type === option.value).length,
        tone: (['blue', 'ink', 'teal', 'ochre', 'coral'] as const)[index % 5],
      })),
    [expertises]
  );

  const unifiedExpertiseRows = useMemo(
    () =>
      buildExpertiseUnifiedRows({
        expertises,
        zepbRegistry,
        organizations,
        hazardObjects,
      }),
    [expertises, zepbRegistry, organizations, hazardObjects]
  );

  // Expiring items calculation (both Expertises and Documents)
  const horizonDate = useMemo(
    () => new Date(now.getTime() + expirationHorizon * 24 * 60 * 60 * 1000),
    [now, expirationHorizon]
  );

  const allControlItems = useMemo(() => {
    const expRows = expertises.map((e) => {
      const end = parseDateSafe(e.endDate);
      const daysLeft = end ? Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : 999;
      return {
        id: e.id,
        kind: "exp" as const,
        title: `${e.name} (${getExpertiseTypeLabel(e.type)})`,
        organizationId: e.organizationId,
        regOrFile: e.regNumber || e.fileName || "На оформлении",
        endDate: e.endDate,
        daysLeft,
        isExpired: e.status === "expired" || daysLeft <= 0,
      };
    });

    const docRows = documents.map((d) => {
      const end = parseDateSafe(d.endDate);
      const daysLeft = end ? Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : 999;
      return {
        id: d.id,
        kind: "doc" as const,
        title: d.docType,
        organizationId: d.organizationId,
        regOrFile: d.fileName,
        endDate: d.endDate,
        daysLeft,
        isExpired: daysLeft <= 0,
      };
    });

    return [...expRows, ...docRows].sort((a, b) => a.daysLeft - b.daysLeft);
  }, [expertises, documents, now]);

  const expiringItems = useMemo(() => {
    return allControlItems
      .filter((item) => {
        const end = parseDateSafe(item.endDate);
        if (!end) return false;
        const withinHorizon = end <= horizonDate || item.isExpired;
        const matchesKind = expirationTypeFilter === "all" || item.kind === expirationTypeFilter;
        const q = expirationsQuery.trim().toLowerCase();
        if (!q) return withinHorizon && matchesKind;
        const orgName = organizations.find((o) => o.id === item.organizationId)?.name || "";
        return (
          withinHorizon &&
          matchesKind &&
          `${item.title} ${item.regOrFile} ${orgName}`.toLowerCase().includes(q)
        );
      });
  }, [allControlItems, horizonDate, expirationTypeFilter, expirationsQuery, organizations]);

  const totalExpiringCount = useMemo(
    () =>
      allControlItems.filter((item) => {
        const end = parseDateSafe(item.endDate);
        return end !== null && (end <= horizonDate || item.isExpired);
      }).length,
    [allControlItems, horizonDate]
  );

  // Summary activity table filtered items
  const filteredSummaryItems = useMemo(() => {
    const q = summaryQuery.trim().toLowerCase();
    return allControlItems
      .filter((item) => {
        if (summaryFilter === "expired" && !item.isExpired) return false;
        if (summaryFilter === "soon" && (item.isExpired || item.daysLeft > 90)) return false;
        if (summaryFilter === "ok" && (item.isExpired || item.daysLeft <= 90)) return false;
        if (!q) return true;
        const orgName = organizations.find((o) => o.id === item.organizationId)?.name || "";
        return `${item.title} ${item.regOrFile} ${orgName}`.toLowerCase().includes(q);
      })
      .slice(0, 8);
  }, [allControlItems, summaryQuery, summaryFilter, organizations]);

  // Comparative chart data for selected period (Год / Полгода / Квартал / Месяц)
  const comparativeData = useMemo(() => {
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();

    interface Bucket {
      label: string;
      fullLabel: string;
      start: Date;
      end: Date;
      docs: number;
      exps: number;
      tasks: number;
      orgs: number;
    }

    const buckets: Bucket[] = [];
    let currentRangeStart: Date;
    let currentRangeEnd: Date;
    let prevRangeStart: Date;
    let prevRangeEnd: Date;
    let currentPeriodTitle = "";
    let prevPeriodTitle = "";

    if (comparisonPeriod === "month") {
      currentRangeStart = new Date(curYear, curMonth, 1, 0, 0, 0, 0);
      currentRangeEnd = new Date(curYear, curMonth + 1, 0, 23, 59, 59, 999);
      prevRangeStart = new Date(curYear, curMonth - 1, 1, 0, 0, 0, 0);
      prevRangeEnd = new Date(curYear, curMonth, 0, 23, 59, 59, 999);

      const lastDay = currentRangeEnd.getDate();
      const weekRanges: [number, number][] = [
        [1, 7],
        [8, 14],
        [15, 21],
        [22, lastDay],
      ];

      weekRanges.forEach(([startDay, endDay], idx) => {
        buckets.push({
          label: `Нед ${idx + 1}`,
          fullLabel: `${startDay}–${endDay} ${MONTH_SHORT_RU[curMonth]}`,
          start: new Date(curYear, curMonth, startDay, 0, 0, 0, 0),
          end: new Date(curYear, curMonth, endDay, 23, 59, 59, 999),
          docs: 0,
          exps: 0,
          tasks: 0,
          orgs: 0,
        });
      });

      currentPeriodTitle = `${MONTH_SHORT_RU[curMonth]} ${curYear}`;
      const prevM = prevRangeStart.getMonth();
      prevPeriodTitle = `${MONTH_SHORT_RU[prevM]} ${prevRangeStart.getFullYear()}`;
    } else {
      const monthsCount =
        comparisonPeriod === "year" ? 12 : comparisonPeriod === "half_year" ? 6 : 3;
      currentRangeStart = new Date(curYear, curMonth - (monthsCount - 1), 1, 0, 0, 0, 0);
      currentRangeEnd = new Date(curYear, curMonth + 1, 0, 23, 59, 59, 999);
      prevRangeStart = new Date(curYear, curMonth - (monthsCount * 2 - 1), 1, 0, 0, 0, 0);
      prevRangeEnd = new Date(curYear, curMonth - (monthsCount - 1), 0, 23, 59, 59, 999);

      for (let i = monthsCount - 1; i >= 0; i--) {
        const d = new Date(curYear, curMonth - i, 1);
        const y = d.getFullYear();
        const m = d.getMonth();
        const shortYear = String(y).slice(-2);
        buckets.push({
          label: monthsCount === 12 ? `${MONTH_SHORT_RU[m]} ${shortYear}` : MONTH_SHORT_RU[m],
          fullLabel: `${MONTH_SHORT_RU[m]} ${y}`,
          start: new Date(y, m, 1, 0, 0, 0, 0),
          end: new Date(y, m + 1, 0, 23, 59, 59, 999),
          docs: 0,
          exps: 0,
          tasks: 0,
          orgs: 0,
        });
      }

      if (comparisonPeriod === "year") {
        currentPeriodTitle = "Текущие 12 мес.";
        prevPeriodTitle = "Прошлые 12 мес.";
      } else if (comparisonPeriod === "half_year") {
        currentPeriodTitle = "Текущие 6 мес.";
        prevPeriodTitle = "Прошлые 6 мес.";
      } else {
        currentPeriodTitle = "Текущий квартал";
        prevPeriodTitle = "Прошлый квартал";
      }
    }

    const inRange = (dateStr: string | undefined, start: Date, end: Date) => {
      const d = parseDateSafe(dateStr);
      return d !== null && d >= start && d <= end;
    };

    buckets.forEach((b) => {
      b.docs = documents.filter((d) => inRange(d.date || d.createdAt, b.start, b.end)).length;
      b.exps = expertises.filter((e) => inRange(e.date || e.createdAt, b.start, b.end)).length;
      b.tasks = tasks.filter((t) => inRange(t.createdAt, b.start, b.end)).length;
      b.orgs = organizations.filter((o) => inRange(o.addedDate || o.createdAt, b.start, b.end)).length;
    });

    const countPeriodMetrics = (start: Date, end: Date) => ({
      orgs: organizations.filter((o) => inRange(o.addedDate || o.createdAt, start, end)).length,
      docs: documents.filter((d) => inRange(d.date || d.createdAt, start, end)).length,
      exps: expertises.filter((e) => inRange(e.date || e.createdAt, start, end)).length,
      tasks: tasks.filter((t) => inRange(t.createdAt, start, end)).length,
      expiring:
        documents.filter((d) => inRange(d.endDate, start, end)).length +
        expertises.filter((e) => inRange(e.endDate, start, end)).length,
    });

    const curMetrics = countPeriodMetrics(currentRangeStart, currentRangeEnd);
    const prevMetrics = countPeriodMetrics(prevRangeStart, prevRangeEnd);

    const comparisonRows = [
      {
        key: "orgs",
        label: "Новые организации",
        current: curMetrics.orgs,
        previous: prevMetrics.orgs,
        tone: "ink" as const,
      },
      {
        key: "docs",
        label: "Загружено документов",
        current: curMetrics.docs,
        previous: prevMetrics.docs,
        tone: "blue" as const,
      },
      {
        key: "exps",
        label: "Проведено ЭПБ",
        current: curMetrics.exps,
        previous: prevMetrics.exps,
        tone: "teal" as const,
      },
      {
        key: "tasks",
        label: "Создано задач",
        current: curMetrics.tasks,
        previous: prevMetrics.tasks,
        tone: "ink" as const,
      },
      {
        key: "expiring",
        label: "Истечение сроков (док./ЭПБ)",
        current: curMetrics.expiring,
        previous: prevMetrics.expiring,
        tone: "coral" as const,
      },
    ];

    const maxComparisonVal = Math.max(
      1,
      ...comparisonRows.flatMap((r) => [r.current, r.previous])
    );

    return {
      buckets,
      curMetrics,
      prevMetrics,
      comparisonRows,
      maxComparisonVal,
      currentPeriodTitle,
      prevPeriodTitle,
    };
  }, [comparisonPeriod, documents, expertises, tasks, organizations, now]);

  // Filtered OPOs & Expertises registers
  const filteredOpos = useMemo(() => {
    const q = opoQuery.trim().toLowerCase();
    return hazardObjects.filter((opo) => {
      if (opoClassFilter !== "all" && opo.hazardClass !== opoClassFilter) return false;
      if (!q) return true;
      const orgName = organizations.find((o) => o.id === opo.organizationId)?.name || "";
      return `${opo.name} ${opo.regNumber} ${opo.address} ${orgName}`
        .toLowerCase()
        .includes(q);
    });
  }, [hazardObjects, opoQuery, opoClassFilter, organizations]);

  const filteredExpertises = useMemo(() => {
    const q = expQuery.trim().toLowerCase();
    return expertises.filter((exp) => {
      if (expTypeFilter !== "all" && exp.type !== expTypeFilter) return false;
      if (!q) return true;
      const orgName = organizations.find((o) => o.id === exp.organizationId)?.name || "";
      const opoName = exp.hazardObjectId
        ? hazardObjects.find((o) => o.id === exp.hazardObjectId)?.name || ""
        : "";
      const linkedZepbText = zepbRegistry
        .filter((rec) => rec.linkedExpertiseId === exp.id)
        .map(
          (rec) =>
            `${rec.regNumber} ${rec.tempNumber || ""} ${rec.erulNumber} ${rec.conclusionNumber} ${rec.expertiseObject} ${rec.zepbName}`
        )
        .join(" ");
      return `${exp.conclusionNumber || ""} ${exp.name} ${exp.objectCategory || ""} ${exp.expertName} ${exp.regNumber || ""} ${orgName} ${opoName} ${linkedZepbText}`
        .toLowerCase()
        .includes(q);
    });
  }, [expertises, expQuery, expTypeFilter, organizations, hazardObjects, zepbRegistry]);

  // Animated view switch
  const selectView = contextSafe((next: ReportViewId) => {
    if (next === activeView) return;
    exitTweenRef.current?.kill();
    if (reduced || !contentRef.current) {
      setActiveView(next);
      return;
    }
    exitTweenRef.current = gsap.to(contentRef.current, {
      opacity: 0,
      filter: "blur(6px)",
      duration: 0.13,
      ease: "power1.in",
      onComplete: () => setActiveView(next),
    });
  });

  useEffect(() => {
    scrollAreaRef.current?.scrollTo({ top: 0 });
  }, [activeView]);

  useGSAP(
    () => {
      const layer = contentRef.current;
      if (!layer) return;
      const counts = layer.querySelectorAll<HTMLElement>("[data-gd-count]");
      gsap.set(layer, { clearProps: "opacity,filter" });

      if (reduced) {
        counts.forEach((el) => {
          const fmt = (el.dataset.format as GlassyCountFormat) || "number";
          el.textContent = formatGlassyCount[fmt](Number(el.dataset.gdCount));
        });
        return;
      }

      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.fromTo(
        layer,
        { opacity: 0.55, filter: "blur(5px)" },
        { opacity: 1, filter: "blur(0px)", clearProps: "opacity,filter", duration: 0.28 },
        0
      );
      tl.from(
        "[data-gd-enter]",
        { y: 14, opacity: 0, stagger: 0.04, duration: 0.42, clearProps: "transform,opacity" },
        0.02
      );

      const bars = layer.querySelectorAll(".gd-stack-bar");
      const line = layer.querySelector(".gd-line-reveal");
      const meters = layer.querySelectorAll(".gd-fill");

      if (bars.length) {
        tl.from(bars, { scaleY: 0, stagger: 0.03, duration: 0.42, clearProps: "transform" }, 0.12);
      }
      if (line) {
        tl.fromTo(
          line,
          { clipPath: "inset(0 100% 0 0)" },
          { clipPath: "inset(0 0% 0 0)", duration: 0.68, clearProps: "clipPath" },
          0.12
        );
      }
      if (meters.length) {
        tl.from(meters, { scaleX: 0, duration: 0.52, stagger: 0.035, clearProps: "transform" }, 0.14);
      }

      counts.forEach((el, index) => {
        const value = Number(el.dataset.gdCount);
        const fmt = (el.dataset.format as GlassyCountFormat) || "number";
        const counter = { value: 0 };
        tl.to(
          counter,
          {
            value,
            duration: 0.65,
            onUpdate: () => {
              el.textContent = formatGlassyCount[fmt](counter.value);
            },
          },
          0.06 + index * 0.02
        );
      });
    },
    { scope: contentRef, dependencies: [activeView, comparisonPeriod, reduced], revertOnUpdate: true }
  );

  // Handlers
  const handleExportOrgsXLS = () =>
    exportOrganizationsXLS(organizations, hazardObjects, expertises);
  const handleExportExpertisesXLS = () =>
    exportCrmExpertisesXLS({
      expertises,
      organizations,
      hazardObjects,
      zepbRegistry,
    });
  const handleExportFilteredExpertisesXLS = () =>
    exportCrmExpertisesXLS({
      expertises: filteredExpertises,
      organizations,
      hazardObjects,
      scopeLabel:
        expQuery.trim() || expTypeFilter !== "all" ? "фильтр" : undefined,
    });
  const handleExportTasksXLS = () => exportTasksXLS(tasks, organizations, users);
  const handleExportTasksCSV = () => exportTasksCSV(tasks, organizations, users);
  const handleDownloadReportPDF = () =>
    exportTaskAnalyticsReportPDF({
      periodLabel: periodOption.label,
      activeViewLabel: currentViewDef.label,
      totalOrgs,
      totalOpos,
      totalExps,
      tasks,
      users,
      comparisonRows: comparativeData.comparisonRows.map((r) => ({
        label: r.label,
        current: r.current,
        previous: r.previous,
      })),
    });

  const handleOpenOrganization = (orgId: string) => {
    setModal(null);
    setSelectedOrgId(orgId);
    setActiveTab("organizations");
  };

  const currentViewDef =
    visibleReportViews.find((v) => v.id === activeView) ||
    visibleReportViews[0] ||
    REPORT_VIEWS[0];
  const periodOption = PERIOD_OPTIONS.find((p) => p.id === comparisonPeriod)!;

  return (
    <div
      className="gd-app"
      data-theme={theme}
      ref={rootRef}
      style={{ "--gd-panel-frost": "12px" } as CSSProperties}
    >
      <style>{glassyDashboardStyles}</style>

      <div className="gd-surround">
        {/* Top Floating Pill Header */}
        <header className="gd-top">
          <div className="gd-brand">
            <span className="gd-logo" aria-hidden="true">
              <BarChart3 />
            </span>
            <div>
              <strong>ПБ-АНАЛИТИКА</strong>
              <small>Реестры и отчётность 116-ФЗ</small>
            </div>
          </div>

          <button
            type="button"
            className="gd-ask"
            aria-label="Быстрый переход по отчётам и реестрам"
            onClick={() => setModal("search")}
          >
            <span className="gd-orb" aria-hidden="true" />
            <span className="gd-prompt" key={activeView}>
              {currentViewDef.prompt}
            </span>
            <Search aria-hidden="true" className="gd-ask-search" />
          </button>

          <div className="gd-top-actions">
            <button
              type="button"
              className="gd-icon-button"
              title="Настроить подразделы, порядок и видимость по ролям"
              aria-label="Настроить подразделы отчётов"
              onClick={() => setModal("sectionsConfig")}
            >
              <SlidersHorizontal aria-hidden="true" />
            </button>
            <button
              type="button"
              className="gd-icon-button"
              title={theme === "light" ? "Тёмная палитра" : "Светлая палитра"}
              aria-label={theme === "light" ? "Переключить на тёмную тему" : "Переключить на светлую тему"}
              onClick={() => setThemeOverride(theme === "light" ? "dark" : "light")}
            >
              {theme === "light" ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="gd-icon-button gd-notices"
              title="Уведомления о просрочках и рисках"
              aria-label={`Уведомления о рисках (${totalAlertsCount})`}
              onClick={() => {
                setReadNotices(true);
                setModal("notifications");
              }}
            >
              <Bell aria-hidden="true" />
              {!readNotices && totalAlertsCount > 0 && (
                <span className="gd-notices-count">{totalAlertsCount}</span>
              )}
            </button>
          </div>
        </header>

        {/* Main Glass Stage + Floating Indicator Dock */}
        <div className="gd-stage-wrap">
          <GlassyDock views={visibleReportViews} active={activeView} side select={selectView} />

          <section className="gd-stage" aria-label={currentViewDef.label}>
            <div className="gd-stage-scroll" ref={scrollAreaRef}>
              <header className="gd-view-head">
                <div>
                  <h1>{currentViewDef.label}</h1>
                  <p>{currentViewDef.description}</p>
                </div>

                <div className="gd-view-actions">
                  {(activeView === "summary" || activeView === "trends") && (
                    <div className="gd-period" role="group" aria-label="Период сравнения">
                      {PERIOD_OPTIONS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          aria-pressed={comparisonPeriod === p.id}
                          onClick={() => setComparisonPeriod(p.id)}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    className="gd-secondary"
                    onClick={handleExportOrgsXLS}
                    title="Выгрузить реестр клиентов, ОПО и ЭПБ в Excel"
                  >
                    <FileSpreadsheet aria-hidden="true" />
                    <span>Клиенты XLS</span>
                  </button>
                  <button
                    type="button"
                    className="gd-secondary"
                    onClick={handleExportExpertisesXLS}
                    title="Выгрузить реестр экспертиз ПБ в Excel (.xlsx)"
                  >
                    <FileSpreadsheet aria-hidden="true" />
                    <span>ЭПБ XLS</span>
                  </button>
                  <button
                    type="button"
                    className="gd-secondary"
                    onClick={handleExportTasksXLS}
                    title="Выгрузить реестр задач в Excel"
                  >
                    <ArrowDownToLine aria-hidden="true" />
                    <span>Задачи XLS</span>
                  </button>
                  <button
                    type="button"
                    className="gd-secondary"
                    onClick={handleExportTasksCSV}
                    title="Выгрузить задачи в CSV"
                  >
                    <FileText aria-hidden="true" />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    className="gd-primary"
                    onClick={handleDownloadReportPDF}
                    title="Скачать сводный PDF-отчёт по аналитике задач"
                  >
                    <Download aria-hidden="true" />
                    <span>Скачать отчёт (PDF)</span>
                  </button>
                </div>
              </header>

              <div className="gd-content" ref={contentRef} key={activeView} data-view={activeView}>
                {/* VIEW 1: SUMMARY COMMAND CENTER */}
                {activeView === "summary" && (
                  <div className="gd-command-grid">
                    {/* Hero Balance Panel */}
                    <GlassyPanel
                      title="Организаций на учёте"
                      className="gd-balance"
                      action={<span className="gd-unit">116-ФЗ</span>}
                    >
                      <div className="gd-balance-number">
                        <GlassyCounter value={totalOrgs} />
                      </div>
                      <div className="gd-balance-change">
                        <span
                          className="gd-delta"
                          data-warn={orgsWithoutDocs.length > 0}
                        >
                          {orgsWithoutDocs.length === 0 ? (
                            <CheckCircle2 aria-hidden="true" />
                          ) : (
                            <AlertTriangle aria-hidden="true" />
                          )}
                          {orgsWithoutDocs.length === 0
                            ? "Все с документами"
                            : `Без док.: ${orgsWithoutDocs.length}`}
                        </span>
                        <span>клиентская база ПБ</span>
                      </div>

                      <div className="gd-balance-actions">
                        <button
                          type="button"
                          className="gd-primary"
                          onClick={() => selectView("trends")}
                        >
                          Диаграммы <ArrowUpRight aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="gd-secondary"
                          onClick={() => selectView("expirations")}
                        >
                          Сроки ({totalExpiringCount}) <ArrowRight aria-hidden="true" />
                        </button>
                      </div>

                      <div className="gd-streams" aria-label="Сводка объектов">
                        <div>
                          <span>Объектов ОПО</span>
                          <strong>{totalOpos}</strong>
                        </div>
                        <div>
                          <span>Заключений ЭПБ</span>
                          <strong>{totalExps}</strong>
                        </div>
                        <div>
                          <span>Документов</span>
                          <strong>{totalDocs}</strong>
                        </div>
                      </div>
                    </GlassyPanel>

                    {/* 2x2 Risk & Compliance Metric Cluster */}
                    <div className="gd-summary">
                      <GlassyMetric
                        title="В реестре РТН"
                        icon={<ShieldCheck />}
                        value={registeredExpsCount}
                        tone="blue"
                        detail={`из ${totalExps} заключений`}
                        onClick={() => selectView("expertises")}
                      />
                      <GlassyMetric
                        title="Просрочено док."
                        icon={<FileWarning />}
                        value={expiredDocs.length}
                        tone={expiredDocs.length > 0 ? "coral" : undefined}
                        change={expiredDocs.length > 0 ? "Внимание" : "Норма"}
                        detail={`из ${totalDocs} файлов`}
                        onClick={() => {
                          setExpirationTypeFilter("doc");
                          selectView("expirations");
                        }}
                      />
                      <GlassyMetric
                        title="Просрочено ЭПБ"
                        icon={<AlertTriangle />}
                        value={expiredExps.length}
                        tone={expiredExps.length > 0 ? "coral" : undefined}
                        change={expiredExps.length > 0 ? "Контроль" : "Норма"}
                        detail={`из ${totalExps} экспертиз`}
                        onClick={() => {
                          setExpirationTypeFilter("exp");
                          selectView("expirations");
                        }}
                      />
                      <GlassyMetric
                        title="Орг. без док."
                        icon={<FolderX />}
                        value={orgsWithoutDocs.length}
                        tone={orgsWithoutDocs.length > 0 ? "ochre" : undefined}
                        change={orgsWithoutDocs.length > 0 ? "Список" : "100%"}
                        detail={`из ${totalOrgs} клиентов`}
                        onClick={() => setModal("orgsWithoutDocs")}
                      />
                    </div>

                    {/* Stacked Period Dynamics Chart */}
                    <GlassyPanel
                      title="Сравнительная динамика"
                      subtitle={`${comparativeData.currentPeriodTitle} · Документы и ЭПБ (${periodOption.sublabel})`}
                      className="gd-command-chart"
                    >
                      <GlassyStackChart
                        items={comparativeData.buckets.map((b) => ({
                          label: b.label,
                          fullLabel: b.fullLabel,
                          lower: b.docs,
                          upper: b.exps,
                        }))}
                        labels={["Документы", "ЭПБ"]}
                        tones={["blue", "teal"]}
                        title="Динамика документов и ЭПБ"
                      />
                    </GlassyPanel>

                    {/* Left Side: Task Capacity & Missing Docs Action */}
                    <div className="gd-command-side">
                      <GlassyPanel title="Исполнение задач" className="gd-capacity">
                        <div
                          className="gd-capacity-track"
                          role="meter"
                          aria-label="Процент выполнения задач"
                          aria-valuenow={taskCompletionRate}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <span
                            className="gd-fill"
                            style={{ width: `${taskCompletionRate}%` }}
                          />
                        </div>
                        <div className="gd-capacity-label">
                          <span>
                            <strong>{completedTasks}</strong> из {totalTasks} завершено
                          </span>
                          <strong>{taskCompletionRate}%</strong>
                        </div>
                      </GlassyPanel>

                      <GlassyPanel
                        title="Организации без документов"
                        subtitle="Клиенты, у которых ещё не загружены файлы"
                        className="gd-approvals"
                      >
                        <div
                          className="gd-approval-content"
                          data-warn={orgsWithoutDocs.length > 0}
                        >
                          <span className="gd-list-icon">
                            {orgsWithoutDocs.length > 0 ? (
                              <FolderX aria-hidden="true" />
                            ) : (
                              <FileCheck2 aria-hidden="true" />
                            )}
                          </span>
                          <div>
                            <strong>
                              {orgsWithoutDocs.length > 0
                                ? `${orgsWithoutDocs.length} орг. требуют загрузки`
                                : "Все организации укомплектованы"}
                            </strong>
                            <small>
                              {orgsWithoutDocs.length > 0
                                ? "Нажмите, чтобы открыть список и перейти к карточке"
                                : "У каждой организации загружен минимум 1 документ"}
                            </small>
                          </div>
                          <button
                            type="button"
                            className="gd-icon-button"
                            aria-label="Показать организации без документов"
                            onClick={() => setModal("orgsWithoutDocs")}
                          >
                            <ArrowUpRight aria-hidden="true" />
                          </button>
                        </div>
                      </GlassyPanel>
                    </div>

                    {/* Wide Panel: Live Compliance & Expiration Table */}
                    <GlassyPanel
                      title="Контроль документов и заключений ЭПБ"
                      subtitle="Быстрая проверка сроков действия с переходом в организацию"
                      className="gd-activity"
                      action={
                        <div className="gd-table-tools">
                          <label className="gd-search">
                            <Search aria-hidden="true" />
                            <input
                              type="search"
                              placeholder="Поиск по орг. или №"
                              aria-label="Поиск по документам и ЭПБ"
                              value={summaryQuery}
                              onChange={(e) => setSummaryQuery(e.target.value)}
                            />
                          </label>
                          <label className="gd-filter">
                            <Filter aria-hidden="true" />
                            <select
                              aria-label="Фильтр статуса сроков"
                              value={summaryFilter}
                              onChange={(e) => setSummaryFilter(e.target.value as any)}
                            >
                              <option value="all">Все статусы</option>
                              <option value="expired">Просроченные</option>
                              <option value="soon">Истекают (≤ 90 дн.)</option>
                              <option value="ok">Действующие</option>
                            </select>
                          </label>
                        </div>
                      }
                    >
                      <div className="gd-table-scroll">
                        <table>
                          <thead>
                            <tr>
                              <th scope="col">Тип / Документ</th>
                              <th scope="col">Организация</th>
                              <th scope="col">Статус</th>
                              <th scope="col">Срок до</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredSummaryItems.map((item) => {
                              const org = organizations.find((o) => o.id === item.organizationId);
                              const state = item.isExpired
                                ? "coral"
                                : item.daysLeft <= 90
                                ? "ochre"
                                : "teal";
                              const label = item.isExpired
                                ? "Просрочен"
                                : item.daysLeft <= 90
                                ? `Осталось ${item.daysLeft} дн.`
                                : "Действует";
                              return (
                                <tr key={`${item.kind}-${item.id}`}>
                                  <td>
                                    <div>{item.title}</div>
                                    <div style={{ fontSize: "10px", color: "var(--gd-muted)", fontWeight: 600 }}>
                                      {item.kind === "doc" ? "Документ" : "ЭПБ"} · {item.regOrFile}
                                    </div>
                                  </td>
                                  <td>
                                    {org ? (
                                      <button
                                        type="button"
                                        className="gd-link-btn"
                                        onClick={() => handleOpenOrganization(org.id)}
                                      >
                                        {org.name}
                                      </button>
                                    ) : (
                                      "—"
                                    )}
                                  </td>
                                  <td>
                                    <GlassyStatusBadge label={label} state={state} />
                                  </td>
                                  <td>
                                    {item.endDate
                                      ? new Date(item.endDate).toLocaleDateString("ru-RU")
                                      : "—"}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      {filteredSummaryItems.length === 0 && (
                        <p className="gd-empty" role="status">
                          Записей по заданному фильтру не найдено.
                        </p>
                      )}
                    </GlassyPanel>
                  </div>
                )}

                {/* VIEW 2: COMPARATIVE CHARTS & ANALYTICS */}
                {activeView === "trends" && (
                  <div className="gd-analytics">
                    {/* 4 Period KPI Cards */}
                    <div className="gd-metric-grid">
                      <GlassyMetric
                        title="Документов за период"
                        icon={<FileText />}
                        value={comparativeData.curMetrics.docs}
                        tone="blue"
                        change={formatDeltaPct(
                          comparativeData.curMetrics.docs,
                          comparativeData.prevMetrics.docs
                        )}
                        detail={`против ${comparativeData.prevMetrics.docs} ранее`}
                      />
                      <GlassyMetric
                        title="Проведено ЭПБ"
                        icon={<Award />}
                        value={comparativeData.curMetrics.exps}
                        change={formatDeltaPct(
                          comparativeData.curMetrics.exps,
                          comparativeData.prevMetrics.exps
                        )}
                        detail={`против ${comparativeData.prevMetrics.exps} ранее`}
                      />
                      <GlassyMetric
                        title="Создано задач"
                        icon={<BarChart3 />}
                        value={comparativeData.curMetrics.tasks}
                        change={formatDeltaPct(
                          comparativeData.curMetrics.tasks,
                          comparativeData.prevMetrics.tasks
                        )}
                        detail={`против ${comparativeData.prevMetrics.tasks} ранее`}
                      />
                      <GlassyMetric
                        title="Просрочки и риски"
                        icon={<AlertTriangle />}
                        value={expiredDocs.length + expiredExps.length}
                        tone={expiredDocs.length + expiredExps.length > 0 ? "coral" : undefined}
                        detail={`Док: ${expiredDocs.length} · ЭПБ: ${expiredExps.length}`}
                        onClick={() => selectView("expirations")}
                      />
                    </div>

                    {/* Line Chart + Donut Ring Grid */}
                    <div className="gd-analytics-grid">
                      <GlassyPanel
                        title={`Сравнительная кривая: ${comparativeData.currentPeriodTitle}`}
                        subtitle="Наведите на интервал для точного сравнения документов, ЭПБ и задач"
                        action={
                          <GlassyLegend
                            entries={[
                              { label: "Документы", tone: "blue" },
                              { label: "ЭПБ", tone: "teal" },
                              { label: "Задачи", tone: "ink" },
                            ]}
                          />
                        }
                      >
                        <GlassyLineChart
                          ariaLabel="Сравнительная диаграмма документов, ЭПБ и задач"
                          labels={comparativeData.buckets.map((b) => b.label)}
                          fullLabels={comparativeData.buckets.map((b) => b.fullLabel)}
                          series={[
                            {
                              label: "Документы",
                              tone: "blue",
                              values: comparativeData.buckets.map((b) => b.docs),
                            },
                            {
                              label: "ЭПБ",
                              tone: "teal",
                              values: comparativeData.buckets.map((b) => b.exps),
                            },
                            {
                              label: "Задачи",
                              tone: "ink",
                              values: comparativeData.buckets.map((b) => b.tasks),
                            },
                          ]}
                        />
                      </GlassyPanel>

                      <GlassyPanel title="Состояние клиентской базы">
                        <GlassyDonutChart
                          totalLabel="Организаций"
                          segments={[
                            {
                              label: "С документами",
                              count: Math.max(0, totalOrgs - orgsWithoutDocs.length),
                              tone: "blue",
                            },
                            {
                              label: "Без документов",
                              count: orgsWithoutDocs.length,
                              tone: "ochre",
                            },
                          ]}
                        />
                      </GlassyPanel>
                    </div>

                    {/* 3 Comparative Donut Rings */}
                    <div className="gd-triple-grid">
                      <GlassyPanel title="Состояние документов">
                        <GlassyDonutChart
                          totalLabel="Всего док."
                          segments={[
                            {
                              label: "Актуальные",
                              count: Math.max(0, totalDocs - expiredDocs.length),
                              tone: "teal",
                            },
                            {
                              label: "Просроченные",
                              count: expiredDocs.length,
                              tone: "coral",
                            },
                          ]}
                        />
                      </GlassyPanel>

                      <GlassyPanel title="Состояние экспертиз ЭПБ">
                        <GlassyDonutChart
                          totalLabel="Всего ЭПБ"
                          segments={[
                            {
                              label: "Действующие",
                              count: Math.max(0, totalExps - expiredExps.length),
                              tone: "teal",
                            },
                            {
                              label: "Просроченные",
                              count: expiredExps.length,
                              tone: "coral",
                            },
                          ]}
                        />
                      </GlassyPanel>

                      <GlassyPanel title="Исполнение задач CRM">
                        <GlassyDonutChart
                          totalLabel="Всего задач"
                          segments={[
                            { label: "Завершено", count: completedTasks, tone: "teal" },
                            {
                              label: "В работе",
                              count: Math.max(0, totalTasks - completedTasks),
                              tone: "ink",
                            },
                          ]}
                        />
                      </GlassyPanel>
                    </div>

                    {/* Period vs Previous Period + OPO/EPB Structure */}
                    <div className="gd-dual-grid">
                      <GlassyPanel
                        title="Сравнение периодов"
                        subtitle={`${comparativeData.currentPeriodTitle} vs ${comparativeData.prevPeriodTitle}`}
                        action={
                          <GlassyLegend
                            entries={[
                              { label: comparativeData.currentPeriodTitle, tone: "blue" },
                              { label: comparativeData.prevPeriodTitle, tone: "ink" },
                            ]}
                          />
                        }
                      >
                        <div className="gd-compare-list">
                          {comparativeData.comparisonRows.map((row) => {
                            const curW = Math.round(
                              (row.current / comparativeData.maxComparisonVal) * 100
                            );
                            const prevW = Math.round(
                              (row.previous / comparativeData.maxComparisonVal) * 100
                            );
                            const delta = row.current - row.previous;
                            const isBad =
                              (row.key === "expiring" && delta > 0) ||
                              (row.key !== "expiring" && delta < 0);

                            return (
                              <div key={row.key} className="gd-compare-row">
                                <div className="gd-compare-head">
                                  <span>{row.label}</span>
                                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                    <strong>{row.current}</strong>
                                    <span style={{ color: "var(--gd-muted)", fontSize: "10.5px" }}>
                                      / {row.previous}
                                    </span>
                                    <span
                                      className="gd-delta"
                                      data-attention={isBad && delta !== 0}
                                    >
                                      {delta > 0 ? `+${delta}` : delta}
                                    </span>
                                  </span>
                                </div>
                                <div className="gd-compare-bars">
                                  <div className="gd-compare-track">
                                    <span
                                      className="gd-fill"
                                      data-tone={row.tone}
                                      style={{
                                        display: "block",
                                        height: "100%",
                                        borderRadius: "inherit",
                                        background: "var(--gd-series)",
                                        width: `${row.current > 0 ? Math.max(curW, 4) : 0}%`,
                                      }}
                                    />
                                  </div>
                                  <div className="gd-compare-track prev">
                                    <span
                                      className="gd-fill"
                                      style={{
                                        display: "block",
                                        height: "100%",
                                        borderRadius: "inherit",
                                        background: "var(--gd-graph-ink)",
                                        opacity: 0.4,
                                        width: `${row.previous > 0 ? Math.max(prevW, 4) : 0}%`,
                                      }}
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </GlassyPanel>

                      <GlassyPanel
                        title="Структура ОПО (116-ФЗ) и типы ЭПБ"
                        subtitle="Распределение объектов по классам опасности и направлениям экспертизы"
                      >
                        <div className="gd-capacity-list">
                          {opoByClass.map((item) => {
                            const pct = totalOpos > 0 ? Math.round((item.count / totalOpos) * 100) : 0;
                            return (
                              <div key={item.cls} className="gd-capacity-item">
                                <div className="gd-capacity-label">
                                  <span>{item.label}</span>
                                  <strong>
                                    {item.count} ед. ({pct}%)
                                  </strong>
                                </div>
                                <div className="gd-capacity-track">
                                  <span
                                    className="gd-fill"
                                    data-tone={item.tone}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}

                          <div
                            style={{
                              borderTop: "1px solid var(--gd-line)",
                              marginBlock: "4px",
                              paddingTop: "8px",
                            }}
                          />

                          {expByType.map((item) => {
                            const pct = totalExps > 0 ? Math.round((item.count / totalExps) * 100) : 0;
                            return (
                              <div key={item.type} className="gd-capacity-item">
                                <div className="gd-capacity-label">
                                  <span>{item.label}</span>
                                  <strong>
                                    {item.count} закл. ({pct}%)
                                  </strong>
                                </div>
                                <div className="gd-capacity-track">
                                  <span
                                    className="gd-fill"
                                    data-tone={item.tone}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </GlassyPanel>
                    </div>
                  </div>
                )}

                {/* VIEW 3: OPOS REGISTER */}
                {activeView === "opos" && (
                  <div className="gd-analytics">
                    <div className="gd-metric-grid">
                      {opoByClass.map((item) => (
                        <React.Fragment key={item.cls}>
                          <GlassyMetric
                            title={`ОПО ${item.cls} класса`}
                            icon={<ShieldCheck />}
                            value={item.count}
                            tone={item.cls === "I" && item.count > 0 ? "coral" : item.cls === "III" ? "teal" : undefined}
                            detail={`${totalOpos > 0 ? Math.round((item.count / totalOpos) * 100) : 0}% от всех ОПО`}
                            onClick={() =>
                              setOpoClassFilter(opoClassFilter === item.cls ? "all" : item.cls)
                            }
                          />
                        </React.Fragment>
                      ))}
                    </div>

                    <GlassyPanel
                      title={`Реестр опасных производственных объектов (${filteredOpos.length})`}
                      subtitle="Нажмите на организацию для перехода в её карточку"
                      action={
                        <div className="gd-table-tools">
                          <label className="gd-search">
                            <Search aria-hidden="true" />
                            <input
                              type="search"
                              placeholder="Поиск ОПО, РТН, адрес..."
                              aria-label="Поиск ОПО"
                              value={opoQuery}
                              onChange={(e) => setOpoQuery(e.target.value)}
                            />
                          </label>
                          <label className="gd-filter">
                            <Filter aria-hidden="true" />
                            <select
                              aria-label="Класс опасности"
                              value={opoClassFilter}
                              onChange={(e) => setOpoClassFilter(e.target.value)}
                            >
                              <option value="all">Все классы</option>
                              <option value="I">I класс</option>
                              <option value="II">II класс</option>
                              <option value="III">III класс</option>
                              <option value="IV">IV класс</option>
                            </select>
                          </label>
                        </div>
                      }
                    >
                      <div className="gd-table-scroll">
                        <table>
                          <thead>
                            <tr>
                              <th scope="col">Класс</th>
                              <th scope="col">Наименование ОПО</th>
                              <th scope="col">Рег. номер РТН</th>
                              <th scope="col">Организация-владелец</th>
                              <th scope="col">Адрес площадки</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredOpos.map((opo) => {
                              const org = organizations.find((o) => o.id === opo.organizationId);
                              const state =
                                opo.hazardClass === "I"
                                  ? "coral"
                                  : opo.hazardClass === "II"
                                  ? "ochre"
                                  : opo.hazardClass === "III"
                                  ? "teal"
                                  : "ink";
                              return (
                                <tr key={opo.id}>
                                  <td>
                                    <GlassyStatusBadge label={`${opo.hazardClass} кл.`} state={state} />
                                  </td>
                                  <td>{opo.name}</td>
                                  <td style={{ fontFamily: "monospace" }}>{opo.regNumber || "—"}</td>
                                  <td>
                                    {org ? (
                                      <button
                                        type="button"
                                        className="gd-link-btn"
                                        onClick={() => handleOpenOrganization(org.id)}
                                      >
                                        {org.name}
                                      </button>
                                    ) : (
                                      "—"
                                    )}
                                  </td>
                                  <td style={{ color: "var(--gd-muted)" }}>{opo.address || "—"}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      {filteredOpos.length === 0 && (
                        <p className="gd-empty" role="status">
                          Объекты ОПО по заданным критериям не найдены.
                        </p>
                      )}
                    </GlassyPanel>
                  </div>
                )}

                {/* VIEW 4: EXPERTISES REGISTER */}
                {activeView === "expertises" && (
                  <div className="gd-analytics">
                    <div className="gd-metric-grid">
                      <GlassyMetric
                        title="Всего заключений"
                        icon={<Award />}
                        value={totalExps}
                        detail="в едином реестре"
                      />
                      <GlassyMetric
                        title="Зарегистрировано РТН"
                        icon={<ShieldCheck />}
                        value={registeredExpsCount}
                        tone="teal"
                        detail={`${totalExps > 0 ? Math.round((registeredExpsCount / totalExps) * 100) : 0}% от общего числа`}
                      />
                      <GlassyMetric
                        title="С файлом заключения"
                        icon={<FileCheck2 />}
                        value={expertises.filter((e) => Boolean(e.fileName)).length}
                        detail="PNG / PDF / DOC"
                      />
                      <GlassyMetric
                        title="Просрочено ЭПБ"
                        icon={<AlertTriangle />}
                        value={expiredExps.length}
                        tone={expiredExps.length > 0 ? "coral" : undefined}
                        detail="требуют повторной ЭПБ"
                        onClick={() => {
                          setExpirationTypeFilter("exp");
                          selectView("expirations");
                        }}
                      />
                    </div>

                    <ExpertiseMonthlyWorkloadChart
                      rows={unifiedExpertiseRows}
                      defaultCollapsed={false}
                    />

                    <GlassyPanel
                      title={`Сводный реестр заключений ЭПБ (${filteredExpertises.length})`}
                      subtitle="Заключения экспертизы промышленной безопасности с привязкой к организациям"
                      action={
                        <div className="gd-table-tools">
                          <label className="gd-search">
                            <Search aria-hidden="true" />
                            <input
                              type="search"
                              placeholder="№ ЗЭПБ, объект, эксперт..."
                              aria-label="Поиск заключений ЭПБ по номеру ЗЭПБ или объекту экспертизы"
                              value={expQuery}
                              onChange={(e) => setExpQuery(e.target.value)}
                            />
                          </label>
                          <label className="gd-filter">
                            <Filter aria-hidden="true" />
                            <select
                              aria-label="Тип экспертизы"
                              value={expTypeFilter}
                              onChange={(e) => setExpTypeFilter(e.target.value)}
                            >
                              <option value="all">Все типы</option>
                              {EXPERTISE_TYPE_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <button
                            type="button"
                            className="gd-secondary"
                            onClick={handleExportFilteredExpertisesXLS}
                            title="Выгрузить отображаемый список заключений ЭПБ в Excel (.xlsx)"
                          >
                            <FileSpreadsheet aria-hidden="true" />
                            <span>Excel ({filteredExpertises.length})</span>
                          </button>
                        </div>
                      }
                    >
                      <div className="gd-table-scroll">
                        <table>
                          <thead>
                            <tr>
                              <th scope="col">№ Заключения</th>
                              <th scope="col">Статус</th>
                              <th scope="col">Тип</th>
                              <th scope="col">Наименование экспертизы</th>
                              <th scope="col">Организация</th>
                              <th scope="col">Эксперт</th>
                              <th scope="col">Рег. номер РТН</th>
                              <th scope="col">Срок действия</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredExpertises.map((exp) => {
                              const org = organizations.find((o) => o.id === exp.organizationId);
                              const end = parseDateSafe(exp.endDate);
                              const deadline = resolveExpertiseDeadlineIndicator(
                                exp.endDate,
                                exp.status,
                                now
                              );
                              const isExpired = deadline.state === "expired";
                              const statusLabel =
                                EXPERTISE_STATUS_OPTIONS.find((o) => o.value === exp.status)?.label ??
                                exp.status;
                              const statusState: "blue" | "coral" | "ink" | "teal" | "ochre" =
                                exp.status === "registered"
                                  ? "teal"
                                  : exp.status === "approved"
                                  ? "blue"
                                  : exp.status === "in_progress"
                                  ? "ochre"
                                  : exp.status === "expired"
                                  ? "coral"
                                  : "ink";
                              return (
                                <tr key={exp.id}>
                                  <td style={{ fontFamily: "monospace" }}>
                                    {exp.conclusionNumber || "б/н"}
                                  </td>
                                  <td>
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                                      <GlassyStatusBadge label={statusLabel} state={statusState} />
                                      {isExpired && exp.status !== "expired" && (
                                        <GlassyStatusBadge label="Просрочена" state="coral" />
                                      )}
                                      {deadline.state === "expiring" && (
                                        <GlassyStatusBadge label={deadline.label} state="ochre" />
                                      )}
                                    </div>
                                  </td>
                                  <td>
                                    <GlassyStatusBadge label={exp.type} state="ink" />
                                  </td>
                                  <td>
                                    <div>{exp.name}</div>
                                    {exp.fileName && (
                                      <div style={{ fontSize: "10px", color: "var(--gd-teal)" }}>
                                        Файл: {exp.fileName}
                                      </div>
                                    )}
                                  </td>
                                  <td>
                                    {org ? (
                                      <button
                                        type="button"
                                        className="gd-link-btn"
                                        onClick={() => handleOpenOrganization(org.id)}
                                      >
                                        {org.name}
                                      </button>
                                    ) : (
                                      "—"
                                    )}
                                  </td>
                                  <td>{exp.expertName}</td>
                                  <td style={{ fontFamily: "monospace" }}>
                                    {exp.regNumber || "—"}
                                  </td>
                                  <td>
                                    <GlassyStatusBadge
                                      label={
                                        deadline.state === "unlimited"
                                          ? "Бессрочно"
                                          : end
                                          ? `${isExpired ? "Истёк " : "до "}${end.toLocaleDateString("ru-RU")}`
                                          : "—"
                                      }
                                      state={
                                        isExpired
                                          ? "coral"
                                          : deadline.state === "expiring"
                                          ? "ochre"
                                          : deadline.state === "unlimited"
                                          ? "blue"
                                          : "teal"
                                      }
                                    />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      {filteredExpertises.length === 0 && (
                        <p className="gd-empty" role="status">
                          Заключения ЭПБ по заданным критериям не найдены.
                        </p>
                      )}
                    </GlassyPanel>
                  </div>
                )}

                {/* VIEW 5: EXPIRATIONS MONITORING */}
                {activeView === "expirations" && (
                  <div className="gd-analytics">
                    <div className="gd-metric-grid">
                      <GlassyMetric
                        title={`Всего за ${expirationHorizon} дн.`}
                        icon={<Clock3 />}
                        value={expiringItems.length}
                        tone="ochre"
                        detail="в выбранном горизонте"
                      />
                      <GlassyMetric
                        title="Просрочено уже"
                        icon={<AlertTriangle />}
                        value={expiredDocs.length + expiredExps.length}
                        tone={expiredDocs.length + expiredExps.length > 0 ? "coral" : undefined}
                        detail="требуют продления"
                      />
                      <GlassyMetric
                        title="Просрочено док."
                        icon={<FileWarning />}
                        value={expiredDocs.length}
                        detail="из загруженных файлов"
                      />
                      <GlassyMetric
                        title="Просрочено ЭПБ"
                        icon={<Award />}
                        value={expiredExps.length}
                        detail="из заключений ЭПБ"
                      />
                    </div>

                    <GlassyPanel
                      title="Контроль окончания сроков ЭПБ и документов"
                      subtitle="Выберите горизонт планирования (30–365 дней) и категорию"
                      action={
                        <div className="gd-table-tools">
                          <div className="gd-period" role="group" aria-label="Категория">
                            {[
                              { id: "all", label: "Все" },
                              { id: "doc", label: "Документы" },
                              { id: "exp", label: "ЭПБ" },
                            ].map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                aria-pressed={expirationTypeFilter === f.id}
                                onClick={() => setExpirationTypeFilter(f.id as any)}
                              >
                                {f.label}
                              </button>
                            ))}
                          </div>
                          <div className="gd-period" role="group" aria-label="Горизонт дней">
                            {[30, 60, 90, 180, 365].map((days) => (
                              <button
                                key={days}
                                type="button"
                                aria-pressed={expirationHorizon === days}
                                onClick={() => setExpirationHorizon(days)}
                              >
                                {days} дн.
                              </button>
                            ))}
                          </div>
                          <label className="gd-search">
                            <Search aria-hidden="true" />
                            <input
                              type="search"
                              placeholder="Фильтр..."
                              aria-label="Поиск истекающих сроков"
                              value={expirationsQuery}
                              onChange={(e) => setExpirationsQuery(e.target.value)}
                            />
                          </label>
                        </div>
                      }
                    >
                      <div className="gd-table-scroll">
                        <table>
                          <thead>
                            <tr>
                              <th scope="col">Срок окончания</th>
                              <th scope="col">Категория</th>
                              <th scope="col">Экспертиза / Документ</th>
                              <th scope="col">Организация</th>
                              <th scope="col">Номер РТН / Файл</th>
                              <th scope="col">Статус</th>
                            </tr>
                          </thead>
                          <tbody>
                            {expiringItems.map((item) => {
                              const org = organizations.find((o) => o.id === item.organizationId);
                              const state = item.isExpired
                                ? "coral"
                                : item.daysLeft <= 30
                                ? "ochre"
                                : "ink";
                              return (
                                <tr key={`${item.kind}-${item.id}`}>
                                  <td>{new Date(item.endDate).toLocaleDateString("ru-RU")}</td>
                                  <td>
                                    <GlassyStatusBadge
                                      label={item.kind === "doc" ? "Документ" : "ЭПБ"}
                                      state={item.kind === "doc" ? "teal" : "ink"}
                                    />
                                  </td>
                                  <td>{item.title}</td>
                                  <td>
                                    {org ? (
                                      <button
                                        type="button"
                                        className="gd-link-btn"
                                        onClick={() => handleOpenOrganization(org.id)}
                                      >
                                        {org.name}
                                      </button>
                                    ) : (
                                      "—"
                                    )}
                                  </td>
                                  <td style={{ fontFamily: "monospace" }}>{item.regOrFile}</td>
                                  <td>
                                    <GlassyStatusBadge
                                      label={item.isExpired ? "Просрочен" : `${item.daysLeft} дн.`}
                                      state={state}
                                    />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      {expiringItems.length === 0 && (
                        <p className="gd-empty" role="status">
                          В горизонте {expirationHorizon} дней просроченных и истекающих записей не обнаружено.
                        </p>
                      )}
                    </GlassyPanel>
                  </div>
                )}

                {/* VIEW 6: EXPERT WORKLOAD */}
                {activeView === "workload" && (
                  <div className="gd-analytics">
                    <div className="gd-metric-grid">
                      <GlassyMetric
                        title="Сотрудников / Экспертов"
                        icon={<Users />}
                        value={users.length}
                        detail="активных специалистов"
                      />
                      <GlassyMetric
                        title="Всего задач"
                        icon={<BarChart3 />}
                        value={totalTasks}
                        detail="в системе CRM"
                      />
                      <GlassyMetric
                        title="Исполнение задач"
                        icon={<CheckCircle2 />}
                        value={taskCompletionRate}
                        format="percent"
                        tone="teal"
                        detail={`${completedTasks} завершено`}
                      />
                      <GlassyMetric
                        title="Просрочено задач"
                        icon={<AlertTriangle />}
                        value={
                          tasks.filter(
                            (t) =>
                              t.deadline &&
                              new Date(t.deadline) < now &&
                              t.status !== "done" &&
                              t.status !== "cancelled"
                          ).length
                        }
                        tone="coral"
                        detail="нарушен дедлайн"
                      />
                    </div>

                    <GlassyPanel
                      title="Загрузка и результативность экспертов"
                      subtitle="Распределение активных, завершённых и просроченных задач по специалистам"
                    >
                      <div className="gd-table-scroll">
                        <table>
                          <thead>
                            <tr>
                              <th scope="col">Сотрудник / Эксперт</th>
                              <th scope="col">Специализация</th>
                              <th scope="col">Всего</th>
                              <th scope="col">В работе</th>
                              <th scope="col">Завершено</th>
                              <th scope="col">Просрочено</th>
                              <th scope="col">Выполнение</th>
                            </tr>
                          </thead>
                          <tbody>
                            {users.map((u) => {
                              const userTasks = tasks.filter(
                                (t) =>
                                  t.assigneeId === u.id || (t.assigneeIds && t.assigneeIds.includes(u.id))
                              );
                              const active = userTasks.filter(
                                (t) => t.status === "in_progress" || t.status === "waiting" || t.status === "review"
                              ).length;
                              const done = userTasks.filter((t) => t.status === "done").length;
                              const overdue = userTasks.filter(
                                (t) =>
                                  t.deadline &&
                                  new Date(t.deadline) < now &&
                                  t.status !== "done" &&
                                  t.status !== "cancelled"
                              ).length;
                              const pct =
                                userTasks.length > 0
                                  ? Math.round((done / userTasks.length) * 100)
                                  : 0;

                              return (
                                <tr key={u.id}>
                                  <td>
                                    <div>{u.fullName}</div>
                                    <div style={{ fontSize: "10px", color: "var(--gd-muted)", fontWeight: 550 }}>
                                      {u.email}
                                    </div>
                                  </td>
                                  <td style={{ color: "var(--gd-muted)" }}>
                                    {u.specialization || "—"}
                                  </td>
                                  <td>{userTasks.length}</td>
                                  <td>
                                    <GlassyStatusBadge label={`${active}`} state="ink" />
                                  </td>
                                  <td>
                                    <GlassyStatusBadge label={`${done}`} state="teal" />
                                  </td>
                                  <td>
                                    <GlassyStatusBadge
                                      label={`${overdue}`}
                                      state={overdue > 0 ? "coral" : "ink"}
                                    />
                                  </td>
                                  <td style={{ minWidth: "120px" }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                      <div className="gd-capacity-track" style={{ flex: 1 }}>
                                        <span
                                          className="gd-fill"
                                          data-tone="teal"
                                          style={{ width: `${pct}%` }}
                                        />
                                      </div>
                                      <span style={{ fontSize: "11px", fontWeight: 780 }}>{pct}%</span>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </GlassyPanel>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Mobile Dock */}
          <GlassyDock views={visibleReportViews} active={activeView} select={selectView} />
        </div>

        <footer className="gd-footer">
          <span>
            ПБ-Эксперт CRM · {totalOrgs} организаций · {totalOpos} ОПО · {totalExps} ЭПБ
          </span>
          <span>
            {periodOption.label} ({periodOption.sublabel}) · {comparativeData.currentPeriodTitle}
          </span>
        </footer>
      </div>

      {/* Quick Search Dialog */}
      {modal === "search" && (
        <GlassyQuickSearch
          workspaceName="ПБ-Аналитика"
          views={visibleReportViews}
          select={selectView}
          close={() => setModal(null)}
          extraActions={[
            {
              id: "orgs-without-docs",
              title: `Организации без документов (${orgsWithoutDocs.length})`,
              subtitle: "Открыть список клиентов без загруженных файлов",
              icon: FolderX,
              onSelect: () => setModal("orgsWithoutDocs"),
            },
            {
              id: "export-orgs-xls",
              title: "Выгрузить реестр клиентов (XLS)",
              subtitle: "Excel-отчёт по организациям, ОПО и заключениям ЭПБ",
              icon: FileSpreadsheet,
              onSelect: handleExportOrgsXLS,
            },
            {
              id: "export-tasks-xls",
              title: "Выгрузить реестр задач (XLS)",
              subtitle: "Excel-отчёт по задачам и исполнителям",
              icon: ArrowDownToLine,
              onSelect: handleExportTasksXLS,
            },
          ]}
        />
      )}

      {/* Notifications / Risks Dialog */}
      {modal === "notifications" && (
        <GlassyDialog title="Контроль рисков и просрочек" close={() => setModal(null)}>
          <div className="gd-quick-list">
            {expiredDocs.slice(0, 5).map((doc) => {
              const org = organizations.find((o) => o.id === doc.organizationId);
              return (
                <button
                  key={`doc-${doc.id}`}
                  type="button"
                  onClick={() => org && handleOpenOrganization(org.id)}
                >
                  <FileWarning aria-hidden="true" />
                  <div>
                    <strong>Просрочен документ: {doc.docType}</strong>
                    <small>
                      {org?.name || "Организация"} · до{" "}
                      {new Date(doc.endDate).toLocaleDateString("ru-RU")}
                    </small>
                  </div>
                  <ArrowRight aria-hidden="true" />
                </button>
              );
            })}
            {expiredExps.slice(0, 5).map((exp) => {
              const org = organizations.find((o) => o.id === exp.organizationId);
              return (
                <button
                  key={`exp-${exp.id}`}
                  type="button"
                  onClick={() => org && handleOpenOrganization(org.id)}
                >
                  <AlertTriangle aria-hidden="true" />
                  <div>
                    <strong>Просрочена ЭПБ: {exp.name}</strong>
                    <small>
                      {org?.name || "Организация"} · до{" "}
                      {new Date(exp.endDate).toLocaleDateString("ru-RU")}
                    </small>
                  </div>
                  <ArrowRight aria-hidden="true" />
                </button>
              );
            })}
            {orgsWithoutDocs.length > 0 && (
              <button
                type="button"
                onClick={() => setModal("orgsWithoutDocs")}
              >
                <FolderX aria-hidden="true" />
                <div>
                  <strong>Организации без подгруженных документов: {orgsWithoutDocs.length}</strong>
                  <small>Нажмите, чтобы открыть полный список и перейти к карточке</small>
                </div>
                <ArrowRight aria-hidden="true" />
              </button>
            )}
            {totalAlertsCount === 0 && (
              <p className="gd-empty">Просроченных документов, ЭПБ и пустых карточек нет.</p>
            )}
          </div>
        </GlassyDialog>
      )}

      {/* Organizations Without Documents Modal */}
      {modal === "orgsWithoutDocs" && (
        <GlassyDialog
          title={`Организации без документов (${orgsWithoutDocs.length})`}
          close={() => setModal(null)}
        >
          <div className="gd-quick-list">
            {orgsWithoutDocs.map((org) => (
              <button
                key={org.id}
                type="button"
                onClick={() => handleOpenOrganization(org.id)}
              >
                <Building2 aria-hidden="true" />
                <div>
                  <strong>{org.name}</strong>
                  <small>ИНН: {org.inn} · Нажмите, чтобы загрузить документы</small>
                </div>
                <ArrowRight aria-hidden="true" />
              </button>
            ))}
            {orgsWithoutDocs.length === 0 && (
              <p className="gd-empty">У всех организаций в базе загружен хотя бы один документ.</p>
            )}
          </div>
        </GlassyDialog>
      )}

      <TableColumnsConfigModal
        isOpen={modal === "sectionsConfig"}
        onClose={() => setModal(null)}
        scope={{ type: "reportViews" }}
        title="Подразделы экрана «Отчёты»"
      />
    </div>
  );
};
