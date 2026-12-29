/**
 * The hen on the login page, sitting on her eggs and facing the form. She blinks now and then, and keeps her
 * eyes shut while a hidden password is being typed. Styles and motion: styles/login.css (.hen-*).
 */
export default function HenScene({ eyesShut }: { eyesShut: boolean }) {
  return (
    <svg className={`hen${eyesShut ? " eyes-shut" : ""}`} viewBox="0 0 480 440" aria-hidden="true">
      {/* tail and body */}
      <path d="M92 214C34 186 12 122 34 76c30 6 48 22 58 44 0-30 14-54 38-66 22 22 32 50 28 82z" className="hen-shade" />
      <g className="hen-body">
        <path d="M78 176c24-24 62-34 104-30 48 4 78-10 90-40H396c2 32 32 56 32 114 0 96-78 152-186 152C132 372 58 306 78 176z" className="hen-feathers" />
        {/* wing */}
        <path d="M130 218c44-22 118-18 158 14-4 62-52 96-104 84-40-10-64-50-54-98z" className="hen-shade" />
        <path d="M158 250c10 14 26 14 34 0 10 14 26 14 34 0 10 14 26 14 34 0M176 282c10 14 24 14 32 0 10 14 24 14 32 0" className="hen-quill" />
      </g>
      {/* head: moves on its own */}
      <g className="hen-head">
        <path d="M288 34c-18-26 4-48 24-30 0-28 38-34 46-6 20-16 46 4 32 32-26-16-72-16-102 4z" transform="translate(0 6)" className="hen-red" />
        <path d="M272 120c-8-60 20-106 66-106 42 0 68 32 66 74-1 24-8 40-14 52z" className="hen-feathers" />
        <path d="M398 70l50 22-52 20c-6-12-6-28 2-42z" className="hen-beak" />
        <path d="M397 91h51" className="hen-mouth" />
        <path d="M384 114c20-4 28 14 24 34-4 18-26 18-30 0-2-14-2-28 6-34z" className="hen-red" />
        <circle cx="354" cy="76" r="9" className="hen-eye" />
        <circle cx="357" cy="73" r="2.6" className="hen-glint" />
        <path d="M342 76c6 9 18 9 24 0" className="hen-lid" />
      </g>
      {/* eggs, then the nest in front of them */}
      <ellipse cx="96" cy="338" rx="30" ry="38" transform="rotate(-14 96 338)" className="hen-egg" />
      <ellipse cx="386" cy="342" rx="29" ry="37" transform="rotate(16 386 342)" className="hen-egg hen-egg-2" />
      <path d="M14 350c70 26 382 26 452 0-4 62-52 96-226 96S18 412 14 350z" className="hen-nest" />
      <path d="M2 366l96 16M20 398l110 6M60 352l84 40M120 372l120 10M150 414l120-14M232 368l110 30M262 420l116-26M330 378l100-6M372 408l84-24M418 362l60-16M40 382l-34 16" className="hen-straw" />
    </svg>
  );
}
