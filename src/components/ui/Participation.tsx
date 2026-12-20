export function Participation({ counts }: { counts: number[] }) {
  return (
    <div className="participation">
      {['全参加', '制限付き', '離脱中'].map((title, i) => (
        <div key={title}>
          {title}
          <p className="speed">{counts[i]}</p>
        </div>
      ))}
    </div>
  )
}
