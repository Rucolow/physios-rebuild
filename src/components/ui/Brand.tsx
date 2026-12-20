export function Brand() {
  return (
    <svg className="brand" viewBox="0 0 139 23" role="img" aria-label="PHYSIOS">
      <g transform="translate(7 0) skewX(-21)" fill="#FFD047">
        <path d="M0 0H17C26 0 26 14 17 14H9L12 9H16C19 9 19 5 16 5H0Z" />
        <path d="M0 8H8L0 22H-4Z" transform="translate(4 0)" />
      </g>
      <g transform="translate(37 3) skewX(-13) scale(1.16 1)">
        <text y="16" fontSize="21" fontWeight="900" fill="currentColor" style={{ letterSpacing: '-1.13px' }}>
          PHYSIOS
        </text>
      </g>
    </svg>
  )
}

export function DateStamp({ date }: { date: string }) {
  return (
    <time className="stamp" dateTime={date}>
      {date.slice(5, 10).replace('-', '.')}　
      {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][new Date(date + 'T00:00:00Z').getUTCDay()]}
    </time>
  )
}
