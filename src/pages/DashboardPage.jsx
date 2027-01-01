import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { subscribeToHospitalData } from '../services/statsService.js';
import {
  DEPT_NAME_EN,
  DEPT_NAME_SI,
  HOSPITAL_NAME_EN,
  HOSPITAL_NAME_SI,
  SINHALA_MONTHS,
  SINHALA_MONTHS_SHORT,
} from '../utils/constants.js';
import {
  computePeriodMetrics,
  getAllAvailableYears,
  getCurrentMonthStr,
  getPreviousMonthPrefix,
} from '../utils/dateCodes.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Filler,
  Tooltip,
  Legend
);

function GrowthBadge({ currVal, prevVal, compLabel = '' }) {
  const suffix = compLabel ? ` (${compLabel})` : '';
  if (prevVal === 0 && currVal === 0) {
    return <span className="text-slate-400 font-semibold">0%{suffix}</span>;
  }
  if (prevVal === 0 && currVal > 0) {
    return <span className="text-emerald-700 font-bold">+100% ▲{suffix}</span>;
  }
  const pct = Math.round(((currVal - prevVal) / prevVal) * 100);
  if (pct > 0) return <span className="text-emerald-700 font-bold">+{pct}% ▲{suffix}</span>;
  if (pct < 0) return <span className="text-rose-700 font-bold">{pct}% ▼{suffix}</span>;
  return <span className="text-slate-500 font-semibold">0%{suffix}</span>;
}

