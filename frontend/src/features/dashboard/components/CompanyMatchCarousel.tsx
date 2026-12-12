// src/components/CompanyMatchCarousel.tsx

'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';

import {
  Building2,
  ChevronDown,
  MapPin,
  Briefcase,
  Clock,
  DollarSign,
  Users,
  CheckCircle2,
  type LucideIcon,
} from 'lucide-react';

// ADDED: hover lift for buttons (no lift while disabled, respects reduced motion).
const BTN_MOTION =
  'transition-all duration-200 ease-out hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0 disabled:hover:translate-y-0';

export interface CompanyMatch {
  company: string;
  match: number;
  reason: string;
  location: string;
  jobType: string;
  experienceLevel: string;
  salary: string;
  teamSize: string;
  requirements: string[];
  top_job_url?: string;
}

interface CompanyMatchCarouselProps {
  companies: CompanyMatch[];
}

// How many company cards are shown per page.
const PAGE_SIZE = 3;

// ───────────── Location filter: Region -> City ("ladder") ─────────────
// Level 1 is a region (or "Remote"). Once a region is chosen, level 2 lists that
// region's cities so the user can narrow down further. Picking only a region shows
// every company in it, including all of its cities.
//
// jsearch_client.py builds `location` from job_city, job_state, job_country, e.g.
// "Makati, Metro Manila, Philippines". We split that on commas and compare each
// part with the names below (ignoring accents, case and a "City" suffix), so
// "Manila" does not accidentally match "Makati, Metro Manila".
//
// To add a place: add it to the right region. `aliases` are other spellings a
// posting might use. `keywords` are province / region names that also mean
// "somewhere in this region" (a city name in `cities` is always included).
type PhCity = { name: string; aliases?: string[] };
type PhRegion = { name: string; keywords: string[]; cities: PhCity[] };

const REMOTE = 'Remote';
// Joins region + city in one option value when a city is picked from the Region box.
const CITY_SEP = '::';

