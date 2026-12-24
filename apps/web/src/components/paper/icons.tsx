import type { StepIcon } from "@/lib/lesson-scenes/types";

const shapes: Record<StepIcon | "next", React.ReactNode> = {
  print: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9.5 8h5M9.5 12h5" /></>,
  cut: <><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M8.6 7.6 20 17M8.6 16.4 20 7" /></>,
  roll: <><circle cx="8" cy="9" r="5" /><circle cx="8" cy="9" r="1.4" /><path d="M8 14h13M13 9v5" /></>,
  tape: <><circle cx="11" cy="11" r="7" /><circle cx="11" cy="11" r="3" /><path d="M11 18h10v-3h-6" /></>,
  mark: <><path d="M14 4l6 6-9 9H5v-6z" /><path d="M4 22h9" /></>,
  next: <path d="M5 12h14M13 6l6 6-6 6" />,
};

export function Icon({ name }: { name: StepIcon | "next" }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {shapes[name]}
    </svg>
  );
}
