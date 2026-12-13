import React from 'react';

/**
 * Authentic Telegram Desktop Doodle Pattern Background.
 * Renders an inline SVG pattern overlay with Telegram's iconic doodles:
 * whale, submarine, hot air balloon, sailboat, compass, coffee, paper plane, stars, etc.
 */
export const TelegramDoodle: React.FC<{ opacity?: number }> = ({ opacity = 0.16 }) => {
  return (
    <div
      className="tg-doodle-bg"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 0,
        overflow: 'hidden',
        opacity,
      }}
    >
      <svg
        width="100%"
        height="100%"
        xmlns="http://www.w3.org/2000/svg"
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <defs>
          <pattern
            id="tg-doodle-pattern"
            width="340"
            height="340"
            patternUnits="userSpaceOnUse"
          >
            <g fill="none" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
              {/* Paper Airplane */}
              <path d="M25 35 L55 20 L40 50 L34 37 Z M40 50 L34 37 L25 35" />
              <path d="M34 37 L46 30" />

              {/* Coffee Cup */}
              <path d="M120 40 h26 a4 4 0 0 1 4 4 v10 a8 8 0 0 1 -8 8 h-14 a8 8 0 0 1 -8 -8 v-10 a4 4 0 0 1 4 -4 z" />
              <path d="M146 44 h5 a4 4 0 0 1 4 4 v2 a4 4 0 0 1 -4 4 h-5" />
              <path d="M126 34 q3 -5 0 -10 M134 34 q3 -5 0 -10" />

              {/* Whale */}
              <path d="M220 50 C240 30, 275 35, 285 55 C290 65, 280 75, 260 75 C245 75, 230 70, 225 65 L215 72 L218 60 C215 57, 217 53, 220 50 Z" />
              <circle cx="270" cy="52" r="1.5" fill="#ffffff" />
              <path d="M260 40 Q262 30 258 24 M265 40 Q270 30 274 25" />

              {/* Star */}
              <path d="M75 95 L78 103 L86 103 L80 108 L82 116 L75 111 L68 116 L70 108 L64 103 L72 103 Z" />

              {/* Sailboat */}
              <path d="M170 125 L170 95 L190 125 Z M167 125 L167 102 L152 125 Z" />
              <path d="M148 128 L194 128 L184 138 L158 138 Z" />
              <path d="M142 142 Q155 145 170 142 T198 142" />

              {/* Hot Air Balloon */}
              <path d="M50 170 C40 170, 32 185, 42 205 L48 215 H56 L62 205 C72 185, 64 170, 50 170 Z" />
              <path d="M48 215 L48 220 H56 L56 215" />
              <rect x="49" y="222" width="6" height="5" rx="1" />
              <path d="M50 170 V215 M43 175 Q52 195 50 215 M57 175 Q52 195 54 215" />

              {/* Compass */}
              <circle cx="275" cy="140" r="18" />
              <path d="M275 125 L279 137 L287 140 L279 143 L275 155 L271 143 L263 140 L271 137 Z" fill="rgba(255,255,255,0.2)" />
              <circle cx="275" cy="140" r="2.5" fill="#ffffff" />

              {/* Smiley */}
              <circle cx="120" cy="195" r="15" />
              <circle cx="115" cy="191" r="1.5" fill="#ffffff" />
              <circle cx="125" cy="191" r="1.5" fill="#ffffff" />
              <path d="M114 200 Q120 206 126 200" />

              {/* Submarine */}
              <path d="M210 210 C210 198, 250 198, 260 210 C265 216, 255 224, 235 224 C215 224, 210 216, 210 210 Z" />
              <rect x="230" y="192" width="10" height="7" rx="1" />
              <path d="M236 192 V187 H241" />
              <circle cx="225" cy="211" r="3" />
              <circle cx="236" cy="211" r="3" />
              <circle cx="247" cy="211" r="3" />
              <path d="M210 207 L204 204 V216 L210 213" />

              {/* Musical Note */}
              <path d="M40 270 V250 L60 244 V264 M40 257 L60 251" />
              <ellipse cx="36" cy="271" rx="5" ry="3.5" transform="rotate(-15 36 271)" fill="#ffffff" />
              <ellipse cx="56" cy="265" rx="5" ry="3.5" transform="rotate(-15 56 265)" fill="#ffffff" />

              {/* Heart */}
              <path d="M150 260 C150 250, 138 245, 132 253 C126 245, 114 250, 114 260 C114 272, 132 282, 132 282 C132 282, 150 272, 150 260 Z" />

              {/* Cloud with Lightning */}
              <path d="M225 285 C222 280, 212 278, 208 284 C203 282, 195 286, 196 293 C191 295, 191 303, 197 305 H228 C234 305, 235 296, 230 293 C232 287, 229 284, 225 285 Z" />
              <path d="M210 306 L205 315 H211 L207 325" />

              {/* Speech Bubble */}
              <path d="M285 245 H305 A6 6 0 0 1 311 251 V263 A6 6 0 0 1 305 269 H293 L287 275 V269 H285 A6 6 0 0 1 279 263 V251 A6 6 0 0 1 285 245 Z" />
              <circle cx="290" cy="257" r="1.5" fill="#ffffff" />
              <circle cx="295" cy="257" r="1.5" fill="#ffffff" />
              <circle cx="300" cy="257" r="1.5" fill="#ffffff" />

              {/* Headphone */}
              <path d="M70 315 C70 300, 95 300, 95 315" />
              <rect x="67" y="315" width="6" height="10" rx="3" fill="#ffffff" />
              <rect x="92" y="315" width="6" height="10" rx="3" fill="#ffffff" />

              {/* Small Sparkles and crosses */}
              <path d="M15 130 H21 M18 127 V133" />
              <path d="M170 45 H176 M173 42 V148" />
              <path d="M170 180 H174 M172 178 V182" />
              <path d="M310 100 H314 M312 98 V102" />
              <circle cx="100" cy="140" r="2" fill="#ffffff" />
              <circle cx="160" cy="310" r="1.5" fill="#ffffff" />
              <circle cx="270" cy="320" r="2" fill="#ffffff" />
              <circle cx="315" cy="180" r="1.5" fill="#ffffff" />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#tg-doodle-pattern)" />
      </svg>
    </div>
  );
};