const PH_REGIONS: PhRegion[] = [
  {
    name: 'Metro Manila',
    keywords: ['Metro Manila', 'National Capital Region', 'NCR'],
    cities: [
      { name: 'Manila' },
      { name: 'Quezon City' },
      { name: 'Makati' },
      { name: 'Taguig', aliases: ['BGC', 'Bonifacio Global City', 'Fort Bonifacio'] },
      { name: 'Pasig' },
      { name: 'Mandaluyong' },
      { name: 'Pasay' },
      { name: 'Parañaque' },
      { name: 'Muntinlupa' },
      { name: 'San Juan' },
      { name: 'Caloocan' },
      { name: 'Las Piñas' },
      { name: 'Marikina' },
      { name: 'Valenzuela' },
      { name: 'Malabon' },
      { name: 'Navotas' },
    ],
  },
  {
    name: 'Calabarzon',
    keywords: ['Calabarzon', 'Region IV-A', 'Cavite', 'Laguna', 'Batangas', 'Rizal'],
    cities: [
      { name: 'Antipolo' },
      { name: 'Bacoor' },
      { name: 'Dasmariñas' },
      { name: 'Imus' },
      { name: 'Calamba' },
      { name: 'Santa Rosa' },
      { name: 'Biñan' },
      { name: 'Lipa' },
      { name: 'Batangas City' },
      { name: 'Lucena' },
    ],
  },
  {
    name: 'Central Luzon',
    keywords: ['Central Luzon', 'Region III', 'Pampanga', 'Bulacan', 'Zambales', 'Tarlac', 'Nueva Ecija', 'Bataan', 'Aurora'],
    cities: [
      { name: 'Angeles', aliases: ['Clark'] },
      { name: 'San Fernando' },
      { name: 'Malolos' },
      { name: 'Olongapo', aliases: ['Subic'] },
      { name: 'Tarlac City' },
      { name: 'Cabanatuan' },
    ],
  },
  {
    name: 'Ilocos Region',
    keywords: ['Ilocos Region', 'Region I', 'Ilocos Norte', 'Ilocos Sur', 'La Union', 'Pangasinan'],
    cities: [{ name: 'Laoag' }, { name: 'Vigan' }, { name: 'Dagupan' }, { name: 'Urdaneta' }],
  },
  {
    name: 'Cordillera (CAR)',
    keywords: ['Cordillera Administrative Region', 'Cordillera', 'CAR', 'Benguet'],
    cities: [{ name: 'Baguio City' }],
  },
  {
    name: 'Cagayan Valley',
    keywords: ['Cagayan Valley', 'Region II', 'Isabela', 'Cagayan'],
    cities: [{ name: 'Tuguegarao' }, { name: 'Santiago' }],
  },
  {
    name: 'Mimaropa',
    keywords: ['Mimaropa', 'Region IV-B', 'Palawan', 'Oriental Mindoro', 'Occidental Mindoro'],
    cities: [{ name: 'Puerto Princesa' }, { name: 'Calapan' }],
  },
  {
    name: 'Bicol Region',
    keywords: ['Bicol Region', 'Bicol', 'Region V', 'Albay', 'Camarines Sur'],
    cities: [{ name: 'Legazpi' }, { name: 'Naga' }],
  },
  {
    name: 'Western Visayas',
    keywords: ['Western Visayas', 'Region VI', 'Iloilo', 'Aklan', 'Capiz'],
    cities: [{ name: 'Iloilo City' }, { name: 'Roxas City' }, { name: 'Kalibo' }],
  },
  {
    name: 'Negros Island Region',
    keywords: ['Negros Island Region', 'Negros Occidental', 'Negros Oriental', 'Siquijor'],
    cities: [{ name: 'Bacolod City' }, { name: 'Dumaguete' }],
  },
  {
    name: 'Central Visayas',
    keywords: ['Central Visayas', 'Region VII', 'Cebu', 'Bohol'],
    cities: [
      { name: 'Cebu City' },
      { name: 'Mandaue' },
      { name: 'Lapu-Lapu' },
      { name: 'Talisay' },
      { name: 'Tagbilaran' },
    ],
  },
  {
    name: 'Eastern Visayas',
    keywords: ['Eastern Visayas', 'Region VIII', 'Leyte', 'Samar'],
    cities: [{ name: 'Tacloban' }, { name: 'Ormoc' }],
  },
  {
    name: 'Zamboanga Peninsula',
    keywords: ['Zamboanga Peninsula', 'Region IX', 'Zamboanga'],
    cities: [{ name: 'Zamboanga City' }],
  },
  {
    name: 'Northern Mindanao',
    keywords: ['Northern Mindanao', 'Region X', 'Misamis Oriental', 'Bukidnon'],
    cities: [{ name: 'Cagayan de Oro' }, { name: 'Iligan' }],
  },
  {
    name: 'Davao Region',
    keywords: ['Davao Region', 'Region XI', 'Davao del Sur', 'Davao del Norte', 'Davao de Oro'],
    cities: [{ name: 'Davao City' }, { name: 'Tagum' }],
  },
  {
    name: 'SOCCSKSARGEN',
    keywords: ['SOCCSKSARGEN', 'Region XII', 'South Cotabato', 'Sarangani'],
    cities: [{ name: 'General Santos' }, { name: 'Koronadal' }],
  },
  {
    name: 'Caraga',
    keywords: ['Caraga', 'Region XIII', 'Agusan del Norte', 'Surigao del Norte'],
    cities: [{ name: 'Butuan' }],
  },
  {
    name: 'BARMM',
    keywords: ['BARMM', 'Bangsamoro', 'Maguindanao', 'Lanao del Sur'],
    cities: [{ name: 'Cotabato City' }, { name: 'Marawi' }],
  },
];