const KPI_COLORS = {
  teal: 'bg-teal-50 text-teal-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  blue: 'bg-blue-50 text-blue-700',
  amber: 'bg-amber-50 text-amber-700',
};

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [dbExists, setDbExists] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [unitFilter, setUnitFilter] = useState('ALL'); // ALL | OPD | WARDS | PK
  const [subFilter, setSubFilter] = useState('ALL');
  const [periodMode, setPeriodMode] = useState('monthly'); // monthly | yearly
  const [monthVal, setMonthVal] = useState(getCurrentMonthStr());
  const [yearSelection, setYearSelection] = useState('ALL_YEARS');
  const [printTarget, setPrintTarget] = useState('ALL');

  useEffect(() => {
    const unsub = subscribeToHospitalData(
      (nextData, meta) => {
        setData(nextData);
        setDbExists(meta.exists);
        setLoadError('');
      },
      (err) => {
        setLoadError(err?.message || 'Unable to load hospital statistics.');
      }
    );
    return unsub;
  }, []);

  const availableYears = useMemo(() => {
    if (!data) return [new Date().getFullYear()];
    return getAllAvailableYears(data.records, data.wardRecords, data.pkRecords);
  }, [data]);

  const monthlyReportMetrics = useMemo(() => {
    if (!data) return null;
    return {
      all: computePeriodMetrics(data, monthVal),
      clinics: (data.clinics || []).map((clinic) => ({
        ...clinic,
        metrics: computePeriodMetrics(data, monthVal, 'OPD', clinic.id),
      })),
      male: computePeriodMetrics(data, monthVal, 'WARDS', 'w_male'),
      female: computePeriodMetrics(data, monthVal, 'WARDS', 'w_female'),
    };
  }, [data, monthVal]);

  function printMonthlyReport(target = 'ALL') {
    setPrintTarget(target);
    setTimeout(() => {
      document.body.classList.add('monthly-report-print');
      const cleanup = () => document.body.classList.remove('monthly-report-print');
      window.addEventListener('afterprint', cleanup, { once: true });
      window.print();
      setTimeout(cleanup, 1000);
    }, 100);
  }

  const getClinicName = (clinicId) => {
    const found = data?.clinics?.find((c) => c.id === clinicId);
    return found ? found.name : 'හඳුනා නොගත් සායනයකි';
  };

  const subTitle = useMemo(() => {
    if (!data || unitFilter === 'ALL' || subFilter === 'ALL') return '';
    if (unitFilter === 'OPD') return getClinicName(subFilter);
    if (unitFilter === 'WARDS') return data.wardSettings?.[subFilter]?.name || subFilter;
    if (unitFilter === 'PK') {
      return subFilter === 'PK_OPD'
        ? 'බාහිර ප්‍රතිකාර (Outpatient)'
        : 'නේවාසික කාමර 01–06 (Inpatient)';
    }
    return '';
  }, [data, unitFilter, subFilter]);

  const isYearly = periodMode === 'yearly';
  const isAllYears = isYearly && yearSelection === 'ALL_YEARS';
  const selectedYearNum = isAllYears ? null : parseInt(yearSelection, 10);
  const currPrefix = isYearly ? yearSelection : monthVal;
  const prevPrefix = isYearly
    ? isAllYears
      ? null
      : String(selectedYearNum - 1)
    : getPreviousMonthPrefix(monthVal);
  const compLabel = isYearly
    ? isAllYears
      ? 'සියලුම වර්ෂවල එකතුව'
      : `${selectedYearNum - 1} වර්ෂයට`
    : 'පෙර මාසයට';

  const curr = useMemo(
    () => (data ? computePeriodMetrics(data, currPrefix, unitFilter, subFilter) : null),
    [data, currPrefix, unitFilter, subFilter]
  );

  const prev = useMemo(
    () =>
      data && prevPrefix ? computePeriodMetrics(data, prevPrefix, unitFilter, subFilter) : null,
    [data, prevPrefix, unitFilter, subFilter]
  );

  function handleUnitChange(nextUnit) {
    setUnitFilter(nextUnit);
    setSubFilter('ALL');
  }

  // Build sub-filter pill options
  const subFilterOptions = useMemo(() => {
    if (!data || unitFilter === 'ALL') return [];
    if (unitFilter === 'OPD') {
      return [
        { id: 'ALL', label: 'සියලුම සායන සහ OPD (All)' },
        ...(data.clinics || []).map((c) => ({ id: c.id, label: c.name })),
      ];
    }
    if (unitFilter === 'WARDS') {
      return [
        { id: 'ALL', label: 'වාට්ටු දෙකම (Both Wards)' },
        { id: 'w_male', label: 'පිරිමි වාට්ටුව (Male Ward)' },
        { id: 'w_female', label: 'ගැහැණු වාට්ටුව (Female Ward)' },
      ];
    }
    return [
      { id: 'ALL', label: 'සමස්ත පංචකර්ම ඒකකය (All)' },
      { id: 'PK_OPD', label: 'බාහිර ප්‍රතිකාර (Outpatient)' },
      { id: 'PK_INPATIENT', label: 'නේවාසික කාමර 01–06 (Inpatient)' },
    ];
  }, [data, unitFilter]);

  // Build KPI Cards
  const kpiCards = useMemo(() => {
    if (!curr || !data) return [];
    const subTag = subTitle ? ` (${subTitle.split('(')[0].trim()})` : '';
    const allYearsSub = (
      <span className="text-teal-800 font-semibold">
        සියලුම වර්ෂවල එකතුව ({availableYears.length})
      </span>
    );

    if (unitFilter === 'ALL') {
      const allCurr = curr.opdTotal + curr.wardAdmissions + curr.pkTotalSessions;
      const allPrev = prev ? prev.opdTotal + prev.wardAdmissions + prev.pkTotalSessions : 0;
      return [
        {
          title: 'සමස්ත රෝහල් සේවාවන් (All Units)',
          val: allCurr.toLocaleString(),
          icon: 'fa-hospital',
          color: 'teal',
          sub: isAllYears ? allYearsSub : <GrowthBadge currVal={allCurr} prevVal={allPrev} compLabel={compLabel} />,
        },
        {
          title: 'බාහිර සහ සායන රෝගීන් (OPD)',
          val: curr.opdTotal.toLocaleString(),
          icon: 'fa-stethoscope',
          color: 'blue',
          sub: `පළමු: ${curr.opdX} | නැවත: ${curr.opdY}`,
        },
        {
          title: 'නේවාසික වාට්ටු ඇතුළත් වීම්',
          val: curr.wardAdmissions.toLocaleString(),
          icon: 'fa-bed-pulse',
          color: 'emerald',
          sub: `පිරිමි: ${curr.maleAdm} | ගැහැණු: ${curr.femaleAdm}`,
        },
        {
          title: 'පංචකර්ම මුළු ආදායම',
          val: `රු. ${curr.pkTotalIncome.toLocaleString()}`,
          icon: 'fa-coins',
          color: 'amber',
          sub: isAllYears
            ? allYearsSub
            : <GrowthBadge currVal={curr.pkTotalIncome} prevVal={prev?.pkTotalIncome || 0} compLabel={compLabel} />,
        },
      ];
    }

    if (unitFilter === 'OPD') {
      const firstPct = curr.opdTotal > 0 ? Math.round((curr.opdX / curr.opdTotal) * 100) : 0;
      return [
        {
          title: `මුළු රෝගීන්${subTag}`,
          val: curr.opdTotal.toLocaleString(),
          icon: 'fa-users',
          color: 'teal',
          sub: isAllYears
            ? allYearsSub
            : <GrowthBadge currVal={curr.opdTotal} prevVal={prev?.opdTotal || 0} compLabel={compLabel} />,
        },
        {
          title: 'පළමු පැමිණීම් (First Visit - X)',
          val: curr.opdX.toLocaleString(),
          icon: 'fa-user-plus',
          color: 'emerald',
          sub: `සමස්තයෙන් ${firstPct}% කි`,
        },
        {
          title: 'නැවත පැමිණීම් (Repeat Visit - Y)',
          val: curr.opdY.toLocaleString(),
          icon: 'fa-repeat',
          color: 'blue',
          sub: `සමස්තයෙන් ${curr.opdTotal > 0 ? 100 - firstPct : 0}% කි`,
        },
        {
          title: 'පිරිමි / ගැහැණු / ළමා',
          val: `${curr.opdMale} / ${curr.opdFemale} / ${curr.opdChild}`,
          icon: 'fa-children',
          color: 'amber',
          sub:
            subFilter === 'ALL'
              ? `සක්‍රීය සායන: ${data.clinics.filter((c) => c.active !== false).length}`
              : `වාර්තා දින: ${curr.opdRecs.length}`,
        },
      ];
    }

    if (unitFilter === 'WARDS') {
      const isSingleWard = subFilter !== 'ALL';
      return [
        {
          title: `නේවාසික ඇතුළත් වීම්${subTag}`,
          val: curr.wardAdmissions.toLocaleString(),
          icon: 'fa-bed-pulse',
          color: 'emerald',
          sub: isAllYears
            ? allYearsSub
            : <GrowthBadge currVal={curr.wardAdmissions} prevVal={prev?.wardAdmissions || 0} compLabel={compLabel} />,
        },
        isSingleWard
          ? {
              title: 'මුළු ඇඳන් ගණන',
              val: `${data.wardSettings?.[subFilter]?.beds || 20} ඇඳන්`,
              icon: 'fa-bed',
              color: 'teal',
              sub: `භාර වෛද්‍ය: ${data.wardSettings?.[subFilter]?.doctor || '-'}`,
            }
          : {
              title: 'පිරිමි vs ගැහැණු ඇතුළත් වීම්',
              val: `${curr.maleAdm} / ${curr.femaleAdm}`,
              icon: 'fa-venus-mars',
              color: 'teal',
              sub: `පිරිමි වාට්ටුව: ${curr.maleAdm} | ගැහැණු: ${curr.femaleAdm}`,
            },
        {
          title: 'සුව වී පිටව ගිය රෝගීන්',
          val: curr.wardDischarged.toLocaleString(),
          icon: 'fa-person-walking-arrow-right',
          color: 'blue',
          sub: isAllYears
            ? allYearsSub
            : <GrowthBadge currVal={curr.wardDischarged} prevVal={prev?.wardDischarged || 0} compLabel={compLabel} />,
        },
        {
          title: 'සාමාන්‍ය ඇඳන් භාවිතය (Occupancy)',
          val: `${curr.wardOccupancyPct}%`,
          icon: 'fa-chart-line',
          color: 'amber',
          sub: `මුළු නේවාසික දින: ${curr.wardPatientDays}`,
        },
      ];
    }

    // Panchakarma
    if (subFilter === 'PK_OPD') {
      return [
        {
          title: 'බාහිර පංචකර්ම ආදායම',
          val: `රු. ${curr.pkOpdIncome.toLocaleString()}`,
          icon: 'fa-coins',
          color: 'amber',
          sub: isAllYears
            ? allYearsSub
            : <GrowthBadge currVal={curr.pkOpdIncome} prevVal={prev?.pkOpdIncome || 0} compLabel={compLabel} />,
        },
        {
          title: 'බාහිර ප්‍රතිකාර පැමිණීම්',
          val: curr.pkOpdCount.toLocaleString(),
          icon: 'fa-person-walking',
          color: 'teal',
          sub: isAllYears
            ? allYearsSub
            : <GrowthBadge currVal={curr.pkOpdCount} prevVal={prev?.pkOpdCount || 0} compLabel={compLabel} />,
        },
        {
          title: 'දේශීය vs විදේශීය (බාහිර)',
          val: `${curr.pkLocalCount} / ${curr.pkForeignCount}`,
          icon: 'fa-globe',
          color: 'blue',
          sub: `විදේශීය ආදායම: රු. ${curr.pkForeignIncome.toLocaleString()}`,
        },
        {
          title: 'දේශීය බාහිර ආදායම',
          val: `රු. ${curr.pkLocalIncome.toLocaleString()}`,
          icon: 'fa-wallet',
          color: 'emerald',
          sub: `සාමාන්‍ය ගාස්තුව: රු. ${
            curr.pkOpdCount > 0 ? Math.round(curr.pkOpdIncome / curr.pkOpdCount).toLocaleString() : 0
          }`,
        },
      ];
    }

    if (subFilter === 'PK_INPATIENT') {
      const uniqueAdmissionsCount = new Set(
        curr.pkRoomRecs.map((r) => r.admissionNo || r.patientName)
      ).size;
      return [
        {
          title: 'නේවාසික කාමර (01–06) ආදායම',
          val: `රු. ${curr.pkRoomIncome.toLocaleString()}`,
          icon: 'fa-coins',
          color: 'amber',
          sub: isAllYears
            ? allYearsSub
            : <GrowthBadge currVal={curr.pkRoomIncome} prevVal={prev?.pkRoomIncome || 0} compLabel={compLabel} />,
        },
        {
          title: 'නේවාසික කාමර දින (Room Days)',
          val: curr.pkRoomCount.toLocaleString(),
          icon: 'fa-door-closed',
          color: 'emerald',
          sub: `නේවාසික රෝගීන් (Admissions): ${uniqueAdmissionsCount}`,
        },
        {
          title: 'දේශීය vs විදේශීය (නේවාසික)',
          val: `${curr.pkLocalCount} / ${curr.pkForeignCount}`,
          icon: 'fa-globe',
          color: 'blue',
          sub: `විදේශීය ආදායම: රු. ${curr.pkForeignIncome.toLocaleString()}`,
        },
        {
          title: 'දේශීය නේවාසික ආදායම',
          val: `රු. ${curr.pkLocalIncome.toLocaleString()}`,
          icon: 'fa-wallet',
          color: 'teal',
          sub: `සාමාන්‍ය දෛනික ආදායම: රු. ${
            curr.pkRoomCount > 0 ? Math.round(curr.pkRoomIncome / curr.pkRoomCount).toLocaleString() : 0
          }`,
        },
      ];
    }

    return [
      {
        title: 'පංචකර්ම මුළු ආදායම',
        val: `රු. ${curr.pkTotalIncome.toLocaleString()}`,
        icon: 'fa-coins',
        color: 'amber',
        sub: isAllYears
          ? allYearsSub
          : <GrowthBadge currVal={curr.pkTotalIncome} prevVal={prev?.pkTotalIncome || 0} compLabel={compLabel} />,
      },
      {
        title: 'බාහිර ප්‍රතිකාර ආදායම',
        val: `රු. ${curr.pkOpdIncome.toLocaleString()}`,
        icon: 'fa-person-walking',
        color: 'teal',
        sub: `බාහිර පැමිණීම්: ${curr.pkOpdCount}`,
      },
      {
        title: 'නේවාසික කාමර (01–06) ආදායම',
        val: `රු. ${curr.pkRoomIncome.toLocaleString()}`,
        icon: 'fa-door-closed',
        color: 'emerald',
        sub: `නේවාසික කාමර දින: ${curr.pkRoomCount}`,
      },
      {
        title: 'දේශීය vs විදේශීය රෝගීන්',
        val: `${curr.pkLocalCount} / ${curr.pkForeignCount}`,
        icon: 'fa-globe',
        color: 'blue',
        sub: `විදේශීය ආදායම: රු. ${curr.pkForeignIncome.toLocaleString()}`,
      },
    ];
  }, [curr, prev, data, unitFilter, subFilter, subTitle, isAllYears, compLabel, availableYears.length]);

  // Build Charts & Comparative Table
  const viewConfig = useMemo(() => {
    if (!data || !curr) return null;

    const subTag = subTitle ? ` - ${subTitle}` : '';
    const unitLabelMap = {
      ALL: 'සමස්ත රෝහල් සේවාවන් (රෝගීන්)',
      OPD: `බාහිර සහ සායන රෝගීන්${subTag}`,
      WARDS: `නේවාසික වාට්ටු ඇතුළත් වීම්${subTag}`,
      PK: `පංචකර්ම ආදායම (රු.)${subTag}`,
    };

    const buildSideChart = () => {
      if (unitFilter === 'ALL') {
        return {
          title: 'සමස්ත අංශ අනුව බෙදී යාම',
          data: {
            labels: ['බාහිර සහ සායන', 'නේවාසික වාට්ටු', 'පංචකර්ම ඒකකය'],
            datasets: [
              {
                data: [curr.opdTotal, curr.wardAdmissions, curr.pkTotalSessions],
                backgroundColor: ['#0f766e', '#059669', '#d97706'],
              },
            ],
          },
        };
      }
      if (unitFilter === 'OPD') {
        return {
          title: 'පිරිමි / ගැහැණු / ළමා බෙදී යාම',
          data: {
            labels: ['පිරිමි', 'ගැහැණු', 'ළමා'],
            datasets: [
              {
                data: [curr.opdMale, curr.opdFemale, curr.opdChild],
                backgroundColor: ['#0284c7', '#db2777', '#f59e0b'],
              },
            ],
          },
        };
      }
      if (unitFilter === 'WARDS') {
        return subFilter === 'ALL'
          ? {
              title: 'පිරිමි vs ගැහැණු වාට්ටු',
              data: {
                labels: ['පිරිමි වාට්ටුව', 'ගැහැණු වාට්ටුව'],
                datasets: [{ data: [curr.maleAdm, curr.femaleAdm], backgroundColor: ['#0f766e', '#10b981'] }],
              },
            }
          : {
              title: 'ඇතුළත් වීම් vs පිටව යාම්',
              data: {
                labels: ['ඇතුළත් වීම් (+)', 'පිටව යාම් (-)'],
                datasets: [{ data: [curr.wardAdmissions, curr.wardDischarged], backgroundColor: ['#059669', '#e11d48'] }],
              },
            };
      }
      return unitFilter === 'PK' && subFilter === 'ALL' && !isYearly
        ? {
            title: 'බාහිර vs නේවාසික කාමර ආදායම',
            data: {
              labels: ['බාහිර ප්‍රතිකාර ආදායම', 'නේවාසික කාමර (01–06) ආදායම'],
              datasets: [{ data: [curr.pkOpdIncome, curr.pkRoomIncome], backgroundColor: ['#d97706', '#059669'] }],
            },
          }
        : {
            title: 'දේශීය vs විදේශීය ආදායම',
            data: {
              labels: ['දේශීය ආදායම (Local)', 'විදේශීය ආදායම (Foreign)'],
              datasets: [{ data: [curr.pkLocalIncome, curr.pkForeignIncome], backgroundColor: ['#059669', '#d97706'] }],
            },
          };
    };

    const sideChart = buildSideChart();

    // 1. ALL YEARS OVERVIEW
    if (isAllYears) {
      const yearsAsc = [...availableYears].sort((a, b) => a - b);
      const yearStats = yearsAsc.map((y) => {
        const yM = computePeriodMetrics(data, String(y), unitFilter, subFilter);
        const primaryVal =
          unitFilter === 'ALL'
            ? yM.opdTotal + yM.wardAdmissions + yM.pkTotalSessions
            : unitFilter === 'OPD'
              ? yM.opdTotal
              : unitFilter === 'WARDS'
                ? yM.wardAdmissions
                : yM.pkTotalIncome;
        return { year: y, yM, primaryVal };
      });

      return {
        mainTitle: `සියලුම වර්ෂවල විශ්ලේෂණය (${unitLabelMap[unitFilter]})`,
        mainBadge: 'සියලුම වර්ෂ (All Years)',
        mainType: 'bar',
        mainData: {
          labels: yearStats.map((s) => `${s.year} වර්ෂය`),
          datasets: [
            {
              label: unitLabelMap[unitFilter],
              data: yearStats.map((s) => s.primaryVal),
              backgroundColor: unitFilter === 'PK' ? '#d97706' : '#0f766e',
              borderRadius: 6,
            },
          ],
        },
        mainOptions: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } },
        sideChart,
        tableTitle: 'වර්ෂය අනුව සමස්ත වාර්ෂික විශ්ලේෂණ වගුව (All Years)',
        tableSubtitle: unitLabelMap[unitFilter],
        tableType: 'ALL_YEARS',
        tableRows: yearStats,
      };
    }

    // 2. SINGLE SELECTED YEAR (12 months breakdown)
    if (isYearly) {
      const yearVal = parseInt(yearSelection, 10);
      const rows = [];
      for (let m = 1; m <= 12; m += 1) {
        const mPad = String(m).padStart(2, '0');
        const cM = computePeriodMetrics(data, `${yearVal}-${mPad}`, unitFilter, subFilter);
        const cVal =
          unitFilter === 'ALL'
            ? cM.opdTotal + cM.wardAdmissions + cM.pkTotalSessions
            : unitFilter === 'OPD'
              ? cM.opdTotal
              : unitFilter === 'WARDS'
                ? cM.wardAdmissions
                : cM.pkTotalIncome;
        rows.push({ monthName: SINHALA_MONTHS[m - 1], cVal });
      }
      const annualTotal = rows.reduce((s, r) => s + r.cVal, 0);

      return {
        mainTitle: `${yearVal} වර්ෂයේ මාසික විශ්ලේෂණය (${unitLabelMap[unitFilter]})`,
        mainBadge: `${yearVal} වර්ෂය`,
        mainType: 'bar',
        mainData: {
          labels: SINHALA_MONTHS_SHORT,
          datasets: [
            {
              label: `${yearVal} වර්ෂය`,
              data: rows.map((r) => r.cVal),
              backgroundColor: unitFilter === 'PK' ? '#d97706' : '#0f766e',
              borderRadius: 6,
            },
          ],
        },
        mainOptions: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } },
        sideChart,
        tableTitle: `${yearVal} වර්ෂයේ මාසික විශ්ලේෂණ වගුව`,
        tableSubtitle: unitLabelMap[unitFilter],
        tableType: 'SINGLE_YEAR',
        tableRows: rows,
        annualTotal,
        isCurrency: unitFilter === 'PK',
      };
    }

    // 3. MONTHLY DEEP ANALYTICS
    if (unitFilter === 'ALL') {
      const summaryRows = [
        { unit: '1. බාහිර රෝගී අංශය සහ සායන (OPD)', prevV: prev.opdTotal, currV: curr.opdTotal, detail: `පළමු: ${curr.opdX} | නැවත: ${curr.opdY}` },
        { unit: '2. නේවාසික වාට්ටු - නොමිලේ (Wards)', prevV: prev.wardAdmissions, currV: curr.wardAdmissions, detail: `පිරිමි: ${curr.maleAdm} | ගැහැණු: ${curr.femaleAdm} | පිටව ගිය: ${curr.wardDischarged}` },
        { unit: '3. පංචකර්ම ඒකකය - ප්‍රතිකාර වාර', prevV: prev.pkTotalSessions, currV: curr.pkTotalSessions, detail: `බාහිර: ${curr.pkOpdCount} | කාමර දින: ${curr.pkRoomCount}` },
        { unit: '3B. පංචකර්ම මුළු ආදායම (රු.)', prevV: prev.pkTotalIncome, currV: curr.pkTotalIncome, detail: `දේශීය: රු. ${curr.pkLocalIncome.toLocaleString()} | විදේශීය: රු. ${curr.pkForeignIncome.toLocaleString()}`, isMoney: true },
      ];
      return {
        mainTitle: `සියලුම අංශවල මාසික සංසන්දනය (${currPrefix} vs ${prevPrefix})`,
        mainBadge: `${currPrefix} (vs ${prevPrefix})`,
        mainType: 'bar',
        mainData: {
          labels: ['බාහිර සහ සායන (OPD)', 'නේවාසික වාට්ටු ඇතුළත් වීම්', 'පංචකර්ම බාහිර', 'පංචකර්ම නේවාසික කාමර'],
          datasets: [
            { label: `පෙර මාසය (${prevPrefix})`, data: [prev.opdTotal, prev.wardAdmissions, prev.pkOpdCount, prev.pkRoomCount], backgroundColor: '#94a3b8', borderRadius: 6 },
            { label: `තෝරාගත් මාසය (${currPrefix})`, data: [curr.opdTotal, curr.wardAdmissions, curr.pkOpdCount, curr.pkRoomCount], backgroundColor: '#0f766e', borderRadius: 6 },
          ],
        },
        mainOptions: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } },
        sideChart,
        tableTitle: 'සියලුම අංශවල සාරාංශ සංසන්දනය',
        tableSubtitle: `${currPrefix} සහ ${prevPrefix} සංසන්දනය`,
        tableType: 'MONTHLY_ALL',
        tableRows: summaryRows,
      };
    }

    if (unitFilter === 'OPD') {
      if (subFilter === 'ALL') {
        const clinicBreakdown = (data.clinics || [])
          .map((c) => {
            const cRecs = curr.opdRecs.filter((r) => r.clinicId === c.id);
            const x = cRecs.reduce((s, r) => s + (Number(r.a) || 0) + (Number(r.b) || 0) + (Number(r.c) || 0), 0);
            const y = cRecs.reduce((s, r) => s + (Number(r.d) || 0) + (Number(r.e) || 0) + (Number(r.f) || 0), 0);
            const male = cRecs.reduce((s, r) => s + (Number(r.a) || 0) + (Number(r.d) || 0), 0);
            const female = cRecs.reduce((s, r) => s + (Number(r.b) || 0) + (Number(r.e) || 0), 0);
            const child = cRecs.reduce((s, r) => s + (Number(r.c) || 0) + (Number(r.f) || 0), 0);
            return { name: c.name, x, y, male, female, child, total: x + y };
          })
          .sort((a, b) => b.total - a.total);

        return {
          mainTitle: 'සායන අනුව රෝගීන් සංඛ්‍යාව (පළමු vs නැවත පැමිණීම්)',
          mainBadge: currPrefix,
          mainType: 'bar',
          mainData: {
            labels: clinicBreakdown.map((c) => c.name.split('(')[0].trim()),
            datasets: [
              { label: 'පළමු පැමිණීම (X)', data: clinicBreakdown.map((c) => c.x), backgroundColor: '#0f766e', borderRadius: 6 },
              { label: 'නැවත පැමිණීම (Y)', data: clinicBreakdown.map((c) => c.y), backgroundColor: '#2563eb', borderRadius: 6 },
            ],
          },
          mainOptions: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } } },
          sideChart,
          tableTitle: `සායන අනුව සවිස්තර විශ්ලේෂණය (${currPrefix})`,
          tableSubtitle: `මුළු රෝගීන්: ${curr.opdTotal}`,
          tableType: 'MONTHLY_OPD',
          tableRows: clinicBreakdown,
        };
      }

      const sortedRecs = [...curr.opdRecs].sort((a, b) => a.date.localeCompare(b.date));
      return {
        mainTitle: `${subTitle} - දෛනික පැමිණීම් (${currPrefix})`,
        mainBadge: currPrefix,
        mainType: 'bar',
        mainData: {
          labels: sortedRecs.map((r) => r.date.slice(5)),
          datasets: [
            { label: 'පළමු පැමිණීම (X)', data: sortedRecs.map((r) => (Number(r.a) || 0) + (Number(r.b) || 0) + (Number(r.c) || 0)), backgroundColor: '#0f766e', borderRadius: 5 },
            { label: 'නැවත පැමිණීම (Y)', data: sortedRecs.map((r) => (Number(r.d) || 0) + (Number(r.e) || 0) + (Number(r.f) || 0)), backgroundColor: '#2563eb', borderRadius: 5 },
          ],
        },
        mainOptions: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } } },
        sideChart,
        tableTitle: `${subTitle} - දිනෙන් දින සටහන් (${currPrefix})`,
        tableSubtitle: `මුළු රෝගීන්: ${curr.opdTotal}`,
        tableType: 'MONTHLY_OPD_SINGLE',
        tableRows: sortedRecs.map((r) => {
          const x = (Number(r.a) || 0) + (Number(r.b) || 0) + (Number(r.c) || 0);
          const y = (Number(r.d) || 0) + (Number(r.e) || 0) + (Number(r.f) || 0);
          return {
            name: r.date,
            x,
            y,
            male: (Number(r.a) || 0) + (Number(r.d) || 0),
            female: (Number(r.b) || 0) + (Number(r.e) || 0),
            child: (Number(r.c) || 0) + (Number(r.f) || 0),
            total: x + y,
          };
        }),
      };
    }

    if (unitFilter === 'WARDS') {
      const sortedW = [...curr.wRecs].sort((a, b) => a.date.localeCompare(b.date));
      const uniqueDates = [...new Set(sortedW.map((r) => r.date))];
      const datasets = [];
      if (subFilter === 'ALL' || subFilter === 'w_male') {
        datasets.push({
          label: 'පිරිමි වාට්ටුව (ඉතිරි රෝගීන්)',
          data: uniqueDates.map((d) => sortedW.find((r) => r.date === d && r.wardId === 'w_male')?.remaining ?? null),
          borderColor: '#0f766e',
          backgroundColor: 'rgba(15,118,110,0.12)',
          tension: 0.3,
          fill: true,
        });
      }
      if (subFilter === 'ALL' || subFilter === 'w_female') {
        datasets.push({
          label: 'ගැහැණු වාට්ටුව (ඉතිරි රෝගීන්)',
          data: uniqueDates.map((d) => sortedW.find((r) => r.date === d && r.wardId === 'w_female')?.remaining ?? null),
          borderColor: '#10b981',
          backgroundColor: 'rgba(16,185,129,0.12)',
          tension: 0.3,
          fill: true,
        });
      }
      const wardIds = subFilter === 'ALL' ? ['w_male', 'w_female'] : [subFilter];
      const wardRows = wardIds.map((wId) => {
        const list = curr.wRecs.filter((r) => r.wardId === wId);
        return {
          id: wId,
          name: data.wardSettings?.[wId]?.name || wId,
          beds: data.wardSettings?.[wId]?.beds || 20,
          adm: list.reduce((s, r) => s + (Number(r.admitted) || 0), 0),
          dis: list.reduce((s, r) => s + (Number(r.discharged) || 0), 0),
          days: list.reduce((s, r) => s + (Number(r.remaining) || 0), 0),
        };
      });

      return {
        mainTitle: `${subFilter === 'ALL' ? 'වාට්ටුවල' : subTitle} දෛනික නේවාසික රෝගීන් ප්‍රවණතාව (${currPrefix})`,
        mainBadge: currPrefix,
        mainType: 'line',
        mainData: { labels: uniqueDates.map((d) => d.slice(5)), datasets },
        mainOptions: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } },
        sideChart,
        tableTitle: `නේවාසික වාට්ටු විශ්ලේෂණය (${currPrefix})`,
        tableSubtitle: `ඇඳන් භාවිතය: ${curr.wardOccupancyPct}%`,
        tableType: 'MONTHLY_WARDS',
        tableRows: wardRows,
      };
    }

    // Monthly Panchakarma
    const tStats = {};
    curr.pRecs
      .filter((r) => r.status !== 'vacant')
      .forEach((r) => {
        if (Array.isArray(r.treatments) && r.treatments.length > 0) {
          r.treatments.forEach((t) => {
            const key = t.treatmentName || 'ප්‍රතිකාරය';
            if (!tStats[key]) tStats[key] = { name: key, count: 0, revenue: 0 };
            tStats[key].count += 1;
            tStats[key].revenue += Number(t.fee) || 0;
          });
        } else if (r.treatmentName) {
          const key = r.treatmentName;
          if (!tStats[key]) tStats[key] = { name: key, count: 0, revenue: 0 };
          tStats[key].count += 1;
          tStats[key].revenue += Number(r.fee) || 0;
        }
      });
    const topTreatments = Object.values(tStats).sort((a, b) => b.revenue - a.revenue);

    return {
      mainTitle: `පංචකර්ම ප්‍රතිකාර ආදායම් විශ්ලේෂණය${subTag} (${currPrefix})`,
      mainBadge: currPrefix,
      mainType: 'bar',
      mainData: {
        labels: topTreatments.map((t) => t.name.split('(')[0].trim()),
        datasets: [{ label: 'ප්‍රතිකාර ආදායම (රු.)', data: topTreatments.map((t) => t.revenue), backgroundColor: '#d97706', borderRadius: 6 }],
      },
      mainOptions: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } },
      sideChart,
      tableTitle: `පංචකර්ම ප්‍රතිකාර ඉල්ලුම සහ ආදායම් වගුව${subTag} (${currPrefix})`,
      tableSubtitle: `මුළු ආදායම: රු. ${curr.pkTotalIncome.toLocaleString()}`,
      tableType: 'MONTHLY_PK',
      tableRows: topTreatments,
    };
  }, [data, curr, prev, currPrefix, prevPrefix, unitFilter, subFilter, subTitle, isYearly, isAllYears, yearSelection, availableYears]);

  if (loadError) {
    return (
      <div className="ayurveda-card rounded-2xl p-6 text-center space-y-2 border-rose-200">
        <p className="font-bold text-rose-700">Failed to load statistics</p>
        <p className="text-xs text-slate-600">{loadError}</p>
      </div>
    );
  }

  if (!data || !viewConfig) {
    return (
      <div className="ayurveda-card rounded-2xl p-10 text-center text-teal-900">
        <i className="fa-solid fa-spinner animate-spin text-2xl mb-2" />
        <p className="text-sm font-bold">Loading hospital analytics…</p>
      </div>
    );
  }

  const unitButtons = [
    { id: 'ALL', label: 'සියලුම අංශ (All Units)', icon: 'fa-layer-group', active: 'bg-slate-900 text-white' },
    { id: 'OPD', label: '1. බාහිර සහ සායන', icon: 'fa-stethoscope', active: 'bg-teal-800 text-white' },
    { id: 'WARDS', label: '2. නේවාසික වාට්ටු', icon: 'fa-bed-pulse', active: 'bg-emerald-800 text-white' },
    { id: 'PK', label: '3. පංචකර්ම ඒකකය', icon: 'fa-spa', active: 'bg-amber-700 text-white' },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <section className="ayurveda-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <span className="text-xs font-bold text-teal-800">
              {DEPT_NAME_SI} • {HOSPITAL_NAME_SI}
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              සංඛ්‍යා ලේඛන විශ්ලේෂණය (Monthly, Yearly &amp; All Years)
            </h2>
            <p className="text-xs text-slate-500">
              Live data from Realtime Database (`/molligoda_hospital_data`)
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link to="/opd" className="px-3 py-1.5 rounded-xl text-xs font-bold bg-teal-50 text-teal-900 border border-teal-200 hover:bg-teal-100">
              OPD
            </Link>
            <Link to="/wards" className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100">
              Wards
            </Link>
            <Link to="/panchakarma" className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100">
              Panchakarma
            </Link>
          </div>
        </div>

        {!dbExists && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-950 font-medium">
            <i className="fa-solid fa-circle-info mr-1.5 text-amber-600" />
            No records in <code>/molligoda_hospital_data</code> yet. Start adding entries (or load sample data as Admin) in <strong>Phase 6</strong>.
          </div>
        )}

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {unitButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => handleUnitChange(btn.id)}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-1.5 ${
                  unitFilter === btn.id
                    ? `${btn.active} shadow-xs`
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <i className={`fa-solid ${btn.icon}`} />
                <span>{btn.label}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 bg-slate-50 p-2 rounded-xl border border-slate-200">
            <div className="inline-flex rounded-lg bg-white p-0.5 border border-slate-300">
              <button
                type="button"
                onClick={() => setPeriodMode('monthly')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition ${
                  periodMode === 'monthly'
                    ? 'bg-teal-800 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                මාසික (Monthly)
              </button>
              <button
                type="button"
                onClick={() => setPeriodMode('yearly')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition ${
                  periodMode === 'yearly'
                    ? 'bg-teal-800 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                වාර්ෂික (Yearly)
              </button>
            </div>

            {periodMode === 'monthly' ? (
              <input
                type="month"
                value={monthVal}
                onChange={(e) => setMonthVal(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs sm:text-sm font-bold text-slate-800 bg-white"
              />
            ) : (
              <select
                value={yearSelection}
                onChange={(e) => setYearSelection(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs sm:text-sm font-bold text-slate-800 bg-white"
              >
                <option value="ALL_YEARS">සියලුම වර්ෂවල විශ්ලේෂණය (All Years)</option>
                {availableYears.map((y) => (
                  <option key={y} value={String(y)}>
                    {y} වර්ෂය
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="no-print pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-slate-700">මාසික මුද්‍රණ වාර්තා / Monthly Print Reports</p>
            <p className="text-[11px] text-slate-500">Selected month: {monthVal} • Any month/year available</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => printMonthlyReport('ALL')}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
            >
              <i className="fa-solid fa-print mr-1" /> Full Monthly Report
            </button>
            {[
              ['OPD', 'Print OPD Only'],
              ['CLINICS', 'Print Clinics Only'],
              ['WARDS', 'Print Wards Only'],
              ['DISPENSARY', 'Print Dispensary Only'],
              ['PK', 'Print Panchakarma Only'],
            ].map(([target, label]) => (
              <button
                key={target}
                type="button"
                onClick={() => printMonthlyReport(target)}
                className="px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 text-xs font-bold"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Sub-Filter Pills */}
        {unitFilter !== 'ALL' && (
          <div className="pt-3 border-t border-slate-200/80 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
              <i className="fa-solid fa-filter text-teal-700" />
              <span>උප-අංශය:</span>
            </span>
            {subFilterOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSubFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition ${
                  subFilter === opt.id
                    ? unitFilter === 'WARDS'
                      ? 'bg-emerald-800 text-white border-emerald-900'
                      : unitFilter === 'PK'
                        ? 'bg-amber-700 text-white border-amber-800'
                        : 'bg-teal-800 text-white border-teal-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((c) => (
          <div key={c.title} className="ayurveda-card rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-500">{c.title}</p>
                <p className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1 truncate">
                  {c.val}
                </p>
              </div>
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center text-lg shrink-0 ${
                  KPI_COLORS[c.color] || KPI_COLORS.teal
                }`}
              >
                <i className={`fa-solid ${c.icon}`} />
              </div>
            </div>
            <p className="text-xs mt-3 font-medium text-slate-600">{c.sub}</p>
          </div>
        ))}
      </section>

      {/* Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 ayurveda-card rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="font-bold text-slate-800 flex items-center gap-2 text-sm sm:text-base">
              <i className="fa-solid fa-chart-column text-teal-700" />
              <span>{viewConfig.mainTitle}</span>
            </h3>
            <span className="text-xs font-bold bg-teal-50 text-teal-800 px-2.5 py-1 rounded-full border border-teal-200">
              {viewConfig.mainBadge}
            </span>
          </div>
          <div className="relative h-72 w-full">
            {viewConfig.mainType === 'line' ? (
              <Line data={viewConfig.mainData} options={viewConfig.mainOptions} />
            ) : (
              <Bar data={viewConfig.mainData} options={viewConfig.mainOptions} />
            )}
          </div>
        </div>

        <div className="ayurveda-card rounded-2xl p-6">
          <h3 className="font-bold text-slate-800 flex items-center gap-2 text-sm sm:text-base mb-4">
            <i className="fa-solid fa-chart-pie text-amber-700" />
            <span>{viewConfig.sideChart.title}</span>
          </h3>
          <div className="relative h-72 w-full flex items-center justify-center">
            <Doughnut
              data={viewConfig.sideChart.data}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom' } },
              }}
            />
          </div>
        </div>
      </section>

      {/* Comparative Summary Table */}
      <section className="ayurveda-card rounded-2xl overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-slate-800 flex items-center gap-2 text-sm sm:text-base">
            <i className="fa-solid fa-table text-teal-700" />
            <span>{viewConfig.tableTitle}</span>
          </h3>
          <span className="text-xs text-slate-500 font-semibold">{viewConfig.tableSubtitle}</span>
        </div>

        <div className="overflow-x-auto">
          {viewConfig.tableType === 'ALL_YEARS' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">වර්ෂය</th>
                  <th className="px-4 py-3 text-right">බාහිර සහ සායන</th>
                  <th className="px-4 py-3 text-right">නේවාසික ඇතුළත් වීම්</th>
                  <th className="px-4 py-3 text-right">පංචකර්ම වාර</th>
                  <th className="px-4 py-3 text-right">පංචකර්ම ආදායම</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {viewConfig.tableRows.map((s) => (
                  <tr key={s.year} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-extrabold text-slate-900">{s.year} වර්ෂය</td>
                    <td className="px-4 py-3 text-right font-semibold text-teal-800">{s.yM.opdTotal.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-800">{s.yM.wardAdmissions.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-700">{s.yM.pkTotalSessions.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-extrabold text-amber-800">රු. {s.yM.pkTotalIncome.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-100 font-extrabold text-slate-900 border-t-2 border-slate-300">
                <tr>
                  <td className="px-4 py-3">සියලුම වර්ෂවල එකතුව</td>
                  <td className="px-4 py-3 text-right text-teal-900">{curr.opdTotal.toLocaleString()}</td>
                  <td className="px-4 py-3 text-right text-emerald-900">{curr.wardAdmissions.toLocaleString()}</td>
                  <td className="px-4 py-3 text-right">{curr.pkTotalSessions.toLocaleString()}</td>
                  <td className="px-4 py-3 text-right text-amber-900">රු. {curr.pkTotalIncome.toLocaleString()}</td>
                </tr>
              </tfoot>
            </table>
          )}

          {viewConfig.tableType === 'SINGLE_YEAR' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">මාසය</th>
                  <th className="px-4 py-3 text-right">{yearSelection} වර්ෂය</th>
                  <th className="px-4 py-3 text-right">වාර්ෂික ප්‍රතිශතය (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {viewConfig.tableRows.map((r) => {
                  const pct = viewConfig.annualTotal > 0 ? Math.round((r.cVal / viewConfig.annualTotal) * 100) : 0;
                  return (
                    <tr key={r.monthName} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-bold text-slate-800">{r.monthName}</td>
                      <td className="px-4 py-2.5 text-right font-extrabold text-slate-900">
                        {viewConfig.isCurrency ? 'රු. ' : ''}{r.cVal.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-teal-800">{pct}%</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-100 font-extrabold text-slate-900 border-t-2 border-slate-300">
                <tr>
                  <td className="px-4 py-3">{yearSelection} වර්ෂයේ මුළු එකතුව</td>
                  <td className="px-4 py-3 text-right">
                    {viewConfig.isCurrency ? 'රු. ' : ''}{viewConfig.annualTotal.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right">100%</td>
                </tr>
              </tfoot>
            </table>
          )}

          {viewConfig.tableType === 'MONTHLY_ALL' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">රෝහල් අංශය</th>
                  <th className="px-4 py-3 text-right">පෙර මාසය ({prevPrefix})</th>
                  <th className="px-4 py-3 text-right">තෝරාගත් මාසය ({currPrefix})</th>
                  <th className="px-4 py-3">විශේෂ විස්තර</th>
                  <th className="px-4 py-3 text-center">වෙනස</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {viewConfig.tableRows.map((r) => (
                  <tr key={r.unit} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold text-slate-900">{r.unit}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-600">
                      {r.isMoney ? 'රු. ' : ''}{r.prevV.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold text-slate-900">
                      {r.isMoney ? 'රු. ' : ''}{r.currV.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{r.detail}</td>
                    <td className="px-4 py-3 text-center text-xs">
                      <GrowthBadge currVal={r.currV} prevVal={r.prevV} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {(viewConfig.tableType === 'MONTHLY_OPD' || viewConfig.tableType === 'MONTHLY_OPD_SINGLE') && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">{viewConfig.tableType === 'MONTHLY_OPD' ? 'සායනය' : 'දිනය'}</th>
                  <th className="px-4 py-3 text-center">පළමු (X)</th>
                  <th className="px-4 py-3 text-center">නැවත (Y)</th>
                  <th className="px-4 py-3 text-center">පිරිමි</th>
                  <th className="px-4 py-3 text-center">ගැහැණු</th>
                  <th className="px-4 py-3 text-center">ළමා</th>
                  <th className="px-4 py-3 text-right">මුළු රෝගීන්</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {viewConfig.tableRows.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-400">මෙම මාසයේ දත්ත නොමැත.</td></tr>
                ) : (
                  viewConfig.tableRows.map((c) => (
                    <tr key={c.name} className="hover:bg-teal-50/40">
                      <td className="px-4 py-3 font-bold text-slate-900">{c.name}</td>
                      <td className="px-4 py-3 text-center font-semibold text-teal-800">{c.x}</td>
                      <td className="px-4 py-3 text-center font-semibold text-blue-800">{c.y}</td>
                      <td className="px-4 py-3 text-center">{c.male}</td>
                      <td className="px-4 py-3 text-center">{c.female}</td>
                      <td className="px-4 py-3 text-center">{c.child}</td>
                      <td className="px-4 py-3 text-right font-extrabold text-slate-900">{c.total}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {viewConfig.tableType === 'MONTHLY_WARDS' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">වාට්ටුව</th>
                  <th className="px-4 py-3 text-center">මුළු ඇඳන්</th>
                  <th className="px-4 py-3 text-center">ඇතුළත් වීම් (+)</th>
                  <th className="px-4 py-3 text-center">පිටව යාම් (-)</th>
                  <th className="px-4 py-3 text-right">නේවාසික දින (Patient Days)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {viewConfig.tableRows.map((w) => (
                  <tr key={w.id} className="hover:bg-emerald-50/40">
                    <td className="px-4 py-3 font-bold text-slate-900">{w.name}</td>
                    <td className="px-4 py-3 text-center">{w.beds}</td>
                    <td className="px-4 py-3 text-center font-bold text-teal-800">+{w.adm}</td>
                    <td className="px-4 py-3 text-center font-bold text-rose-700">-{w.dis}</td>
                    <td className="px-4 py-3 text-right font-extrabold text-slate-900">{w.days}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {viewConfig.tableType === 'MONTHLY_PK' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">ප්‍රතිකාරයේ නම</th>
                  <th className="px-4 py-3 text-center">සිදු කළ වාර ගණන</th>
                  <th className="px-4 py-3 text-right">මුළු ප්‍රතිකාර ආදායම (රු.)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {viewConfig.tableRows.length === 0 ? (
                  <tr><td colSpan={3} className="px-4 py-6 text-center text-slate-400">මෙම මාසයේ ප්‍රතිකාර දත්ත නොමැත.</td></tr>
                ) : (
                  viewConfig.tableRows.map((t) => (
                    <tr key={t.name} className="hover:bg-amber-50/40">
                      <td className="px-4 py-3 font-bold text-slate-900">{t.name}</td>
                      <td className="px-4 py-3 text-center font-semibold">{t.count}</td>
                      <td className="px-4 py-3 text-right font-extrabold text-emerald-900">
                        රු. {t.revenue.toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {monthlyReportMetrics && (
        <section className="monthly-print-report" aria-hidden="true">
          <div className="print-report-header">
            <p>{DEPT_NAME_SI} / {DEPT_NAME_EN}</p>
            <h1>{HOSPITAL_NAME_SI} / {HOSPITAL_NAME_EN}</h1>
            <h2>
              මාසික සංඛ්‍යාලේඛන වාර්තාව / Monthly Statistics Report — {monthVal}
            </h2>
            <p>මුද්‍රණ දිනය / Print Date: {new Date().toLocaleString()}</p>
          </div>

          {(printTarget === 'ALL' || printTarget === 'OPD') && (
            <div className="print-report-section">
              <h3>1. බාහිර රෝගී / OPD</h3>
              <table className="gov-table">
                <thead><tr><th>Metric</th><th>Value</th></tr></thead>
                <tbody>
                  <tr><td>First visits (X)</td><td>{monthlyReportMetrics.all.opdX}</td></tr>
                  <tr><td>Repeat visits (Y)</td><td>{monthlyReportMetrics.all.opdY}</td></tr>
                  <tr><td>Total OPD patients</td><td>{monthlyReportMetrics.all.opdTotal}</td></tr>
                  <tr><td>Male / Female / Children</td><td>{monthlyReportMetrics.all.opdMale} / {monthlyReportMetrics.all.opdFemale} / {monthlyReportMetrics.all.opdChild}</td></tr>
                </tbody>
              </table>
            </div>
          )}

          {(printTarget === 'ALL' || printTarget === 'CLINICS') && (
            <div className="print-report-section">
              <h3>2. සායන / Clinics</h3>
              <table className="gov-table">
                <thead><tr><th>Clinic</th><th>First (X)</th><th>Repeat (Y)</th><th>Total</th></tr></thead>
                <tbody>
                  {monthlyReportMetrics.clinics.length === 0 ? (
                    <tr><td colSpan={4}>0</td></tr>
                  ) : monthlyReportMetrics.clinics.map((clinic) => (
                    <tr key={clinic.id}>
                      <td>{clinic.name}</td><td>{clinic.metrics.opdX}</td><td>{clinic.metrics.opdY}</td><td>{clinic.metrics.opdTotal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {(printTarget === 'ALL' || printTarget === 'WARDS') && (
            <div className="print-report-section">
              <h3>3. නොමිලේ නේවාසික වාට්ටු / Free Inpatient Wards</h3>
              <table className="gov-table">
                <thead><tr><th>Ward</th><th>Admissions</th><th>Discharges</th><th>Patient Days</th></tr></thead>
                <tbody>
                  <tr><td>Male / පිරිමි</td><td>{monthlyReportMetrics.male.wardAdmissions}</td><td>{monthlyReportMetrics.male.wardDischarged}</td><td>{monthlyReportMetrics.male.wardPatientDays}</td></tr>
                  <tr><td>Female / ගැහැණු</td><td>{monthlyReportMetrics.female.wardAdmissions}</td><td>{monthlyReportMetrics.female.wardDischarged}</td><td>{monthlyReportMetrics.female.wardPatientDays}</td></tr>
                </tbody>
              </table>
            </div>
          )}

          {(printTarget === 'ALL' || printTarget === 'DISPENSARY') && (
            <div className="print-report-section">
              <h3>4. ඖෂධ දෙපාර්තමේන්තුව / Dispensary</h3>
              <table className="gov-table">
                <thead><tr><th>Metric</th><th>Value</th></tr></thead>
                <tbody><tr><td>Patients / prescriptions</td><td>0</td></tr><tr><td>Revenue</td><td>Rs. 0</td></tr></tbody>
              </table>
              <p className="print-note">No dispensary data source is currently stored in this application.</p>
            </div>
          )}

          {(printTarget === 'ALL' || printTarget === 'PK') && (
            <div className="print-report-section">
              <h3>5. පංචකර්ම ඒකකය / Panchakarma Unit</h3>
              <table className="gov-table">
                <thead><tr><th>Section</th><th>Count / Sessions</th><th>Revenue</th></tr></thead>
                <tbody>
                  <tr><td>OPD</td><td>{monthlyReportMetrics.all.pkOpdCount}</td><td>Rs. {monthlyReportMetrics.all.pkOpdIncome.toLocaleString()}</td></tr>
                  <tr><td>Inpatient Rooms</td><td>{monthlyReportMetrics.all.pkRoomCount}</td><td>Rs. {monthlyReportMetrics.all.pkRoomIncome.toLocaleString()}</td></tr>
                  <tr><td><strong>Total</strong></td><td><strong>{monthlyReportMetrics.all.pkTotalSessions}</strong></td><td><strong>Rs. {monthlyReportMetrics.all.pkTotalIncome.toLocaleString()}</strong></td></tr>
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
