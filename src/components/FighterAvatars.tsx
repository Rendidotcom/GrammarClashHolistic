export function RyuAvatar() {
  return (
    <svg className="avatar-svg" viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg">
      <circle cx="40" cy="40" r="36" fill="none" stroke="var(--p1-red)" strokeWidth="2" opacity="0.45" />
      <path d="M14 78 C16 56, 26 50, 40 50 C54 50, 64 56, 66 78 Z" fill="var(--p1-gi)" />
      <path d="M28 50 L40 66 L52 50" fill="none" stroke="var(--p1-red-dark)" strokeWidth="3" />
      <path d="M35 50 L40 62 L45 50" fill="var(--p1-skin)" />
      <path d="M56 26 Q69 22 75 30 Q66 32 58 31 Z" fill="var(--p1-red)" />
      <path d="M57 29 Q68 35 72 41 Q62 38 56 33 Z" fill="var(--p1-red-dark)" />
      <rect x="27" y="21" width="26" height="27" rx="10" fill="var(--p1-skin)" />
      <path d="M25 25 C25 13, 55 13, 55 25 C50 20, 30 20, 25 25 Z" fill="var(--p1-hair)" />
      <rect x="25" y="22" width="30" height="6" rx="2" fill="var(--p1-red)" />
      <path d="M31 32 L37 34 M49 32 L43 34" stroke="var(--p1-hair)" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="34" cy="36" r="2" fill="var(--background)" />
      <circle cx="46" cy="36" r="2" fill="var(--background)" />
      <path d="M36 42 Q40 40 44 42" fill="none" stroke="var(--p1-hair)" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="62" cy="60" r="8" fill="var(--p1-skin)" stroke="var(--p1-red)" strokeWidth="2" />
    </svg>
  );
}

export function KenAvatar() {
  return (
    <svg className="avatar-svg" viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg">
      <circle cx="40" cy="40" r="36" fill="none" stroke="var(--p2-blue)" strokeWidth="2" opacity="0.45" />
      <path d="M14 78 C16 56, 26 50, 40 50 C54 50, 64 56, 66 78 Z" fill="var(--p2-gi)" />
      <path d="M28 50 L40 66 L52 50" fill="none" stroke="var(--p2-blue)" strokeWidth="2.5" />
      <path d="M35 50 L40 62 L45 50" fill="var(--p2-skin)" />
      <rect x="27" y="22" width="26" height="27" rx="10" fill="var(--p2-skin)" />
      <path d="M22 30 L20 18 L29 21 L34 11 L41 19 L49 11 L53 21 L61 17 L58 30 C52 24, 28 24, 22 30 Z" fill="var(--p2-hair)" />
      <path d="M31 33 L37 35 M49 33 L43 35" stroke="var(--background)" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="34" cy="37" r="2" fill="var(--background)" />
      <circle cx="46" cy="37" r="2" fill="var(--background)" />
      <path d="M35 42 Q41 44 46 41" fill="none" stroke="var(--background)" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="18" cy="60" r="8" fill="var(--p2-skin)" stroke="var(--p2-blue)" strokeWidth="2" />
    </svg>
  );
}