// Lowercase, strip accents, drop "City of" / "City" so "Parañaque City" == "paranaque".
function normalizePlace(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^city of\s+/, '')
    .replace(/\s+city$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cityTerms(city: PhCity): Set<string> {
  return new Set([city.name, ...(city.aliases ?? [])].map(normalizePlace));
}

// Every name that means "somewhere in this region": its keywords plus all its cities.
const REGION_TERMS = new Map<string, Set<string>>(
  PH_REGIONS.map((region) => [
    region.name,
    new Set([
      ...region.keywords.map(normalizePlace),
      ...region.cities.flatMap((city) => [...cityTerms(city)]),
    ]),
  ])
);

// True when a company's location belongs to the chosen region (and city, if one is chosen).
function matchesLocation(location: string, regionName: string, cityName: string): boolean {
  if (regionName === 'All') return true;
  if (regionName === REMOTE) return location.toLowerCase().includes('remote');

  const region = PH_REGIONS.find((r) => r.name === regionName);
  if (!region) return true;

  const parts = location.split(',').map(normalizePlace).filter(Boolean);

  if (cityName !== 'All') {
    const city = region.cities.find((c) => c.name === cityName);
    if (!city) return true;
    const terms = cityTerms(city);
    return parts.some((part) => terms.has(part));
  }

  const terms = REGION_TERMS.get(region.name);
  return !!terms && parts.some((part) => terms.has(part));
}

// The four job types offered in the Job Type filter.
const JOB_TYPE_OPTIONS = ['Full-time', 'Part-time', 'Contractual', 'Freelance'] as const;

// Maps whatever the backend sends (e.g. "Full-time", "FULLTIME", "Part time",
// "CONTRACTOR", "Contract", "Freelancer") onto one of the four options above,
// so the filter still matches when the wording differs. Returns null for
// anything else (e.g. "Internship"); those only show under "All Job Types".
function toJobTypeOption(raw: string): (typeof JOB_TYPE_OPTIONS)[number] | null {
  const text = raw.toLowerCase().replace(/[^a-z]/g, '');
  if (text.includes('fulltime')) return 'Full-time';
  if (text.includes('parttime')) return 'Part-time';
  if (text.includes('contract')) return 'Contractual';
  if (text.includes('freelance')) return 'Freelance';
  return null;
}

// Labelled dropdown from the Figma filter row (native <select> with a custom chevron)
function FilterSelect({
  id,
  label,
  value,
  onChange,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-[160px] flex-1 flex-col gap-[6px] sm:w-[180px] sm:flex-none">
      <label htmlFor={id} className="text-[11px] font-bold uppercase text-[#9ca3af]">
        {label}
      </label>

      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full cursor-pointer appearance-none truncate rounded-[10px] border-[1.5px] border-white bg-white/[0.72] py-2 pl-[14px] pr-9 text-[13px] font-medium text-[#111827] shadow-[0_1px_2px_rgba(17,24,39,0.04)] outline-none transition focus:border-[#7c3aed] focus:ring-2 focus:ring-[#7c3aed]/15"
        >
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-[14px] top-1/2 size-[14px] -translate-y-1/2 text-[#4b5563]" />
      </div>
    </div>
  );
}

// Lowercase + strip accents, used to compare what the user typed with option names.
function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

// Order of the options in a location dropdown:
//   1. "All ..." first,
//   2. places that have jobs, A to Z,
//   3. places with no jobs (greyed out), A to Z.
// When every place has jobs, the whole list is simply A to Z.
const nameCollator = new Intl.Collator('en', { sensitivity: 'base' });

function sortOptions(list: ComboOption[]): ComboOption[] {
  const byName = (a: ComboOption, b: ComboOption) =>
    nameCollator.compare(a.label, b.label) || nameCollator.compare(a.hint ?? '', b.hint ?? '');
  const pinned = list.filter((o) => o.count === undefined);
  const places = list.filter((o) => o.count !== undefined);
  return [
    ...pinned,
    ...places.filter((o) => (o.count ?? 0) > 0).sort(byName),
    ...places.filter((o) => o.count === 0).sort(byName),
  ];
}

// One choice in a searchable dropdown.
type ComboOption = {
  value: string;
  label: string;
  /** Number of companies behind this option. 0 greys the option out. */
  count?: number;
  /** Small grey text after the label, e.g. "in Metro Manila". */
  hint?: string;
  /** Extra words that also match what the user types (e.g. "BGC" for Taguig). */
  keywords?: string[];
};

// Searchable dropdown: click it (or tab to it) and type to narrow the list while you
// type. Arrow keys move, Enter picks, Escape closes. Looks like FilterSelect.
function FilterCombobox({
  id,
  label,
  value,
  options,
  extraOptions,
  onSelect,
}: {
  id: string;
  label: string;
  value: string;
  options: ComboOption[];
  /** Extra results added while the user is typing (e.g. matching cities). */
  extraOptions?: (needle: string) => ComboOption[];
  onSelect: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  // null = the user is not typing, so the box shows the selected option's name.
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selected = options.find((o) => o.value === value);
  const needle = foldText(query ?? '');

  // What the list shows: options matching the typed text, then any extra results.
  const shown: ComboOption[] = sortOptions(
    needle
      ? [
          ...options.filter((o) =>
            [o.label, o.hint ?? '', ...(o.keywords ?? [])].some((t) => foldText(t).includes(needle))
          ),
          ...(extraOptions ? extraOptions(needle) : []),
        ]
      : options
  );

  const isDisabled = (o: ComboOption) => o.count === 0;
  const enabled = shown.map((o, i) => (isDisabled(o) ? -1 : i)).filter((i) => i >= 0);
  // The highlighted row (defaults to the first selectable one).
  const activeIdx = enabled.includes(active) ? active : (enabled[0] ?? -1);

  const close = () => {
    setOpen(false);
    setQuery(null);
    setActive(-1);
  };

  const choose = (option: ComboOption) => {
    if (isDisabled(option)) return;
    onSelect(option.value);
    close();
  };

  // Close when the user clicks anywhere outside this dropdown.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setQuery(null);
        setActive(-1);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  // Keep the highlighted row visible while moving with the arrow keys.
  useEffect(() => {
    if (!open) return;
    listRef.current
      ?.querySelector('[data-active="true"]')
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [open, activeIdx]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (enabled.length === 0) return;
      const pos = enabled.indexOf(activeIdx);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive(enabled[(pos + step + enabled.length) % enabled.length]);
    } else if (e.key === 'Enter') {
      if (open) {
        e.preventDefault();
        if (activeIdx >= 0) choose(shown[activeIdx]);
      }
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        close();
      }
    } else if (e.key === 'Tab') {
      close();
    }
  };

  return (
    <div ref={boxRef} className="flex min-w-[160px] flex-1 flex-col gap-[6px] sm:w-[180px] sm:flex-none">
      <label htmlFor={id} className="text-[11px] font-bold uppercase text-[#9ca3af]">
        {label}
      </label>

      <div className="relative">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-listbox`}
          aria-autocomplete="list"
          aria-activedescendant={open && activeIdx >= 0 ? `${id}-option-${activeIdx}` : undefined}
          autoComplete="off"
          spellCheck={false}
          value={query ?? selected?.label ?? ''}
          placeholder="Type to search…"
          onFocus={(e) => {
            e.currentTarget.select();
            setOpen(true);
          }}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          className="w-full cursor-text truncate rounded-[10px] border-[1.5px] border-white bg-white/[0.72] py-2 pl-[14px] pr-9 text-[13px] font-medium text-[#111827] shadow-[0_1px_2px_rgba(17,24,39,0.04)] outline-none transition placeholder:font-normal placeholder:text-[#9ca3af] focus:border-[#7c3aed] focus:ring-2 focus:ring-[#7c3aed]/15"
        />
        <ChevronDown
          className={`pointer-events-none absolute right-[14px] top-1/2 size-[14px] -translate-y-1/2 text-[#4b5563] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />

        {open && (
          <ul
            id={`${id}-listbox`}
            ref={listRef}
            role="listbox"
            aria-label={label}
            // Keep focus in the input while the mouse picks a row.
            onMouseDown={(e) => e.preventDefault()}
            className="absolute left-0 top-full z-30 mt-1 max-h-60 w-max min-w-full max-w-[300px] overflow-auto rounded-[12px] border-[1.5px] border-white bg-white p-1 shadow-[0_10px_30px_rgba(17,24,39,0.12)]"
          >
            {shown.length === 0 ? (
              <li role="presentation" className="px-3 py-2 text-[13px] text-[#9ca3af]">
                No matches
              </li>
            ) : (
              shown.map((option, i) => {
                const disabled = isDisabled(option);
                const isActive = i === activeIdx;
                return (
                  <li
                    key={`${option.value}-${i}`}
                    id={`${id}-option-${i}`}
                    role="option"
                    aria-selected={option.value === value}
                    aria-disabled={disabled || undefined}
                    data-active={isActive}
                    onClick={() => choose(option)}
                    onMouseMove={() => !disabled && setActive(i)}
                    className={`flex items-center justify-between gap-3 rounded-[8px] px-3 py-2 text-[13px] ${
                      disabled
                        ? 'cursor-not-allowed text-[#c4c7ce]'
                        : isActive
                          ? 'cursor-pointer bg-[#8b5cf6]/10 text-[#111827]'
                          : 'cursor-pointer text-[#111827]'
                    } ${option.value === value ? 'font-bold' : 'font-medium'}`}
                  >
                    <span className="min-w-0 truncate">
                      {option.label}
                      {option.hint && (
                        <span className="ml-1 font-normal text-[#9ca3af]">{option.hint}</span>
                      )}
                    </span>
                    {option.count !== undefined && (
                      <span className="shrink-0 text-[12px] font-normal text-[#9ca3af]">
                        {option.count} {option.count === 1 ? 'job' : 'jobs'}
                      </span>
                    )}
                  </li>
                );
              })
            )}
          </ul>
        )}
      </div>
    </div>
  );
}

// One "icon + text" pill in the company details row
function DetailPill({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <div className="flex items-center gap-2 rounded-full border-[1.5px] border-white bg-white/[0.72] px-3 py-2">
      <Icon className="size-4 shrink-0 text-[#8b5cf6]" />
      <span className="text-[13px] font-medium text-[#4b5563]">{text}</span>
    </div>
  );
}

// Builds a deduped, alphabetized list of the actual values present in the
// analyzed jobs for one field (jobType / experienceLevel). Filter options
// are shown only for values that can actually match something — a fixed
// guess list (e.g. "Full-time"/"Part-time"/"Contract") silently filters
// everything to empty the moment the backend's real strings don't match
// it exactly.
function distinctValues(companies: CompanyMatch[], pick: (c: CompanyMatch) => string): string[] {
  const values = new Set<string>();
  for (const c of companies) {
    const v = pick(c).trim();
    if (v) values.add(v);
  }
  return Array.from(values).sort((a, b) => a.localeCompare(b));
}

// Card showing the details for one company.
// CHANGED: `index` is the card's position on the page; it drives the stagger delay.
function CompanyCard({ company, index }: { company: CompanyMatch; index: number }) {
  const matchPercent = Math.min(100, Math.max(0, Math.round(company.match)));
  // The backend text can contain "Avg score 38.2/100": show whole numbers only.
  const reasonText = company.reason.replace(/(\d+(?:\.\d+)?)\/100/g, (_m, n) => `${Math.round(parseFloat(n))}/100`);
  const reduceMotion = useReducedMotion();
  const delay = reduceMotion ? 0 : index * 0.12;

  return (
    // CHANGED: slide-in from the right (x: 40) -> fade/slide up with a left-to-right stagger,
    // which fits a 3-column grid. `h-full` makes the 3 cards the same height.
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
      className="flex h-full flex-col gap-5 rounded-[16px] border-[1.5px] border-[#8b5cf6]/20 bg-white/[0.72] p-6 shadow-[0_10px_30px_rgba(17,24,39,0.03)] backdrop-blur-[12px]"
    >
      {/* Company name, match reason, and match score */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
          <h3
            className="truncate text-[22px] font-black leading-tight text-[#111827]"
            title={company.company}
          >
            {company.company}
          </h3>
          <p className="text-[13px] text-[#4b5563]">{reasonText}</p>
        </div>

        <div className="flex shrink-0 flex-col items-center justify-center gap-1 rounded-[10px] border-[1.5px] border-[#8b5cf6]/20 bg-[#8b5cf6]/10 px-3 py-2">
          <span className="text-[24px] font-extrabold leading-none text-[#8b5cf6]">
            {matchPercent}%
          </span>
          <span className="text-[10px] font-bold uppercase text-[#9ca3af]">Match Score</span>
        </div>
      </div>

      {/* Visual bar representing the match percentage */}
      <div className="h-[6px] w-full overflow-hidden rounded-full bg-[#7c3aed]/10">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${matchPercent}%` }}
          transition={{ duration: reduceMotion ? 0 : 0.8, delay: delay + 0.2, ease: 'easeOut' }}
          className="h-full rounded-full bg-[linear-gradient(90deg,#8b5cf6_0%,#06b6d4_100%)]"
        />
      </div>

      {/* Job details: location, type, experience, salary, team size */}
      <div className="flex flex-wrap gap-3">
        <DetailPill icon={MapPin} text={company.location} />
        <DetailPill icon={Clock} text={company.jobType} />
        <DetailPill icon={Briefcase} text={company.experienceLevel} />
        <DetailPill icon={DollarSign} text={company.salary} />
        <DetailPill icon={Users} text={`Team: ${company.teamSize}`} />
      </div>

      {/* List of job requirements for this company */}
      <div className="flex flex-col gap-[10px] pt-2">
        <h4 className="text-[11px] font-bold uppercase text-[#9ca3af]">Key Qualifications</h4>

        {company.requirements.map((requirement, index) => (
          <div key={index} className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0 text-[#10b981]" />
            <span className="min-w-0 flex-1 text-[13px] text-[#4b5563]">{requirement}</span>
          </div>
        ))}
      </div>

      {/* Preserved from src1: link is only clickable when a real job URL exists */}
      {company.top_job_url ? (
        // CHANGED: `transition` -> BTN_MOTION (hover lift)
        <a
          href={company.top_job_url}
          target="_blank"
          rel="noopener noreferrer"
          className={`mt-auto flex w-full items-center justify-center rounded-full bg-[linear-gradient(90deg,#7c3aed_0%,#a78bfa_60%,#06b6d4_100%)] px-8 py-3 text-[14px] font-bold text-white shadow-[0_8px_12px_rgba(124,58,237,0.2)] ${BTN_MOTION} hover:brightness-105 active:brightness-95`}
        >
          View Full Job Posting
        </a>
      ) : (
        <button
          type="button"
          disabled
          className="mt-auto w-full cursor-not-allowed rounded-full bg-[#7c3aed]/[0.06] px-8 py-3 text-[14px] font-bold text-[#9ca3af]"
        >
          No Job Posting Available
        </button>
      )}
    </motion.div>
  );
}

export default function CompanyMatchCarousel({ companies }: CompanyMatchCarouselProps) {
  // Filter state for location, job type, and experience level
  const [regionFilter, setRegionFilter] = useState('All');
  const [cityFilter, setCityFilter] = useState('All');
  const [jobTypeFilter, setJobTypeFilter] = useState('All');
  const [experienceLevelFilter, setExperienceLevelFilter] = useState('All');

  // Page of results currently shown (PAGE_SIZE companies per page)
  const [currentPage, setCurrentPage] = useState(0);

  // Job Type uses the fixed list above. Experience Level options come
  // straight from this result's own data, so the dropdown only offers values
  // that can actually match a company.
  const experienceLevelOptions = useMemo(
    () => distinctValues(companies, (c) => c.experienceLevel),
    [companies]
  );

  // A fresh analysis result means the previous filter selections may no
  // longer correspond to anything in the new data — reset to "All"
  // rather than silently showing an empty carousel.
  useEffect(() => {
    setRegionFilter('All');
    setCityFilter('All');
    setJobTypeFilter('All');
    setExperienceLevelFilter('All');
    setCurrentPage(0);
  }, [companies]);

  // Apply all active filters to the company list
  const filteredCompanies = useMemo(() => {
    return companies.filter((company) => {
      if (!matchesLocation(company.location, regionFilter, cityFilter)) return false;

      if (jobTypeFilter !== 'All' && toJobTypeOption(company.jobType) !== jobTypeFilter) return false;

      if (experienceLevelFilter !== 'All' && company.experienceLevel !== experienceLevelFilter)
        return false;

      return true;
    })
      // Best match first, so the list is always in a consistent order.
      .sort((a, b) => b.match - a.match);
  }, [companies, regionFilter, cityFilter, jobTypeFilter, experienceLevelFilter]);

  // The page and companies currently displayed, clamped to the valid range
  const totalPages = Math.max(1, Math.ceil(filteredCompanies.length / PAGE_SIZE));
  const activePage = Math.min(currentPage, totalPages - 1);
  const startIndex = activePage * PAGE_SIZE;
  const visibleCompanies = filteredCompanies.slice(startIndex, startIndex + PAGE_SIZE);

  // Changing a filter always starts again from the first page
  const applyFilter = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setCurrentPage(0);
  };

  // The region currently chosen (undefined for "All Regions" and "Remote")
  const selectedRegion = PH_REGIONS.find((r) => r.name === regionFilter);

  // Choosing a different region always clears the city, so the ladder starts again
  // from "All Cities" in the new region.
  const changeRegion = (value: string) => {
    setRegionFilter(value);
    setCityFilter('All');
    setCurrentPage(0);
  };

  // How many companies each region (and, once a region is chosen, each of its cities)
  // has in this result. Options with none are shown greyed out so they can't give an
  // empty list.
  // A company that passes the Job Type and Experience filters (location not included),
  // so the numbers next to each place match what the list will actually show.
  const passesOtherFilters = (company: CompanyMatch) =>
    (jobTypeFilter === 'All' || toJobTypeOption(company.jobType) === jobTypeFilter) &&
    (experienceLevelFilter === 'All' || company.experienceLevel === experienceLevelFilter);

  const regionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    const pool = companies.filter(passesOtherFilters);
    for (const region of PH_REGIONS) {
      counts[region.name] = pool.filter((c) => matchesLocation(c.location, region.name, 'All')).length;
    }
    counts[REMOTE] = pool.filter((c) => matchesLocation(c.location, REMOTE, 'All')).length;
    return counts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companies, jobTypeFilter, experienceLevelFilter]);

  const cityCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    if (selectedRegion) {
      const pool = companies.filter(passesOtherFilters);
      for (const city of selectedRegion.cities) {
        counts[city.name] = pool.filter((c) => matchesLocation(c.location, selectedRegion.name, city.name)).length;
      }
    }
    return counts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companies, selectedRegion, jobTypeFilter, experienceLevelFilter]);

  // Options for the Region box.
  const regionOptions = useMemo<ComboOption[]>(
    () => [
      { value: 'All', label: 'All Regions' },
      ...PH_REGIONS.map((r) => ({ value: r.name, label: r.name, count: regionCounts[r.name] })),
      { value: REMOTE, label: REMOTE, count: regionCounts[REMOTE] },
    ],
    [regionCounts]
  );

  // While typing in the Region box, also offer matching cities from every region
  // (e.g. "mak" -> Makati, in Metro Manila). Picking one sets region AND city.
  const cityResultsForSearch = (needle: string): ComboOption[] =>
    PH_REGIONS.flatMap((region) =>
      region.cities
        .filter((city) =>
          [city.name, ...(city.aliases ?? [])].some((n) => foldText(n).includes(needle))
        )
        .map((city) => ({
          value: `${region.name}${CITY_SEP}${city.name}`,
          label: city.name,
          hint: `in ${region.name}`,
          count: companies.filter(
            (c) => passesOtherFilters(c) && matchesLocation(c.location, region.name, city.name)
          ).length,
        }))
    );

  // Options for the City box (only exists once a region is chosen).
  const cityOptions = useMemo<ComboOption[]>(
    () => [
      { value: 'All', label: 'All Cities' },
      ...(selectedRegion?.cities ?? []).map((city) => ({
        value: city.name,
        label: city.name,
        count: cityCounts[city.name],
        keywords: city.aliases,
      })),
    ],
    [selectedRegion, cityCounts]
  );

  // A plain region, or "Region::City" when a city was picked from the Region box.
  const selectRegionOrCity = (value: string) => {
    if (value.includes(CITY_SEP)) {
      const [region, city] = value.split(CITY_SEP);
      setRegionFilter(region);
      setCityFilter(city);
      setCurrentPage(0);
    } else {
      changeRegion(value);
    }
  };

  // Advance to the next page, wrapping around to the start
  const nextPage = () => {
    setCurrentPage((prev) => {
      const page = Math.min(prev, totalPages - 1);
      return page === totalPages - 1 ? 0 : page + 1;
    });
  };

  // Go to the previous page, wrapping around to the end
  const previousPage = () => {
    setCurrentPage((prev) => {
      const page = Math.min(prev, totalPages - 1);
      return page === 0 ? totalPages - 1 : page - 1;
    });
  };

  return (
    <section className="flex flex-col gap-6 rounded-[24px] border-[1.5px] border-white bg-white/[0.72] p-6 shadow-[0_10px_30px_rgba(17,24,39,0.03)] backdrop-blur-[12px] sm:p-8">
      {/* Header */}
      <div className="flex items-center gap-[14px]">
        <div className="flex shrink-0 items-center justify-center rounded-[12px] border border-[#10b981]/20 bg-[#10b981]/10 p-[10px]">
          <Building2 className="size-5 text-[#10b981]" />
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="text-[18px] font-bold leading-tight text-[#111827]">Top Company Matches</h2>
          <p className="text-[13px] text-[#4b5563]">
            Companies where your resume has the strongest fit
          </p>
        </div>
      </div>

      {/* Filter controls for location, job type, and experience */}
      <div className="flex flex-wrap items-end gap-3">
        {/* Level 1: region. Type to search regions or cities. */}
        <FilterCombobox
          id="company-filter-region"
          label="Region"
          value={regionFilter}
          options={regionOptions}
          extraOptions={cityResultsForSearch}
          onSelect={selectRegionOrCity}
        />

        {/* Level 2: cities of the chosen region (appears only after a region is picked) */}
        {selectedRegion && (
          <FilterCombobox
            id="company-filter-city"
            label="City"
            value={cityFilter}
            options={cityOptions}
            onSelect={applyFilter(setCityFilter)}
          />
        )}

        <FilterSelect
          id="company-filter-job-type"
          label="Job Type"
          value={jobTypeFilter}
          onChange={applyFilter(setJobTypeFilter)}
        >
          <option value="All">All Job Types</option>
          {JOB_TYPE_OPTIONS.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </FilterSelect>

        <FilterSelect
          id="company-filter-experience"
          label="Experience"
          value={experienceLevelFilter}
          onChange={applyFilter(setExperienceLevelFilter)}
        >
          <option value="All">All Experience</option>
          {experienceLevelOptions.map((level) => (
            <option key={level} value={level}>
              {level}
            </option>
          ))}
        </FilterSelect>
      </div>

      {/* Show empty state if no companies match the filters */}
      {filteredCompanies.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-[13px] text-[#4b5563]">No companies match your filters</p>
        </div>
      ) : (
        <>
          {/* Up to PAGE_SIZE company cards for the current page.
              CHANGED: 3 columns on large screens, a single column below that. */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {visibleCompanies.map((company, i) => (
              <CompanyCard key={`${company.company}-${startIndex + i}`} company={company} index={i} />
            ))}
          </div>

          {/* Page navigation (wraps around at both ends); hidden when everything fits on one page */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
            <p className="text-[14px] font-medium text-[#6b737d]">
              Companies {startIndex + 1}-{startIndex + visibleCompanies.length} of{' '}
              {filteredCompanies.length}
            </p>

            {totalPages > 1 && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={previousPage}
                  className={`rounded-[10px] border-[1.5px] border-[#e3e5eb] bg-white/[0.72] px-4 py-[10px] text-[14px] font-medium text-[#6b737d] ${BTN_MOTION} hover:bg-white`}
                >
                  ← Previous
                </button>

                <button
                  type="button"
                  onClick={nextPage}
                  className={`rounded-[10px] bg-[#8b5cf6] px-4 py-[10px] text-[14px] font-bold text-white shadow-[0_4px_12px_rgba(139,92,246,0.3)] ${BTN_MOTION} hover:bg-[#7c3aed]`}
                >
                  Next →
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* Summary count, shown only while filters are hiding some companies */}
      {filteredCompanies.length !== companies.length && (
        <p className="text-center text-[12px] text-[#9ca3af]">
          Showing {filteredCompanies.length} of {companies.length} companies
        </p>
      )}
    </section>
  );
}