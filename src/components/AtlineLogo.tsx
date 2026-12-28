import atlineIcon from '../assets/images/atline_logo_mark_1798086345788.jpg';

interface AtlineLogoProps {
  className?: string;
}

/**
 * Custom Atline brand icon mark.
 */
export function AtlineLogo({ className = 'h-7 w-7' }: AtlineLogoProps) {
  return (
    <span
      className={`${className} rounded-lg overflow-hidden bg-[#111111] inline-flex items-center justify-center shrink-0 ring-1 ring-black/10`}
      aria-hidden="true"
    >
      <img
        src={atlineIcon}
        alt=""
        className="h-full w-full object-cover scale-[1.14]"
      />
    </span>
  );
}
