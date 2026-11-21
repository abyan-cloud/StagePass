type IconName =
  | "arrow-right"
  | "activity"
  | "bell"
  | "bookmark"
  | "calendar"
  | "chart"
  | "chevron-down"
  | "compass"
  | "filter"
  | "headphones"
  | "home"
  | "mail"
  | "music"
  | "pin"
  | "play"
  | "radio"
  | "search"
  | "shield"
  | "sparkle"
  | "star"
  | "ticket"
  | "user";

const paths: Record<IconName, React.ReactNode> = {
  activity: (
    <>
      <path d="M3.5 12h3l2.2-6 4.1 12 2.4-6h5.3" />
    </>
  ),
  "arrow-right": (
    <>
      <path d="M4.5 12h15" />
      <path d="m13 5.5 6.5 6.5L13 18.5" />
    </>
  ),
  bookmark: <path d="M6.5 4.75h11a1 1 0 0 1 1 1V21l-6.5-4-6.5 4V5.75a1 1 0 0 1 1-1Z" />,
  bell: (
    <>
      <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="15" rx="2" />
      <path d="M8 3.5v4M16 3.5v4M4 10h16" />
    </>
  ),
  chart: (
    <>
      <path d="M4.5 19.5h15" />
      <path d="M7 16v-4M12 16V7M17 16v-7" />
    </>
  ),
  "chevron-down": <path d="m6 9 6 6 6-6" />,
  compass: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.6 8.4-2.2 5-5 2.2 2.2-5 5-2.2Z" />
    </>
  ),
  filter: (
    <>
      <path d="M4 7h9m4 0h3M4 17h3m4 0h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
  headphones: (
    <>
      <path d="M4 13v-1a8 8 0 0 1 16 0v1" />
      <rect x="3.5" y="12" width="4" height="7" rx="2" />
      <rect x="16.5" y="12" width="4" height="7" rx="2" />
    </>
  ),
  home: (
    <>
      <path d="m3.75 10 8.25-6.5L20.25 10v9a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 5.25 19v-9Z" />
      <path d="M9.25 20.25v-6.5h5.5v6.5" />
    </>
  ),
  search: (
    <>
      <circle cx="10.75" cy="10.75" r="6.25" />
      <path d="m15.5 15.5 4 4" />
    </>
  ),
  mail: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <path d="m4.5 7 7.5 6 7.5-6" />
    </>
  ),
  music: <path d="M9 18V5l12-2v13" />,
  pin: (
    <>
      <path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" />
      <circle cx="12" cy="10" r="2.2" />
    </>
  ),
  play: <path d="m9 6 10 6-10 6V6Z" />,
  radio: (
    <>
      <path d="M4 8.5h16v11H4zM7 5l10-2" />
      <circle cx="9" cy="14" r="2" />
      <path d="M15 12h2m-2 4h2" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5 19 6v5.5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-2.5Z" />
      <path d="m9 11.5 2 2 4-4" />
    </>
  ),
  sparkle: (
    <>
      <path d="m12 3 1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9L12 3Z" />
      <path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
    </>
  ),
  star: <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.9L12 3.5Z" />,
  ticket: (
    <>
      <path d="M4.5 7.25A2.25 2.25 0 0 0 6.75 5h10.5a2.25 2.25 0 0 0 2.25 2.25v3a2.25 2.25 0 0 0 0 4.5v3A2.25 2.25 0 0 0 17.25 20H6.75a2.25 2.25 0 0 0-2.25-2.25v-3a2.25 2.25 0 0 0 0-4.5v-3Z" />
      <path d="M12 7.5v1m0 3v1m0 3v1" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </>
  ),
};

export function Icon({
  name,
  className,
}: {
  name: IconName;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
    >
      {paths[name]}
    </svg>
  );
}
