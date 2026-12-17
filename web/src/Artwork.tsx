// Local vector illustrations for each product, including the print view.
export function Artwork({ icon }: { icon: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 300 175" className="art">
      <defs>
        <linearGradient id="roof" x2=".9" y2="1">
          <stop stopColor="#799eff" />
          <stop offset="1" stopColor="#1b49cb" />
        </linearGradient>
        <linearGradient id="white" x2=".5" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#d9e9ff" />
        </linearGradient>
        <linearGradient id="glass" x2=".95" y2=".75">
          <stop stopColor="#b7eaff" />
          <stop offset="1" stopColor="#4184ee" />
        </linearGradient>
        <linearGradient id="leaf" x2="1" y2=".4">
          <stop stopColor="#68c5b3" />
          <stop offset="1" stopColor="#068980" />
        </linearGradient>
        <filter id="soft">
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <g id="tree">
          <path d="M0 0v-26" stroke="#496f96" strokeWidth="4" />
          <path
            d="M-13-14Q-18-23 0-60Q19-23 13-14Q3-5-13-14"
            fill="url(#leaf)"
          />
          <path d="M0-60 Q19-23 13-14L0-10Z" fill="#177e80" opacity=".5" />
        </g>
        <g id="wheel">
          <circle r="20" fill="#132a5b" />
          <circle r="12" fill="#bed8f8" />
          <circle r="7" fill="#718fcb" />
        </g>
      </defs>
      <ellipse
        cx="154"
        cy="147"
        rx="107"
        ry="13"
        fill="#588bda"
        opacity=".25"
        filter="url(#soft)"
      />
      <path
        d="M34 51h58q-4-11-15-9c-5-22-32-16-33 0q-9 0-10 9M201 37h60q-3-10-15-9c-4-18-28-17-33 0q-10-1-12 9"
        fill="white"
        opacity=".88"
      />
      {icon === "home" ? (
        <g>
          <path d="M36 131l101-33 130 28-105 40z" fill="#98c7da" />
          <path d="M36 128l101-33 130 28-105 40z" fill="#c8ebde" />
          <use href="#tree" transform="translate(221 121) scale(1.27)" />
          <use href="#tree" transform="translate(246 129) scale(.8)" />
          <path d="M73 122V68l44-42 48 56v64z" fill="url(#white)" />
          <path d="M165 146V81l47-16v62z" fill="#95b6ee" />
          <path d="M114 28l55-15 55 55-59 21z" fill="url(#roof)" />
          <path d="M62 77l53-54 56 61-6 7-50-56-48 49z" fill="#234ab4" />
          <path d="M62 77l53-54 54-14 55 55-56 20-53-56z" fill="#5887ff" />
          <path d="M119 29l51-15 49 50-50 17z" fill="url(#roof)" />
          <path d="M177 35V16l10 3v26z" fill="#f9fdff" />
          <path d="M187 19l10-3v24l-10 5z" fill="#a1bff4" />
          <path d="M176 15l10-3 12 3-11 4z" fill="#4978dd" />
          <g transform="matrix(1 .25 0 1 81 77)">
            <rect
              width="27"
              height="28"
              rx="1"
              fill="url(#glass)"
              stroke="white"
              strokeWidth="3"
            />
            <path d="M13 0v28M0 14h27" stroke="white" strokeWidth="2" />
            <rect x="40" y="-1" width="24" height="46" fill="#234baf" />
            <circle cx="59" cy="23" r="1.7" fill="#ffe199" />
          </g>
          <path
            d="M174 95l29-11v26l-29 11z"
            fill="#4e80ca"
            stroke="#e4f4ff"
            strokeWidth="3"
          />
          <path d="M189 90v26" stroke="#e4f4ff" strokeWidth="2" />
          <path d="M117 134l30 8-8 4-30-8M106 139l30 8-9 4-30-8" fill="#fff" />
          <circle
            cx="115"
            cy="62"
            r="10"
            fill="url(#glass)"
            stroke="white"
            strokeWidth="4"
          />
          <use href="#tree" transform="translate(65 134) scale(1.23)" />
          <use href="#tree" transform="translate(86 141) scale(.72)" />
        </g>
      ) : icon === "car" ? (
        <g>
          <path
            d="M33 127v-22q0-10 13-14l29-8 43-37q9-6 24-6h34q17 0 31 16l26 31 34 11 6 29-19 7H45Z"
            fill="url(#roof)"
          />
          <path
            d="M93 82l30-29q6-5 16-5h15v34zM163 48h13q11 0 19 10l23 24h-55Z"
            fill="url(#glass)"
            stroke="#e2efff"
            strokeWidth="3"
          />
          <path d="M35 100h21l-5 10H34M244 99h22l5 12h-16Z" fill="#fff5bd" />
          <path d="M114 125h71M165 92h14" stroke="#c1e2ff" strokeWidth="4" />
          <use href="#wheel" x="83" y="128" />
          <use href="#wheel" x="219" y="128" />
        </g>
      ) : icon === "plane" ? (
        <g transform="rotate(-18 150 90)">
          <path
            d="M142 83L92 14h32l76 69M50 80L24 40h23l46 43"
            fill="url(#roof)"
          />
          <path
            d="M24 76h205q24 0 43 18 8 16-33 16H68Z"
            fill="url(#white)"
            stroke="#a3c5fe"
            strokeWidth="2"
          />
          <path d="M126 97l-46 58h40l73-58" fill="url(#roof)" />
          <path
            d="M98 88h123"
            stroke="#225cc5"
            strokeWidth="6"
            strokeDasharray="6 9"
          />
          <path d="M234 81h18l11 8h-27" fill="#3862a2" />
        </g>
      ) : (
        <g>
          <path d="M150 18l70 24q0 85-70 112Q80 127 80 42z" fill="url(#roof)" />
          <path
            d="M120 80l21 22 40-44"
            stroke="white"
            strokeWidth="10"
            fill="none"
          />
        </g>
      )}
    </svg>
  );
}
