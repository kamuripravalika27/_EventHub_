export default function BrandLogo({ size = 32, showTagline = false }) {
  return (
    <span className="brand-logo">
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ehLogoGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="100%" stopColor="#F43F5E" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="36" height="36" rx="11" fill="url(#ehLogoGrad)" />
        <path
          d="M11 15.5C11 13.8431 12.3431 12.5 14 12.5H26C27.6569 12.5 29 13.8431 29 15.5V17.6C27.9 18.0 27.1 19.0 27.1 20.2C27.1 21.4 27.9 22.4 29 22.8V24.5C29 26.1569 27.6569 27.5 26 27.5H14C12.3431 27.5 11 26.1569 11 24.5V22.8C12.1 22.4 12.9 21.4 12.9 20.2C12.9 19.0 12.1 18.0 11 17.6V15.5Z"
          fill="white"
          fillOpacity="0.96"
        />
        <rect x="15.5" y="16.5" width="9" height="7" rx="2" fill="#4F46E5" />
        <circle cx="20" cy="20" r="1.6" fill="white" />
      </svg>
      <span className="brand-text">
        <span className="brand-name">EventHub</span>
        {showTagline && <span className="brand-tagline">Discover Events. Reserve Your Seat.</span>}
      </span>
    </span>
  );
}
